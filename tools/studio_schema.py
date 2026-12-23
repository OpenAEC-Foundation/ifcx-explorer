"""Store the verified OpenAEC release offline, and the definitions the viewer checks."""
import argparse
import hashlib
import json
from pathlib import Path

VERSION = "2026.52.1"
SOURCE = f"https://github.com/OpenAEC-Foundation/ifcx-schema/releases/download/v{VERSION}/openaec.ifcx"
SHA256 = "9c1f337eaa3dfaa0621e9ce5f8918d51358d6235f64a1cbfb1934be0889fb6f5"
SCHEMAS = Path(__file__).resolve().parents[1] / "crates/ifcx-reference/schemas"
RELEASE = SCHEMAS / "openaec.ifcx"
OUTPUT = SCHEMAS / "studios.json"
KEYS = (
    "openaec::planning::activity",
    "openaec::planning::sequence",
    "openaec::quantity",
    "openaec::cost::estimateItem",
    "openaec::cpt",
    "openaec::foundation::loadPoint",
    "openaec::foundation::pile",
    "openaec::foundation::pilePlan",
    "openaec::opps::planView",
    "openaec::explorer::cptProfile",
    "openaec::explorer::pilePlanInput",
)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("release", type=Path, help=SOURCE)
    parser.add_argument("--check", action="store_true", help="Compare without writing")
    args = parser.parse_args()
    data = args.release.read_bytes()
    if hashlib.sha256(data).hexdigest() != SHA256:
        parser.error(f"Expected the exact release asset {SOURCE}")
    doc = json.loads(data)
    if doc["header"]["id"] != SOURCE or doc["header"]["openaecSchema"] != VERSION:
        parser.error("Unexpected schema identity")
    subset = {
        "source": SOURCE,
        "version": VERSION,
        "sha256": SHA256,
        "license": "MPL-2.0",
        "schemas": {key: doc["schemas"][key] for key in KEYS},
    }
    text = json.dumps(subset, indent=2, ensure_ascii=False) + "\n"
    for path, content in ((RELEASE, data), (OUTPUT, text.encode("utf-8"))):
        if not args.check:
            path.write_bytes(content)
        elif path.read_bytes() != content:
            parser.error(f"{path} differs from {SOURCE}")
    print(f"{RELEASE.name}, {OUTPUT.name}: v{VERSION}, {len(KEYS)} definitions for the viewer")


if __name__ == "__main__":
    main()
