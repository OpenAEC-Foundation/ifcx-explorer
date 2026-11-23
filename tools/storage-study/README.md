# IFCX storage investigation

This is an exploratory benchmark of physical storage and selective access for
the existing reference-school source values. It is not a new supported IFCX
format, a browser rendering benchmark, or a post-alpha implementation.

## Reproduction

Use Python 3.14 on Windows and a dedicated virtual environment. Install the
versions in requirements.txt. All heavy finite commands must run through the
computer-wide build-slot runner specified in AGENTS.md.

Run from the repository root and pass the actual path to study.py.

1. python study.py prepare --source examples/reference-school.ifcx.zip --output <new-data-dir>
2. python study.py materialize --root <data-dir> --output <new-restored-project-dir>
3. Validate the restored directory with the existing ifcx-reference validate CLI.
4. python study.py matrix --root <data-dir> --output <results.json> --repeats 3
5. python study.py update --root <data-dir> --output <update-results.json>

## Cases and preservation

The complete dataset includes every original JSON field from all IFCX source
documents and the source manifest. Object-key order and textual JSON spelling
are outside the semantic comparison. Arrays, numbers, strings, optional values,
unknown attributes, schemas, imports, identities and relationships are retained.

Full readback compares a canonical SHA-256 per complete source document,
including its original manifest metadata. There are no hand-picked fields.
Native readback reconstructs the same JSON values and recalculates manifest file
checksums for the new JSON serialization. Original source fingerprints remain
in the evidence. No dimension, reference or result is adjusted to pass readback.

The current reference has unique source node paths. The experiment asserts this.
General IFCX layer composition is outside this bounded study.

A beam query returns the source beam plus every source node linked to it by
drawing, quantity, cost, activity, analysis and report relations. A floor query
returns whole source nodes assigned to the ground storey. A drawing query
returns every source node in the ground drawing document. Query slices retain
outgoing references but are not standalone closed projects. Every result is
compared in full with its control digest and node count.

## Physical variants

- Original loose files and the original delivered DEFLATE ZIP.
- One logical JSON document set compressed with Zstd level 3.
- The same complete document set encoded as CBOR then Zstd level 3. This is a
  full generic JSON-value mapping, not IFCCAD's CAD-projection mapping.
- Experimental index plus per-attribute NDJSON tables, in ZIP STORE and
  DEFLATE level 6. This models post-alpha-like attribute references and VALUE
  opinions while retaining source document boundaries. Children and inherits
  keep their alpha representation. It is not a conforming post-alpha writer.
- SQLite with complete JSON node records and derived indexes.
- SQLite with complete CBOR node records individually compressed using Zstd 3,
  plus the same indexes. Per-record compression trades ratio for access.
- Parquet with typed path/document/ordinal/storey/class columns and complete
  CBOR node payloads, Zstd 3 and 1,024-node row groups. Explicit links are a
  second table sorted by target. This is an indexed hybrid, not a fully
  decomposed columnar encoding of every mesh coordinate and attribute.

SQLite and Parquet preserve source document envelopes separately and reconstruct
nodes in source order. Access columns and indexes duplicate a bounded part of
the node information. All required files count toward size.

## Timing and memory

Each trial starts a fresh Python process. Operations include library startup
inside the loader, file IO, decoding and materializing the requested JSON values.
Proof hashing follows the operation timer and memory sample. Process wall time
is also recorded. Windows peak private commit and peak working set include the
interpreter, libraries and transient buffers. They are not browser/GPU memory.

The filesystem cache is not purged. These are randomized warm-cache trials,
not cold-disk measurements. Operations are sequential and repeated. Parquet
reads use one reader thread. The shared runner affinity and priority apply.
Runner owners, available RAM and system CPU ticks are sampled per operation.
A cooperatively quiet window cannot exclude unrelated apps.

The study measures source-value materialization, not graph composition, native
CAD opening, calculation execution or rendering. Native loader readback is a
separate compatibility check. Timings depend on these readers and Python
codecs; they are not intrinsic language-independent format performance.

## Change-policy experiment

The baseline is retained. A proposed cost-item change is stored separately and
stays outside the current head until accepted. A second proposal using the old
base is rejected inside an immediate SQLite transaction. The accepted head and
original node remain intact. This optimistic revision guard covers one object;
cross-object engineering conflicts and approval permissions remain design work.

The SQLite WAL byte count is the journal footprint, not physical device writes
or network transfer size. Flat-file saves use full re-encoding in this prototype.
Selective archive updates, binary diffs and segmented flat files are untested.


## Grouped SQLite supplement

grouped_sqlite.py uses the same source fingerprints, result oracle, fresh-process
worker and matrix. It groups up to 256 complete nodes by source document/storey/
ordinal, encodes each group as CBOR, and compresses it with Zstd 3. The path index
locates nodes inside blocks. All source ordering is restored during full reads.
Run prepare-blocks with the data directory, then matrix with the ordinary flags.
The supplemental 12 trials ran in the same coordinated window after the first
108, rather than being interleaved with the other variants.

## Selective file readers

The original ZIP and directory readers open only the requested drawing document.
For the ground floor they read the existing models/ files, which contain the
source spatial hierarchy and model nodes. The table reader materializes the
whole JSON index but decodes only requested payload rows; NDJSON access still
scans preceding lines. This deliberately uses the selective capabilities of the
flat-file candidates rather than forcing every query through a full project load.

## Dependency revision guard

revision_dependencies.py checks a second kind of conflict. A cost proposal can
match the current cost revision yet depend on an older quantity. The example
accepts a separate quantity change and then refuses the cost proposal inside
a transaction. This demonstrates an explicit input read-set, not automatic
engineering validation. The baseline query benchmark reads immutable snapshots.
Accepted heads in the revision experiment are resolved by its separate current-
revision query; no production Studio save/open integration is claimed.

## Native compatibility evidence

native_readback.py accepts --binary <existing-ifcx-reference-exe>, --restored
<materialized-directory>, --updated <data-directory/updated-source.zip>, and
--output <evidence-json>. Run it through the shared runner. It checks the source,
restored and edited projects for 25 documents, 85,622 nodes, 338,715 links and zero
warnings. This supplementary check is outside the quiet timing window.

The measured artifacts and dedicated Python environment are reproducible and
were removed after the study. Source, pinned dependencies, full trial logs and
preservation fingerprints are retained. No extra Cargo target was created.
