"""Exploratory lossless IFCX storage study. Python 3.14, Windows memory counters.

All codecs restore the complete source JSON values. Database and Parquet columns
are derived access indexes; payloads retain every source field. This is an
experimental physical representation, not an IFCX profile or a viewer benchmark.
"""
from __future__ import annotations
import argparse
import copy
import ctypes
from ctypes import wintypes
import gc
import hashlib
import io
import json
import os
from pathlib import Path
import platform
import random
import shutil
import sqlite3
import statistics
import subprocess
import sys
import time
import zipfile
import orjson

FORMATS = (
    "source-directory", "source-zip", "json-zstd", "cbor-zstd",
    "tables-store", "tables-deflate", "sqlite-json", "sqlite-cbor-zstd",
    "parquet-cbor-zstd",
)
RELATIONS = {
    "depicts", "reports", "costs", "quantifies", "schedules",
    "analyses", "checks", "calculates",
}
SORTED = orjson.OPT_SORT_KEYS

def encode(value):
    return orjson.dumps(value, option=SORTED)

def digest(value):
    return hashlib.sha256(encode(value)).hexdigest()

def save_json(path, value):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_bytes(orjson.dumps(value, option=orjson.OPT_INDENT_2 | SORTED))

def memory():
    class Counters(ctypes.Structure):
        _fields_ = [
            ("cb", wintypes.DWORD), ("PageFaultCount", wintypes.DWORD),
            ("PeakWorkingSetSize", ctypes.c_size_t), ("WorkingSetSize", ctypes.c_size_t),
            ("QuotaPeakPagedPoolUsage", ctypes.c_size_t), ("QuotaPagedPoolUsage", ctypes.c_size_t),
            ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t), ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
            ("PagefileUsage", ctypes.c_size_t), ("PeakPagefileUsage", ctypes.c_size_t),
            ("PrivateUsage", ctypes.c_size_t),
        ]
    result = Counters()
    result.cb = ctypes.sizeof(result)
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.GetCurrentProcess.restype = wintypes.HANDLE
    api = ctypes.WinDLL("psapi", use_last_error=True).GetProcessMemoryInfo
    api.argtypes = [wintypes.HANDLE, ctypes.POINTER(Counters), wintypes.DWORD]
    api.restype = wintypes.BOOL
    if not api(kernel.GetCurrentProcess(), ctypes.byref(result), result.cb):
        raise ctypes.WinError(ctypes.get_last_error())
    return {
        "peakWorkingSetBytes": result.PeakWorkingSetSize,
        "peakCommitBytes": result.PeakPagefileUsage,
        "privateAtEndBytes": result.PrivateUsage,
    }

def host_sample():
    class MemoryStatus(ctypes.Structure):
        _fields_ = [("length", wintypes.DWORD), ("load", wintypes.DWORD)] + [
            (name, ctypes.c_ulonglong) for name in
            ("totalPhysical", "availablePhysical", "totalPageFile", "availablePageFile",
             "totalVirtual", "availableVirtual", "availableExtendedVirtual")
        ]
    status = MemoryStatus()
    status.length = ctypes.sizeof(status)
    ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(status))
    times = [wintypes.FILETIME() for _ in range(3)]
    ctypes.windll.kernel32.GetSystemTimes(*(ctypes.byref(x) for x in times))
    ticks = [(x.dwHighDateTime << 32) | x.dwLowDateTime for x in times]
    return {"availablePhysicalBytes": status.availablePhysical, "cpuTicks": ticks}

def source_dataset(source):
    with zipfile.ZipFile(source) as archive:
        files = {name: orjson.loads(archive.read(name)) for name in archive.namelist()}
    return files

def source_rows(dataset):
    storeys = {}
    for doc in dataset.values():
        for node in doc.get("data", []):
            if node.get("attributes", {}).get("openaec::spatial", {}).get("kind") == "storey":
                for child in node.get("children", {}).values():
                    if child is not None:
                        assert child not in storeys or storeys[child] == node["path"]
                        storeys[child] = node["path"]
    seen = set()
    for filename, doc in dataset.items():
        for ordinal, node in enumerate(doc.get("data", [])):
            path = node["path"]
            assert path not in seen, "This bounded experiment requires unique source node paths"
            seen.add(path)
            attrs = node.get("attributes", {})
            yield {
                "path": path, "document": filename, "ordinal": ordinal,
                "storey": storeys.get(path, attrs.get("openaec::space", {}).get("storey", "")),
                "class": attrs.get("bsi::ifc::class", {}).get("code", ""),
                "node": node,
            }

def explicit_links(node):
    return node.get("attributes", {}).get("openaec::links", [])

def query_flat(dataset, case, request):
    if case == "drawing":
        return {n["path"]: n for n in dataset[request["drawingDocument"]]["data"]}
    rows = list(source_rows(dataset))
    nodes = {row["path"]: row["node"] for row in rows}
    if case == "floor":
        return {row["path"]: row["node"] for row in rows if row["storey"] == request["storey"]}
    target = request["beam"]
    paths = {target}
    for row in rows:
        if any(link["target"] == target and link["relation"] in RELATIONS
               for link in explicit_links(row["node"])):
            paths.add(row["path"])
    return {path: nodes[path] for path in paths}

def envelope(dataset):
    return {
        filename: {key: value for key, value in doc.items() if key != "data"}
        for filename, doc in dataset.items()
    }

def restore(envelopes, rows):
    result = {path: dict(meta) for path, meta in envelopes.items()}
    grouped = {}
    for filename, ordinal, node in rows:
        grouped.setdefault(filename, []).append((ordinal, node))
    for filename, items in grouped.items():
        result[filename]["data"] = [node for _, node in sorted(items)]
    # Schema-only documents have an explicitly empty data array as well.
    for filename in result:
        if filename != "manifest.json":
            result[filename].setdefault("data", [])
    return result

def write_tables(dataset, path, compression):
    tables = {}
    skeleton = copy.deepcopy(dataset)
    for document in skeleton.values():
        for node in document.get("data", []):
            refs = []
            for name, value in node.get("attributes", {}).items():
                table = tables.setdefault(name, [])
                row = len(table)
                table.append(orjson.dumps(value))
                refs.append({
                    "opinion": "VALUE", "name": name,
                    "value": {"typeID": name, "componentIndex": row},
                })
            if "attributes" in node:
                node["attributes"] = refs
    names = {name: f"tables/{i:04d}.ndjson" for i, name in enumerate(sorted(tables))}
    index = {"documents": skeleton, "attributeTables": names}
    with zipfile.ZipFile(path, "w", compression=compression, compresslevel=6 if compression else None) as z:
        z.writestr("index.json", orjson.dumps(index))
        for name, filename in names.items():
            z.writestr(filename, b"\n".join(tables[name]))
    return {
        "indexRawBytes": len(orjson.dumps(index)),
        "tablesRawBytes": sum(sum(map(len, rows)) + max(0, len(rows)-1) for rows in tables.values()),
        "tableCount": len(tables),
    }

def load_tables(path, case="full", request=None):
    with zipfile.ZipFile(path) as z:
        index = orjson.loads(z.read("index.json"))
        dataset = index["documents"]
        if case == "full":
            tables = {
                name: [orjson.loads(row) for row in z.read(filename).splitlines()]
                for name, filename in index["attributeTables"].items()
            }
            for document in dataset.values():
                for node in document.get("data", []):
                    if "attributes" in node:
                        node["attributes"] = {
                            ref["name"]: tables[ref["value"]["typeID"]][ref["value"]["componentIndex"]]
                            for ref in node["attributes"]
                        }
            return dataset
        candidates = {
            n["path"]: n for doc in dataset.values() for n in doc.get("data", [])
        }
        if case == "drawing":
            selected = {n["path"]: n for n in dataset[request["drawingDocument"]]["data"]}
        elif case == "floor":
            paths = set(candidates[request["storey"]].get("children", {}).values())
            spaces = [orjson.loads(row) for row in z.read(index["attributeTables"]["openaec::space"]).splitlines()]
            for node in candidates.values():
                for ref in node.get("attributes", []):
                    if ref["name"] == "openaec::space" and spaces[ref["value"]["componentIndex"]]["storey"] == request["storey"]:
                        paths.add(node["path"])
            selected = {path: candidates[path] for path in paths}
        else:
            links = [orjson.loads(row) for row in z.read(index["attributeTables"]["openaec::links"]).splitlines()]
            selected = {request["beam"]: candidates[request["beam"]]}
            for node in candidates.values():
                for ref in node.get("attributes", []):
                    if ref["name"] == "openaec::links":
                        if any(link["target"] == request["beam"] and link["relation"] in RELATIONS
                               for link in links[ref["value"]["componentIndex"]]):
                            selected[node["path"]] = node
        wanted = {}
        for node in selected.values():
            for ref in node.get("attributes", []):
                wanted.setdefault(ref["name"], set()).add(ref["value"]["componentIndex"])
        values = {}
        for name, indices in wanted.items():
            values[name] = {}
            with z.open(index["attributeTables"][name]) as stream:
                for row_index, line in enumerate(stream):
                    if row_index in indices:
                        values[name][row_index] = orjson.loads(line)
                    if len(values[name]) == len(indices):
                        break
        for node in selected.values():
            if "attributes" in node:
                node["attributes"] = {
                    ref["name"]: values[ref["name"]][ref["value"]["componentIndex"]]
                    for ref in node["attributes"]
                }
        return selected

def write_database(dataset, path, binary):
    import cbor2
    import zstandard as zstd
    compressor = zstd.ZstdCompressor(level=3)
    encode_node = lambda n: compressor.compress(cbor2.dumps(n)) if binary else orjson.dumps(n)
    db = sqlite3.connect(path)
    db.executescript("""
        CREATE TABLE metadata (name TEXT PRIMARY KEY, payload BLOB NOT NULL);
        CREATE TABLE nodes (
            path TEXT PRIMARY KEY, document TEXT NOT NULL, ordinal INTEGER NOT NULL,
            storey TEXT NOT NULL, class TEXT NOT NULL, payload BLOB NOT NULL
        );
        CREATE TABLE links (source TEXT NOT NULL, relation TEXT NOT NULL, target TEXT NOT NULL);
        CREATE TABLE changes (
            id INTEGER PRIMARY KEY, path TEXT NOT NULL, base_hash TEXT NOT NULL,
            payload BLOB NOT NULL, status TEXT NOT NULL
        );
        CREATE TABLE heads (path TEXT PRIMARY KEY, change_id INTEGER NOT NULL);
    """)
    db.execute("INSERT INTO metadata VALUES ('envelopes', ?)", (encode(envelope(dataset)),))
    db.execute("INSERT INTO metadata VALUES ('binary', ?)", (b"1" if binary else b"0",))
    rows = source_rows(dataset)
    for row in rows:
        db.execute("INSERT INTO nodes VALUES (?,?,?,?,?,?)", (
            row["path"], row["document"], row["ordinal"], row["storey"], row["class"],
            encode_node(row["node"]),
        ))
        db.executemany("INSERT INTO links VALUES (?,?,?)", (
            (row["path"], link["relation"], link["target"])
            for link in explicit_links(row["node"])
        ))
    db.executescript("""
        CREATE INDEX node_document ON nodes(document, ordinal);
        CREATE INDEX node_storey ON nodes(storey);
        CREATE INDEX link_target ON links(target, relation, source);
    """)
    db.commit()
    db.execute("VACUUM")
    db.close()

def database_read(path, case, request):
    import cbor2
    import zstandard as zstd
    db = sqlite3.connect(f"file:{path.as_posix()}?mode=ro", uri=True)
    binary = db.execute("SELECT payload FROM metadata WHERE name='binary'").fetchone()[0] == b"1"
    decompressor = zstd.ZstdDecompressor()
    decode_node = lambda b: cbor2.loads(decompressor.decompress(b)) if binary else orjson.loads(b)
    if case == "full":
        meta = orjson.loads(db.execute("SELECT payload FROM metadata WHERE name='envelopes'").fetchone()[0])
        result = restore(meta, (
            (doc, ordinal, decode_node(payload))
            for doc, ordinal, payload in db.execute("SELECT document,ordinal,payload FROM nodes")
        ))
    else:
        if case == "floor":
            selected = db.execute("SELECT path,payload FROM nodes WHERE storey=?", (request["storey"],))
        elif case == "drawing":
            selected = db.execute("SELECT path,payload FROM nodes WHERE document=?", (request["drawingDocument"],))
        else:
            selected = db.execute("""
                SELECT path,payload FROM nodes WHERE path=? OR path IN
                (SELECT source FROM links WHERE target=? AND relation IN
                 ('depicts','reports','costs','quantifies','schedules','analyses','checks','calculates'))
            """, (request["beam"], request["beam"]))
        result = {node_path: decode_node(payload) for node_path, payload in selected}
    db.close()
    return result

def write_parquet(dataset, directory):
    import cbor2
    import pyarrow as pa
    import pyarrow.parquet as pq
    directory.mkdir()
    save_json(directory / "envelopes.json", envelope(dataset))
    rows = sorted(source_rows(dataset), key=lambda row: row["path"])
    columns = {
        "path": [r["path"] for r in rows],
        "document": [r["document"] for r in rows],
        "ordinal": [r["ordinal"] for r in rows],
        "storey": [r["storey"] for r in rows],
        "class": [r["class"] for r in rows],
        "payload": [cbor2.dumps(r["node"]) for r in rows],
    }
    table = pa.table(columns)
    pq.write_table(table, directory / "nodes.parquet", compression="zstd", compression_level=3,
                   row_group_size=1024, use_dictionary=["document", "storey", "class"])
    links = [
        {"source": row["path"], "relation": link["relation"], "target": link["target"]}
        for row in rows for link in explicit_links(row["node"])
    ]
    links.sort(key=lambda r: (r["target"], r["relation"], r["source"]))
    pq.write_table(pa.Table.from_pylist(links), directory / "links.parquet",
                   compression="zstd", compression_level=3, row_group_size=4096)

def parquet_read(path, case, request):
    import cbor2
    import pyarrow.parquet as pq
    if case == "beam":
        links = pq.read_table(path / "links.parquet",
            filters=[("target", "=", request["beam"]), ("relation", "in", sorted(RELATIONS))],
            columns=["source"], use_threads=False).column("source").to_pylist()
        filters = [("path", "in", sorted(set(links + [request["beam"]])))]
    elif case == "floor":
        filters = [("storey", "=", request["storey"])]
    elif case == "drawing":
        filters = [("document", "=", request["drawingDocument"])]
    else:
        filters = None
    columns = ["document", "ordinal", "payload"] if case == "full" else ["path", "payload"]
    table = pq.read_table(path / "nodes.parquet", filters=filters, columns=columns, use_threads=False)
    if case == "full":
        meta = orjson.loads((path / "envelopes.json").read_bytes())
        return restore(meta, (
            (row["document"], row["ordinal"], cbor2.loads(row["payload"]))
            for row in table.to_pylist()
        ))
    return {row["path"]: cbor2.loads(row["payload"]) for row in table.to_pylist()}

def artifact(root, kind):
    return root / {
        "source-directory": "source", "source-zip": "source.zip",
        "json-zstd": "documents.json.zst", "cbor-zstd": "documents.cbor.zst",
        "tables-store": "tables-store.zip", "tables-deflate": "tables-deflate.zip",
        "sqlite-json": "json.sqlite", "sqlite-cbor-zstd": "cbor.sqlite",
        "parquet-cbor-zstd": "parquet",
    }[kind]

def load(root, kind, case, request):
    path = artifact(root, kind)
    if kind.startswith("sqlite"):
        return database_read(path, case, request)
    if kind.startswith("parquet"):
        return parquet_read(path, case, request)
    if kind in ("source-directory", "source-zip"):
        if kind == "source-directory":
            names = [str(p.relative_to(path)).replace("\\", "/") for p in path.rglob("*") if p.is_file()]
            read = lambda name: orjson.loads((path / name).read_bytes())
            archive = None
        else:
            archive = zipfile.ZipFile(path)
            names = archive.namelist()
            read = lambda name: orjson.loads(archive.read(name))
        try:
            if case == "drawing":
                document = read(request["drawingDocument"])
                return {n["path"]: n for n in document["data"]}
            if case == "floor":
                names = [name for name in names if name.startswith("models/")]
            dataset = {name: read(name) for name in names}
        finally:
            if archive:
                archive.close()
    elif kind.startswith("tables"):
        return load_tables(path, case, request)
    else:
        import zstandard as zstd
        raw = zstd.ZstdDecompressor().decompress(path.read_bytes())
        if kind == "json-zstd":
            dataset = orjson.loads(raw)
        else:
            import cbor2
            dataset = cbor2.loads(raw)
    return dataset if case == "full" else query_flat(dataset, case, request)

def size(path):
    return sum(p.stat().st_size for p in path.rglob("*") if p.is_file()) if path.is_dir() else path.stat().st_size

def prepare(args):
    import cbor2
    import zstandard as zstd
    root = args.output.resolve()
    root.mkdir(parents=True, exist_ok=False)
    dataset = source_dataset(args.source)
    with zipfile.ZipFile(args.source) as z:
        z.extractall(root / "source")
    shutil.copy2(args.source, root / "source.zip")
    save_json(root / "source-fingerprints.json", {p: digest(doc) for p, doc in dataset.items()})
    nodes = {r["path"]: r["node"] for r in source_rows(dataset)}
    beam = nodes["/structural/foundation-b1"]["attributes"]["openaec::structuralReport"]["element"]
    request = {"beam": beam, "storey": "/storeys/ground", "drawingDocument": "drawings/ground.ifcx"}
    query_proofs = {}
    for case in ["beam", "floor", "drawing"]:
        result = query_flat(dataset, case, request)
        query_proofs[case] = {"sha256": digest(result), "nodes": len(result),
                             "jsonBytes": len(encode(result))}
    costs = [n for n in nodes.values()
             if any(l["target"] == beam and l["relation"] == "costs" for l in explicit_links(n))]
    assert len(costs) == 1
    request["cost"] = costs[0]["path"]
    expected = {
        "sourceZipSha256": hashlib.sha256(args.source.read_bytes()).hexdigest(),
        "sourceDocuments": len(dataset) - 1, "sourceNodes": len(nodes),
        "documentFingerprints": {p: digest(doc) for p, doc in dataset.items()},
        "request": request, "queries": query_proofs,
        "environment": {"python": sys.version, "platform": platform.platform(),
                        "sqlite": sqlite3.sqlite_version, "processors": os.cpu_count()},
    }
    save_json(root / "expected.json", expected)
    compressor = zstd.ZstdCompressor(level=3)
    start = time.perf_counter()
    (root / "documents.json.zst").write_bytes(compressor.compress(encode(dataset)))
    (root / "documents.cbor.zst").write_bytes(compressor.compress(cbor2.dumps(dataset)))
    details = {
        "tables-store": write_tables(dataset, root / "tables-store.zip", zipfile.ZIP_STORED),
        "tables-deflate": write_tables(dataset, root / "tables-deflate.zip", zipfile.ZIP_DEFLATED),
    }
    write_database(dataset, root / "json.sqlite", False)
    write_database(dataset, root / "cbor.sqlite", True)
    write_parquet(dataset, root / "parquet")
    save_json(root / "artifacts.json", {
        "formats": {kind: {"bytes": size(artifact(root, kind)), **details.get(kind, {})}
                    for kind in FORMATS},
        "preparationSeconds": time.perf_counter() - start,
    })
    print(json.dumps({"prepared": str(root), "nodes": len(nodes), "queries": query_proofs}), flush=True)

def verify_dataset(dataset, expected):
    fingerprints = {name: digest(doc) for name, doc in dataset.items()}
    assert fingerprints == expected["documentFingerprints"], "Source document value mismatch"
    return {"documents": len(dataset) - 1, "nodes": sum(len(doc.get("data", [])) for doc in dataset.values())}

def worker(args):
    expected = orjson.loads((args.root / "expected.json").read_bytes())
    initial = memory()
    before = host_sample()
    started = time.perf_counter()
    result = load(args.root, args.format, args.case, expected["request"])
    elapsed = (time.perf_counter() - started) * 1000
    loaded_memory = memory()
    after = host_sample()
    if args.case == "full":
        proof = verify_dataset(result, expected)
    else:
        proof = {"sha256": digest(result), "nodes": len(result)}
        assert proof["sha256"] == expected["queries"][args.case]["sha256"]
    output = {
        "format": args.format, "case": args.case, "operationMs": elapsed,
        "memoryBefore": initial, "memoryLoaded": loaded_memory,
        "hostBefore": before, "hostAfter": after, "proof": proof,
    }
    print(json.dumps(output), flush=True)

def run_worker(root, kind, case):
    command = [sys.executable, __file__, "worker", "--root", str(root),
               "--format", kind, "--case", case]
    started = time.perf_counter()
    process = subprocess.run(command, capture_output=True, text=True, timeout=180)
    if process.returncode:
        raise RuntimeError(f"{kind}/{case}: {process.stderr[-6000:]}")
    result = json.loads(process.stdout)
    result["processWallMs"] = (time.perf_counter() - started) * 1000
    return result

def runner_status():
    command = [sys.executable, r"C:\Users\bjorn\.codex\tools\build-slot\build_slot.py", "status"]
    result = subprocess.run(command, capture_output=True, text=True, timeout=15)
    return json.loads(result.stdout) if result.returncode == 0 else {"error": result.stderr}

def matrix(args):
    order = [(kind, case) for kind in FORMATS for case in ("full", "beam", "floor", "drawing")]
    trials = []
    save_json(args.output, {"status": "running", "trials": trials})
    for repetition in range(args.repeats):
        random.Random(20261123 + repetition).shuffle(order)
        for kind, case in order:
            status = runner_status()
            sample = run_worker(args.root, kind, case)
            sample["repetition"] = repetition
            sample["runner"] = status
            trials.append(sample)
            save_json(args.output, {"status": "running", "trials": trials})
            print(f"{repetition+1}/{args.repeats} {kind:20s} {case:7s} "
                  f"{sample['operationMs']:8.1f}ms "
                  f"{sample['memoryLoaded']['peakCommitBytes']/1e6:7.1f} MB", flush=True)
    save_json(args.output, {"status": "complete", "trials": trials})

def materialize(args):
    expected = orjson.loads((args.root / "expected.json").read_bytes())
    # Checking every format proves that they reconstruct the same JSON values.
    for kind in FORMATS:
        data = load(args.root, kind, "full", expected["request"])
        verify_dataset(data, expected)
        print("FULL_FIDELITY", kind, flush=True)
        del data
        gc.collect()
    data = source_dataset(args.root / "source.zip")
    args.output.mkdir()
    records = {r["path"]: r for r in data["manifest.json"]["files"]}
    for path, doc in data.items():
        if path == "manifest.json":
            continue
        encoded = encode(doc)
        target = args.output / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(encoded)
        records[path]["sha256"] = hashlib.sha256(encoded).hexdigest()
    (args.output / "manifest.json").write_bytes(encode(data["manifest.json"]))
    print("RESEALED_CANONICAL_RESTORATION", args.output, flush=True)

def update_probe(args):
    import cbor2
    import zstandard as zstd
    expected = orjson.loads((args.root / "expected.json").read_bytes())
    cost_path = expected["request"]["cost"]
    original = database_read(args.root / "cbor.sqlite", "beam", expected["request"])[cost_path]
    modified = copy.deepcopy(original)
    record = modified["attributes"]["openaec::cost::estimateItem"]
    baseline = source_dataset(args.root / "source.zip")
    nodes = {r["path"]: r["node"] for r in source_rows(baseline)}
    quantity = nodes[record["quantity"]]["attributes"]["openaec::quantity"]["value"]
    from decimal import Decimal, ROUND_HALF_UP
    record["rate"] += 1
    record["total"] = float((Decimal(str(quantity)) * Decimal(str(record["rate"]))).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP))
    new_dataset = copy.deepcopy(baseline)
    target_document = None
    for filename, doc in new_dataset.items():
        for i, node in enumerate(doc.get("data", [])):
            if node["path"] == cost_path:
                doc["data"][i] = modified
                target_document = filename
    original_hash = digest(original)
    updated_hash = digest(modified)
    assert target_document
    for source_record in new_dataset["manifest.json"]["files"]:
        document = new_dataset[source_record["path"]]
        assert all("integrity" not in imp for imp in document.get("imports", []))
        source_record["sha256"] = hashlib.sha256(encode(document)).hexdigest()
    compressor = zstd.ZstdCompressor(level=3)
    results = []
    for kind in ("source-zip", "json-zstd", "cbor-zstd", "tables-deflate"):
        destination = args.root / ("updated-" + artifact(args.root, kind).name)
        started = time.perf_counter()
        if kind == "source-zip":
            with zipfile.ZipFile(destination, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as z:
                for filename, doc in new_dataset.items():
                    z.writestr(filename, encode(doc))
        elif kind == "json-zstd":
            destination.write_bytes(compressor.compress(encode(new_dataset)))
        elif kind == "cbor-zstd":
            destination.write_bytes(compressor.compress(cbor2.dumps(new_dataset)))
        else:
            write_tables(new_dataset, destination, zipfile.ZIP_DEFLATED)
        results.append({"format": kind, "saveMs": (time.perf_counter()-started)*1000,
                        "rewrittenArtifactBytes": destination.stat().st_size})
    database = args.root / "updated-cbor.sqlite"
    shutil.copy2(args.root / "cbor.sqlite", database)
    db = sqlite3.connect(database)
    db.execute("PRAGMA journal_mode=WAL")
    started = time.perf_counter()
    packed = compressor.compress(cbor2.dumps(modified))
    db.execute("INSERT INTO changes(path,base_hash,payload,status) VALUES (?,?,?,'proposed')",
               (cost_path, original_hash, packed))
    proposed_id = db.execute("SELECT last_insert_rowid()").fetchone()[0]
    db.commit()
    # A proposal is invisible in the current head.
    assert db.execute("SELECT change_id FROM heads WHERE path=?", (cost_path,)).fetchone() is None
    proposal_ms = (time.perf_counter() - started) * 1000
    started = time.perf_counter()
    current_payload = db.execute("SELECT payload FROM nodes WHERE path=?", (cost_path,)).fetchone()[0]
    current = cbor2.loads(zstd.ZstdDecompressor().decompress(current_payload))
    assert digest(current) == original_hash
    with db:
        db.execute("UPDATE changes SET status='accepted' WHERE id=?", (proposed_id,))
        db.execute("INSERT INTO heads VALUES (?,?)", (cost_path, proposed_id))
    accept_ms = (time.perf_counter()-started)*1000
    approved_payload = db.execute(
        "SELECT changes.payload FROM heads JOIN changes ON changes.id=heads.change_id WHERE heads.path=?",
        (cost_path,)).fetchone()[0]
    assert digest(cbor2.loads(zstd.ZstdDecompressor().decompress(approved_payload))) == updated_hash
    # A second actor edits the same field from the original base.
    conflicting = copy.deepcopy(original)
    conflicting["attributes"]["openaec::cost::estimateItem"]["rate"] += 2
    db.execute("INSERT INTO changes(path,base_hash,payload,status) VALUES (?,?,?,'proposed')",
               (cost_path, original_hash, compressor.compress(cbor2.dumps(conflicting))))
    conflicting_id = db.execute("SELECT last_insert_rowid()").fetchone()[0]
    db.commit()
    conflict_detected = False
    db.execute("BEGIN IMMEDIATE")
    try:
        proposal = db.execute("SELECT path,base_hash FROM changes WHERE id=?",
                              (conflicting_id,)).fetchone()
        active_payload = db.execute(
            "SELECT changes.payload FROM heads JOIN changes ON changes.id=heads.change_id WHERE heads.path=?",
            (proposal[0],)).fetchone()[0]
        active_hash = digest(cbor2.loads(zstd.ZstdDecompressor().decompress(active_payload)))
        if active_hash != proposal[1]:
            raise ValueError("The proposed base revision is stale")
        db.execute("UPDATE changes SET status='accepted' WHERE id=?", (conflicting_id,))
        db.execute("UPDATE heads SET change_id=? WHERE path=?", (conflicting_id,cost_path))
        db.commit()
    except ValueError:
        db.rollback()
        conflict_detected = True
    assert conflict_detected
    assert db.execute("SELECT change_id FROM heads WHERE path=?", (cost_path,)).fetchone()[0] == proposed_id
    assert db.execute("SELECT status FROM changes WHERE id=?", (conflicting_id,)).fetchone()[0] == "proposed"
    assert digest(current) == original_hash, "The historical base must remain intact"
    assert db.execute("SELECT COUNT(*) FROM changes").fetchone()[0] == 2
    wal = Path(str(database) + "-wal")
    wal_bytes = wal.stat().st_size
    db.close()
    untouched = set(baseline) - {target_document, "manifest.json"}
    assert {p: digest(new_dataset[p]) for p in untouched} == {p: digest(baseline[p]) for p in untouched}
    revised_nodes = {r["path"]: r["node"] for r in source_rows(new_dataset)}
    assert set(revised_nodes) == set(nodes)
    assert all(digest(revised_nodes[path]) == digest(value)
               for path, value in nodes.items() if path != cost_path)
    save_json(args.output, {
        "costPath": cost_path, "baseHash": original_hash, "acceptedHash": updated_hash,
        "flatRewrites": results,
        "sqlite": {"proposalMs": proposal_ms, "acceptMs": accept_ms, "walBytes": wal_bytes,
                   "baseRetained": True, "proposalInvisibleUntilAccepted": True,
                   "staleBaseConflictDetected": conflict_detected,
                   "allOtherSourceDocumentsUnchanged": True},
    })
    print(json.dumps({"updated": cost_path, "walBytes": wal_bytes, "conflictDetected": conflict_detected}), flush=True)

def main():
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="command", required=True)
    prep = sub.add_parser("prepare")
    prep.add_argument("--source", type=Path, required=True)
    prep.add_argument("--output", type=Path, required=True)
    for command in ("worker", "matrix", "materialize", "update"):
        part = sub.add_parser(command)
        part.add_argument("--root", type=Path, required=True)
        if command != "worker":
            part.add_argument("--output", type=Path, required=True)
        if command == "worker":
            part.add_argument("--format", choices=FORMATS, required=True)
            part.add_argument("--case", choices=("full", "beam", "floor", "drawing"), required=True)
        if command == "matrix":
            part.add_argument("--repeats", type=int, default=3)
    args = parser.parse_args()
    {"prepare": prepare, "worker": worker, "matrix": matrix,
     "materialize": materialize, "update": update_probe}[args.command](args)

if __name__ == "__main__":
    main()
