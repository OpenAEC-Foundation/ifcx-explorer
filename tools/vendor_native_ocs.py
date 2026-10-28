"""Package the qualified local OCS build; keep the legacy Document test runtime.

Usage: python tools/vendor_native_ocs.py .studio-dev/native-build
Source patches/lock/build.json must already be recorded under vendor/ocs/native-source.
"""
from pathlib import Path
import gzip
import hashlib
import json
import re
import sys

root = Path(__file__).resolve().parents[1]
vendor = root / "viewer/vendor/ocs"
build = Path(sys.argv[1]).resolve()
manifest_path = vendor / "manifest.json"
manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
source = json.loads((vendor / "native-source/build.json").read_text(encoding="utf-8"))

def sha(data):
    return hashlib.sha256(data).hexdigest()

def native_path(name):
    return (name in {"index.html", "ocs-control.js", "ocs-parse-worker.js", "locale-labels.json", "discussions.json", "videos.json"}
        or re.fullmatch(r"OpenCADStudio-[^/]+\.(js|wasm)", name) is not None
        or name.startswith("snippets/")
        or name.startswith("worker_pkg/")
        or re.fullmatch(r"logo-[^/]+\.svg", name) is not None)

def embedded_html(data):
    text = data.decode("utf-8")
    text = re.sub(r"<script\b[^>]*>.*?</script>", lambda m: "" if ("openaec-analytics-loader" in m[0] or "navigator.serviceWorker.register" in m[0]) else m[0], text, flags=re.I | re.S)
    text = re.sub(r'<link\b[^>]*rel=["\']manifest["\'][^>]*>', "", text, flags=re.I)
    if any(marker in text for marker in ["analytics.js", "serviceWorker.register", "WebSocket("]):
        raise ValueError("Unexpected network/reload loader remains in the embedding HTML")
    return text.replace("</body>", '<script type="module" src="ocs-bridge.mjs"></script></body>').encode("utf-8")

if not (build / "index.html").is_file() or not (build / "worker_pkg/ocs_web_worker_bg.wasm").is_file():
    raise ValueError("Complete app AND protocol6 parserworker build required")
# Verify the exact source records before replacing any existing packed assets.
for key in ["studio", "document"]:
    record = source[key]
    if sha((vendor / record["patch"]).read_bytes()) != record["patchSha256"]:
        raise ValueError("Source patch checksum differs from recorded build input")
if sha((vendor / source["lockfile"]).read_bytes()) != source["lockfileSha256"]:
    raise ValueError("Native lockfile checksum differs from recorded build input")

inputs = [(path.relative_to(build).as_posix(), path) for path in build.rglob("*") if path.is_file() and native_path(path.relative_to(build).as_posix())]
if len([name for name, _ in inputs if re.fullmatch(r"OpenCADStudio-[^/]+_bg\.wasm", name)]) != 1:
    raise ValueError("Expected one native Studio WASM")
new_entries = []
written = set()
for name, path in sorted(inputs):
    data = path.read_bytes()
    if name == "index.html":
        data = embedded_html(data)
    packed = gzip.compress(data, compresslevel=9, mtime=0)
    parts = []
    for index, offset in enumerate(range(0, len(packed), 8 * 1024 * 1024)):
        part_name = name + f".part{index:03d}.gz"
        target = (vendor / part_name).resolve()
        if not target.is_relative_to(vendor.resolve()):
            raise ValueError("Unsafe asset path")
        target.parent.mkdir(parents=True, exist_ok=True)
        chunk = packed[offset:offset + 8 * 1024 * 1024]
        target.write_bytes(chunk)
        written.add(target)
        parts.append({"path": part_name, "sha256": sha(chunk)})
    new_entries.append({"path": name, "bytes": len(data), "sha256": sha(data), "parts": parts})

for old in manifest["files"]:
    if native_path(old["path"]):
        for part in old.get("parts", []):
            path = (vendor / part["path"]).resolve()
            if not path.is_relative_to(vendor.resolve()):
                raise ValueError("Unsafe previous asset path")
            if path not in written and path.is_file():
                path.unlink()
manifest["files"] = sorted([e for e in manifest["files"] if not native_path(e["path"])] + new_entries, key=lambda e: e["path"])
for bridge in manifest["bridge"]:
    bridge["sha256"] = sha((vendor / bridge["path"]).read_bytes())
manifest["nativeImport"] = source
manifest["localBridgeChanges"] = [
    "Persistent keyed native documents and source-free activation probes",
    "Actual native IFCX import mappings/diagnostics bound to the opened documentId and exact source SHA256",
    "Closed/reopened document mapping refresh and stale project/document/selection fences",
]
manifest_path.write_bytes((json.dumps(manifest, indent=2) + "\n").encode("utf-8"))
print(json.dumps({"nativeFiles": len(new_entries), "qualification": source["qualification"], "profile": source["profile"], "studioWasmBytes": next(e["bytes"] for e in new_entries if re.fullmatch(r"OpenCADStudio-[^/]+_bg\.wasm", e["path"]))}))
