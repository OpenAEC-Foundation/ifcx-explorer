"""Supplement: grouped CBOR/Zstd payloads in SQLite, using the same study oracle."""
import argparse
import sqlite3
import sys
from pathlib import Path
import study

def prepare_blocks(root):
    import cbor2
    import zstandard as zstd
    path = root / "blocks.sqlite"
    dataset = study.source_dataset(root / "source.zip")
    rows = sorted(study.source_rows(dataset),
                  key=lambda row: (row["document"], row["storey"], row["ordinal"]))
    db = sqlite3.connect(path)
    db.executescript("""
        CREATE TABLE metadata(name TEXT PRIMARY KEY, payload BLOB NOT NULL);
        CREATE TABLE blocks(id INTEGER PRIMARY KEY, payload BLOB NOT NULL);
        CREATE TABLE nodes(path TEXT PRIMARY KEY, document TEXT NOT NULL,
            ordinal INTEGER NOT NULL, storey TEXT NOT NULL, class TEXT NOT NULL, block_id INTEGER NOT NULL,
            block_ordinal INTEGER NOT NULL);
        CREATE TABLE links(source TEXT NOT NULL, relation TEXT NOT NULL, target TEXT NOT NULL);
    """)
    db.execute("INSERT INTO metadata VALUES ('envelopes',?)", (study.encode(study.envelope(dataset)),))
    compressor = zstd.ZstdCompressor(level=3)
    batch = []
    previous = None
    def flush():
        if not batch:
            return
        cursor = db.execute("INSERT INTO blocks(payload) VALUES (?)",
                            (compressor.compress(cbor2.dumps([row["node"] for row in batch])),))
        block_id = cursor.lastrowid
        db.executemany("INSERT INTO nodes VALUES (?,?,?,?,?,?,?)", (
            (r["path"], r["document"], r["ordinal"], r["storey"], r["class"], block_id, i)
            for i, r in enumerate(batch)
        ))
        db.executemany("INSERT INTO links VALUES (?,?,?)", (
            (r["path"], link["relation"], link["target"])
            for r in batch for link in study.explicit_links(r["node"])
        ))
        batch.clear()
    for row in rows:
        key = (row["document"], row["storey"])
        if batch and (key != previous or len(batch) == 256):
            flush()
        batch.append(row)
        previous = key
    flush()
    db.executescript("""
        CREATE INDEX node_document ON nodes(document,ordinal);
        CREATE INDEX node_storey ON nodes(storey);
        CREATE INDEX link_target ON links(target,relation,source);
    """)
    db.commit()
    db.execute("VACUUM")
    block_count = db.execute("SELECT COUNT(*) FROM blocks").fetchone()[0]
    db.close()
    print("Prepared grouped SQLite", block_count, "blocks", path.stat().st_size, "bytes", flush=True)
    study.save_json(root / "blocks-artifact.json", {
        "bytes": path.stat().st_size, "blockCount": block_count,
        "maxNodesPerBlock": 256, "order": ["document", "storey", "ordinal"],
    })

def read_blocks(path, case, request):
    import cbor2
    import zstandard as zstd
    db = sqlite3.connect(f"file:{path.as_posix()}?mode=ro", uri=True)
    if case == "full":
        selected = db.execute("SELECT path,document,ordinal,block_id,block_ordinal FROM nodes").fetchall()
    elif case == "floor":
        selected = db.execute("SELECT path,document,ordinal,block_id,block_ordinal FROM nodes WHERE storey=?",
                              (request["storey"],)).fetchall()
    elif case == "drawing":
        selected = db.execute("SELECT path,document,ordinal,block_id,block_ordinal FROM nodes WHERE document=?",
                              (request["drawingDocument"],)).fetchall()
    else:
        selected = db.execute("""
            SELECT path,document,ordinal,block_id,block_ordinal FROM nodes WHERE path=? OR path IN
            (SELECT source FROM links WHERE target=? AND relation IN
            ('depicts','reports','costs','quantifies','schedules','analyses','checks','calculates'))
        """, (request["beam"], request["beam"])).fetchall()
    decompressor = zstd.ZstdDecompressor()
    cache = {}
    for block_id in {row[3] for row in selected}:
        payload = db.execute("SELECT payload FROM blocks WHERE id=?", (block_id,)).fetchone()[0]
        cache[block_id] = cbor2.loads(decompressor.decompress(payload))
    if case == "full":
        envelopes = study.orjson.loads(db.execute(
            "SELECT payload FROM metadata WHERE name='envelopes'").fetchone()[0])
        result = study.restore(envelopes, (
            (doc, ordinal, cache[block_id][position])
            for _, doc, ordinal, block_id, position in selected
        ))
    else:
        result = {
            node_path: cache[block_id][position]
            for node_path, _, _, block_id, position in selected
        }
    db.close()
    return result

original_artifact = study.artifact
def artifact(root, kind):
    return root / "blocks.sqlite" if kind == "sqlite-blocks-zstd" else original_artifact(root, kind)
original_load = study.load
def load(root, kind, case, request):
    if kind == "sqlite-blocks-zstd":
        return read_blocks(artifact(root, kind), case, request)
    return original_load(root, kind, case, request)
study.artifact = artifact
study.load = load
study.FORMATS = ("sqlite-blocks-zstd",)
# Child trials must re-enter this supplement so they install the same reader.
study.__file__ = __file__

if __name__ == "__main__":
    if sys.argv[1] == "prepare-blocks":
        prepare_blocks(Path(sys.argv[2]))
    else:
        study.main()
