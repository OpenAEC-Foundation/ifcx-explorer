"""Create the IFC-only example from the checked, curated reference archive."""
import hashlib
import json
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parents[2]
ARCHIVE = ROOT / "examples/reference-school.ifcx.zip"
SCHEMA = ROOT / "viewer/src/inspect/samples/openaec-2026.52.1.ifcx"
OUT = ROOT / "viewer/generated/beatrix"
PACKAGE = OUT / "beatrix.ifcx.zip"
CATALOG = OUT / "index.json"
MESH = "usd::usdgeom::mesh"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def encode(obj):
    return json.dumps(obj, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()


def build():
    source_hash = digest(ARCHIVE.read_bytes())
    schema = SCHEMA.read_bytes()
    if digest(schema) != "9c1f337eaa3dfaa0621e9ce5f8918d51358d6235f64a1cbfb1934be0889fb6f5":
        raise ValueError("Unexpected OpenAEC schema")
    fingerprint = digest(encode([source_hash, digest(schema), digest(Path(__file__).read_bytes())]))
    if PACKAGE.exists() and CATALOG.exists():
        catalog = json.loads(CATALOG.read_bytes())
        if catalog["inputs"] == fingerprint and catalog["sha256"] == digest(PACKAGE.read_bytes()):
            return
    OUT.mkdir(parents=True, exist_ok=True)
    release = json.loads(schema)
    uri = release["header"]["id"]
    with zipfile.ZipFile(ARCHIVE) as archive:
        manifest = json.loads(archive.read("manifest.json"))
        hashes = {f["path"]: f["sha256"] for f in manifest["files"]}

        def read(name):
            raw = archive.read(name + ".ifcx")
            if digest(raw) != hashes[name + ".ifcx"]:
                raise ValueError(name)
            return json.loads(raw)

        project = read("project")
        node = project["data"][0]
        node["children"] = {"site": "/site"}
        attrs = node["attributes"]
        attrs["openaec::label"] = "Beatrix · IFC"
        coverage = attrs["openaec::coverage"]
        coverage["issues"] = [
            item for item in coverage["issues"]
            if not item.get("node", "").startswith("/ground/")
        ]
        attrs["openaec::coverage"].pop("roomBoundaryStatus", None)
        attrs["openaec::project"].update(
            scope="Curated IFC building model only.",
            sourceToDisplay="World coordinates in metres, Z up. Placement is baked into the meshes.",
        )
        # Retain exactly the IFC source record, without plans or study data.
        sources = read("sources/register")["data"]
        project["data"].append(next(x for x in sources if x["path"] == "/sources/building-ifc"))
        for part in ["context", "architecture", "services", "foundation"]:
            for entry in read("models/" + part)["data"]:
                a = entry["attributes"]
                if a.get("openaec::provenance", {}).get("source") == "/sources/plans":
                    continue
                # Pile Plan loads do not belong to the IFC model. Keep the
                # IfcPile, its phase, properties and exact source geometry.
                # The length comes from the same pile schedule.
                if a.pop("openaec::foundation::pile", None):
                    a.pop("bsi::ifc::prop::Length", None)
                project["data"].append(entry)

    project["imports"] = [{"uri": uri}]
    project["header"].update(id="urn:openaec:beatrix:ifc", openaecSchema=release["header"]["dataVersion"])
    data = project["data"]
    paths = {e["path"] for e in data}
    elements = {p for p in paths if p.startswith("/elements/")}
    storeys = [e for e in data if e["path"].startswith("/storeys/")]
    if len(storeys) != 4 or len(elements) != 2848 or elements != {
        child for storey in storeys for child in storey["children"].values()
    }:
        raise ValueError("Unexpected storey membership")
    meshes = [e["attributes"][MESH] for e in data if MESH in e["attributes"]]
    if len(paths) != len(data) or len(meshes) != 2746 or len(data) != 4124:
        raise ValueError("Unexpected geometry inventory")
    for e in data:
        if set(e["attributes"]) - release["schemas"].keys():
            raise ValueError(set(e["attributes"]) - release["schemas"].keys())
        if not set(e.get("children", {}).values()) <= paths:
            raise ValueError("Unresolved child: " + e["path"])
    for mesh in meshes:
        if any(n != 3 for n in mesh["faceVertexCounts"]) or len(mesh["faceVertexCounts"]) * 3 != len(mesh["faceVertexIndices"]):
            raise ValueError("Non-triangular IFC geometry")
    model = encode(project)
    manifest.update(
        projectId="urn:openaec:beatrix",
        entrypoint=project["header"]["id"],
        requiredProfiles=[project["header"]["openaecProfile"]],
        files=[
            dict(id=project["header"]["id"], path="project.ifcx",
                 sha256=digest(model), profile=project["header"]["openaecProfile"]),
            dict(id=uri, path="schemas/openaec.ifcx",
                 sha256=digest(schema), profile="ifcx-alpha"),
        ],
    )
    entries = {}
    files = [
        ("manifest.json", encode(manifest)),
        ("project.ifcx", model),
        ("schemas/openaec.ifcx", schema),
    ]
    with zipfile.ZipFile(PACKAGE, "w") as archive:
        for name, raw in files:
            info = zipfile.ZipInfo(name)
            info.create_system = 3  # Stable ZIP metadata on Windows and Linux
            archive.writestr(info, raw, compress_type=zipfile.ZIP_DEFLATED)
            entries[name] = dict(
                offset=info.header_offset + 30 + len(name),
                size=info.compress_size,
                raw=len(raw),
            )
    CATALOG.write_bytes(encode(dict(
        inputs=fingerprint, archive=source_hash, sha256=digest(PACKAGE.read_bytes()),
        bytes=PACKAGE.stat().st_size, entries=entries,
    )))
    print("Beatrix IFC", len(paths), "objects,", len(meshes), "meshes,", PACKAGE.stat().st_size, "bytes")


if __name__ == "__main__":
    build()
