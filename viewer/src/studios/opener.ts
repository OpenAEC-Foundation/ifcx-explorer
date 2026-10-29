import { matchesHandoff, protocol } from "./protocol";
import type { Studio, StudioFile } from "./adapters";
const studioEnv = (import.meta as ImportMeta & { env?: Record<string, string> })
  .env;
export const studioTargets = {
  planner: studioEnv?.VITE_IFCX_PLANNER_URL || "http://127.0.0.1:5177/",
  calc: studioEnv?.VITE_IFCX_CALC_URL || "http://127.0.0.1:5175/",
  pile: studioEnv?.VITE_IFCX_PILE_URL || "http://127.0.0.1:5176/",
};
export function openStudio(
  app: Studio,
  file: StudioFile,
  report: (s: string, error?: boolean) => void,
): () => void {
  const target = new URL(studioTargets[app]),
    token = crypto.randomUUID();
  target.hash = new URLSearchParams({
    "ifcx-handoff": token,
    origin: location.origin,
  }).toString();
  const child = window.open(target.href, "_blank");
  if (!child) {
    report(
      "Nieuw tabblad geblokkeerd. Sta pop-ups toe of download het projectbestand.",
      true,
    );
    return () => {};
  }
  let sent = false,
    closed = false;
  const finish = (message: string, error = false) => {
    if (closed) return;
    if (error && !child.closed)
      child.postMessage(
        { protocol, version: 1, token, app, type: "cancel" },
        target.origin,
      );
    closed = true;
    clearTimeout(timeout);
    clearInterval(poll);
    window.removeEventListener("message", receive);
    report(message, error);
  };
  const receive = (e: MessageEvent) => {
    if (
      !matchesHandoff(e, { origin: target.origin, source: child, token, app })
    )
      return;
    if (e.data.type === "ready" && !sent) {
      sent = true;
      child.postMessage(
        { protocol, version: 1, token, app, type: "project", file },
        target.origin,
      );
      report("Project wordt in de app geladen…");
    }
    if (sent && e.data.type === "loaded")
      finish(
        `Project geopend · ${String(e.data.summary ?? "laden bevestigd")}`,
      );
    if (sent && e.data.type === "error")
      finish(
        `Openen mislukt: ${String(e.data.message ?? "onbekende fout")}. Het projectbestand kan worden gedownload.`,
        true,
      );
  };
  window.addEventListener("message", receive);
  const timeout = setTimeout(
    () =>
      finish(
        "Geen laadbevestiging ontvangen. Controleer de lokale appserver of download het projectbestand.",
        true,
      ),
    60000,
  );
  const poll = setInterval(() => {
    if (child.closed)
      finish("Het app-tabblad is gesloten; er is geen laadbevestiging.", true);
  }, 1000);
  report("App wordt geopend in een nieuw tabblad…");
  return () => finish("Projectoverdracht afgebroken.", true);
}
export function downloadStudio(file: StudioFile): void {
  const url = URL.createObjectURL(
    new Blob([file.contents], { type: file.mediaType }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
