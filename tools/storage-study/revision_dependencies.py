"""Check that a current object revision can still have stale dependencies."""
import copy
import hashlib
import json
from pathlib import Path
import shutil
import sqlite3
import sys
import cbor2
import zstandard as zstd
import study

def main():
    root = Path(sys.argv[1])
    output = Path(sys.argv[2])
    expected = study.orjson.loads((root / "expected.json").read_bytes())
    target = root / "dependency-case.sqlite"
    shutil.copy2(root / "updated-cbor.sqlite", target)
    db = sqlite3.connect(target)
    db.execute("""CREATE TABLE change_inputs(
        change_id INTEGER NOT NULL, target TEXT NOT NULL, expected_hash TEXT NOT NULL)""")
    compressor = zstd.ZstdCompressor(level=3)
    decompressor = zstd.ZstdDecompressor()
    def current(path):
        payload = db.execute("""
            SELECT changes.payload FROM heads JOIN changes ON changes.id=heads.change_id
            WHERE heads.path=?""", (path,)).fetchone()
        if payload is None:
            payload = db.execute("SELECT payload FROM nodes WHERE path=?", (path,)).fetchone()
        return cbor2.loads(decompressor.decompress(payload[0]))
    def propose(path, value, inputs=()):
        base_hash = study.digest(current(path))
        cursor = db.execute(
            "INSERT INTO changes(path,base_hash,payload,status) VALUES (?,?,?,'proposed')",
            (path, base_hash, compressor.compress(cbor2.dumps(value))))
        change_id = cursor.lastrowid
        db.executemany("INSERT INTO change_inputs VALUES (?,?,?)", (
            (change_id, source, study.digest(current(source))) for source in inputs))
        db.commit()
        return change_id
    def accept(change_id):
        db.execute("BEGIN IMMEDIATE")
        try:
            path, base_hash = db.execute(
                "SELECT path,base_hash FROM changes WHERE id=?", (change_id,)).fetchone()
            if study.digest(current(path)) != base_hash:
                raise ValueError("object-revision-conflict")
            for source, expected_hash in db.execute(
                    "SELECT target,expected_hash FROM change_inputs WHERE change_id=?", (change_id,)):
                if study.digest(current(source)) != expected_hash:
                    raise ValueError("stale-input: " + source)
            db.execute("UPDATE changes SET status='accepted' WHERE id=?", (change_id,))
            db.execute("INSERT INTO heads(path,change_id) VALUES (?,?) "
                       "ON CONFLICT(path) DO UPDATE SET change_id=excluded.change_id", (path, change_id))
            db.commit()
        except ValueError:
            db.rollback()
            raise
    cost_path = expected["request"]["cost"]
    original_cost = current(cost_path)
    quantity_path = original_cost["attributes"]["openaec::cost::estimateItem"]["quantity"]
    original_quantity = current(quantity_path)
    cost_proposal = copy.deepcopy(original_cost)
    cost_record = cost_proposal["attributes"]["openaec::cost::estimateItem"]
    cost_record["rate"] += 1
    from decimal import Decimal, ROUND_HALF_UP
    quantity_value = original_quantity["attributes"]["openaec::quantity"]["value"]
    cost_record["total"] = float((Decimal(str(quantity_value)) * Decimal(str(cost_record["rate"]))).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP))
    proposal = propose(cost_path, cost_proposal,
                       inputs=(quantity_path, expected["request"]["beam"]))
    revised_quantity = copy.deepcopy(original_quantity)
    revised_quantity["attributes"]["openaec::quantity"]["value"] += 1
    accepted_quantity = propose(quantity_path, revised_quantity)
    accept(accepted_quantity)
    rejected = None
    try:
        accept(proposal)
    except ValueError as error:
        rejected = str(error)
    assert rejected == "stale-input: " + quantity_path
    assert study.digest(current(cost_path)) == study.digest(original_cost)
    assert study.digest(current(quantity_path)) == study.digest(revised_quantity)
    assert db.execute("SELECT status FROM changes WHERE id=?", (proposal,)).fetchone()[0] == "proposed"
    db.close()
    study.save_json(output, {
        "costPath": cost_path, "quantityPath": quantity_path,
        "sameCostBaseRevision": True, "quantityChangedAfterProposal": True,
        "rejectedFor": rejected, "costHeadUnchanged": True,
        "proposalRetainedForReview": True,
    })
    print("DEPENDENCY_CONFLICT_DETECTED", rejected, flush=True)

if __name__ == "__main__":
    main()
