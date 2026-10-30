import {
  readPreparedManifest,
  readPreparedBlob,
  readReferenceZip,
  type PreparedManifest,
} from "./prepared-reference";
import type { ProjectSession } from "../generated/ifcx_wasm";
let session: ProjectSession | undefined;
let prepared: PreparedManifest | undefined;
let api: Promise<typeof import("../generated/ifcx_wasm.js")> | undefined;
const wasm = () =>
  (api ??= (async () => {
    const m = await import("../generated/ifcx_wasm.js");
    await m.default();
    return m;
  })());
let recovering: Promise<ProjectSession> | undefined;
async function recoverZip() {
  if (session) return session;
  if (!prepared) throw Error("No prepared reference to recover");
  const packageSha = prepared.packageSha256;
  return (recovering ??= (async () => {
    const bytes = await readReferenceZip(packageSha);
    const { ProjectSession } = await wasm();
    const next = new ProjectSession(bytes);
    try {
      next.browser_project();
    } catch (error) {
      next.free();
      throw error;
    }
    session = next;
    return next;
  })().catch((error) => {
    recovering = undefined;
    throw error;
  }));
}
self.onmessage = async (
  event: MessageEvent<{
    id: number;
    op: string;
    bytes?: ArrayBuffer;
    sheet?: string;
  }>,
) => {
  const message = event.data;
  try {
    let json: string;
    if (message.op === "prepared") {
      const response = await fetch("/reference-startup.json", {
        cache: "no-cache",
      });
      if (!response.ok)
        throw Error("Prepared manifest HTTP " + response.status);
      if (Number(response.headers.get("content-length")) > 65536)
        throw Error("Prepared manifest too large");
      const text = await response.text();
      if (text.length > 65536) throw Error("Prepared manifest too large");
      const next = readPreparedManifest(JSON.parse(text));
      json = await readPreparedBlob(next.projection);
      session?.free();
      session = undefined;
      prepared = next;
    } else if (message.op === "load" && message.bytes instanceof ArrayBuffer) {
      const { ProjectSession } = await wasm();
      const next = new ProjectSession(new Uint8Array(message.bytes));
      try {
        json = next.browser_project();
      } catch (error) {
        next.free();
        throw error;
      }
      session?.free();
      session = next;
      prepared = undefined;
    } else if (message.op === "source" && typeof message.sheet === "string") {
      if (prepared) {
        const blob = prepared.drawings[message.sheet];
        try {
          if (!blob) throw Error("Prepared drawing unavailable");
          json = await readPreparedBlob(blob);
        } catch (error) {
          console.warn(
            "Prepared drawing unavailable; recovering exact reference ZIP",
            message.sheet,
            error,
          );
          json = (await recoverZip()).cad_source(message.sheet);
        }
      } else if (session) json = session.cad_source(message.sheet);
      else throw Error("No project session");
    } else throw Error("Ongeldig verzoek aan de projectsessie.");
    self.postMessage({ id: message.id, json });
  } catch (error) {
    self.postMessage({ id: message.id, error: String(error) });
  }
};
