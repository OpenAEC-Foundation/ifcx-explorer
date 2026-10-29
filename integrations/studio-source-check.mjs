import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
/** Reject every native source change outside the reviewed patch and generated receiver. */
export function assertStudioSource(source, patchFile, generatedFiles = []) {
  const options = { cwd: source, windowsHide: true };
  const actual = execFileSync(
    "git",
    ["diff", "--binary", "--no-ext-diff", "--no-textconv", "HEAD"],
    options,
  );
  if (!actual.equals(readFileSync(patchFile)))
    throw Error(
      "Undeclared Studio source changes; preserve and review the checkout before building.",
    );
  const allowed = new Set(generatedFiles);
  const untracked = execFileSync(
    "git",
    ["ls-files", "--others", "--exclude-standard", "-z"],
    options,
  )
    .toString("utf8")
    .split("\0")
    .filter(Boolean);
  if (untracked.some((p) => !allowed.has(p)))
    throw Error(
      "Undeclared untracked Studio source: " +
        untracked.filter((p) => !allowed.has(p)).join(", "),
    );
}
