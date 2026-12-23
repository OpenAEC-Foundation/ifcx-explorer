"""Make the local, read-only sections experiment from the curated Beatrix fixture."""
import json
import re
import zipfile
from collections import defaultdict

from beatrix import OUT, PACKAGE, build, digest, encode

TARGET = OUT / "Beatrix.ifcx"
SCHEMA = "schemas/openaec.ifcx"
DRAWING = "drawings/begane-grond.ifccad"


def table_id(key):
    return "tables/" + re.sub("[^0-9A-Za-z._-]", "_", key.replace("::", "."))


def pack_node(node, tables):
    result = {}
    for field, values in node.items():
        if field == "path":
            result[field] = values
            continue
        if field not in ("attributes", "children", "inherits"):
            raise ValueError(f"Unexpected Beatrix field {field}")
        entries = result[field] = []
        for key, value in values.items():
            if value is None:
                entries.append(dict(name=key, opinion="DELETE"))
                continue
            if field == "attributes":
                rows = tables[key]
                rows.append(encode(value))
                value = dict(typeID=table_id(key), componentIndex=len(rows) - 1)
            entries.append(dict(name=key, opinion="VALUE", value=value))
    return result


def chunks(name, nodes):
    if name != DRAWING:
        return [nodes]
    # Beatrix appends the annotation layers, styles, dimensions and texts.
    # Preserve the source order and the single CAD layer's identity.
    split = next(i for i, n in enumerate(nodes)
                 if n["attributes"].get("ifccad::layer::name") == "A-Maatvoering")
    return [nodes[:split], nodes[split:]]


def write(archive, name, data):
    info = zipfile.ZipInfo(name)
    info.create_system = 3
    archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED)


def main():
    build()
    sections, stack, tables, imports = [], [], defaultdict(list), []
    with zipfile.ZipFile(PACKAGE) as src:
        manifest = json.loads(src.read("manifest.json"))
        files = {f["id"]: f for f in manifest["files"]}
        schema = src.read(SCHEMA)
        definitions = json.loads(schema)["schemas"]
        for identity in manifest["layerOrder"]:
            file = files[identity]
            name = file["path"]
            raw = src.read(name)
            doc = json.loads(raw)
            header = doc["header"]
            if digest(raw) != file["sha256"] or header["id"] != identity or doc["schemas"]:
                raise ValueError(f"Unexpected Beatrix source {name}")
            for item in doc["imports"]:
                if item not in imports:
                    imports.append(item)
            layer = dict(
                layerId=identity, sourcePath=name, sourceSha256=file["sha256"],
                sectionIndices=[], imports=doc["imports"], sourceHeader=header,
                keyOrder=list(doc), jsonStyle="indent2" if name == DRAWING else "compact",
            )
            stack.append(layer)
            for chunk in chunks(name, doc["data"]):
                layer["sectionIndices"].append(len(sections))
                keys = ("id", "dataVersion", "author", "timestamp", "application")
                sections.append(dict(
                    header={k: header.get(k, "") for k in keys},
                    nodes=[pack_node(node, tables) for node in chunk],
                ))
    if len({table_id(k) for k in tables}) != len(tables):
        raise ValueError("Duplicate table name")
    if imports != [dict(uri=json.loads(schema)["header"]["id"])]:
        raise ValueError("Expected the embedded Beatrix schema")
    refs = [dict(filename=table_id(k) + ".ndjson", type="NDJSON", schema=definitions[k])
            for k in sorted(tables)]
    index = dict(header=dict(ifcxVersion="post-alpha"), imports=imports,
                 attributeTables=refs, sections=sections)
    meta = dict(experiment="OpenAEC sections 0.1", entrypoint=manifest["entrypoint"],
                schemaSources=[dict(uri=imports[0]["uri"], path=SCHEMA, sha256=digest(schema))],
                layerStack=stack, sourceManifest=manifest)
    with zipfile.ZipFile(TARGET, "w") as dest:
        write(dest, "index.json", encode(index))
        write(dest, "openaec-layers.json", encode(meta))
        write(dest, SCHEMA, schema)
        for key, rows in sorted(tables.items()):
            write(dest, table_id(key) + ".ndjson", b"\n".join(rows))
    print(TARGET, len(stack), "layers,", len(sections), "sections,", len(tables), "tables")


if __name__ == "__main__":
    main()
