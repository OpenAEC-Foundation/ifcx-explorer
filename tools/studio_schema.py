"""Extract the offline Studio definitions from a verified OpenAEC release."""
import argparse
import hashlib
import json
from pathlib import Path

VERSION = "2026.52.0"
SOURCE = f"https://github.com/OpenAEC-Foundation/ifcx-schema/releases/download/v{VERSION}/openaec.ifcx"
SHA256 = "53bc7e9073ae921000862eed7301c278ace20c43e7fca383acf816b5f366e857"
OUTPUT = Path(__file__).resolve().parents[1] / "crates/ifcx-reference/schemas/studios.json"
KEYS = (
    "openaec::planning::activity",
    "openaec::quantity",
    "openaec::cost::costItem",
    "openaec::cost::estimateItem",
    "openaec::foundation::pilePlan",
    "openaec::opps::planView",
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
    if args.check:
        if OUTPUT.read_text(encoding="utf-8") != text:
            parser.error(f"{OUTPUT} differs from {SOURCE}")
    else:
        OUTPUT.write_bytes(text.encode("utf-8"))
    print(f"{OUTPUT.name}: {len(KEYS)} definitions from v{VERSION}")


if __name__ == "__main__":
    main()
