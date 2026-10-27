import {
  handshakeConfig,
  matchesHandoff,
  protocol,
} from "../viewer/src/studios/protocol";
type FilePayload = {
  name: string;
  contents: string;
  mediaType: string;
  warning: string;
};
export type ImportGuard = { signal: AbortSignal; assertActive: () => void };
export function receiveProject(
  app: string,
  load: (file: FilePayload, guard: ImportGuard) => Promise<string>,
): void {
  const config = handshakeConfig(location.hash);
  if (!config || !window.opener) return;
  const opener = window.opener,
    abort = new AbortController(),
    deadline = Date.now() + 60000;
  let started = false,
    finished = false;
  const banner = document.createElement("div");
  banner.id = "ifcx-integration-status";
  banner.setAttribute("role", "status");
  banner.style.cssText =
    "position:fixed;bottom:0;left:0;right:0;z-index:2147483647;background:#402c07;color:#fff4d0;padding:6px 12px;font:12px Inter,sans-serif;pointer-events:none;";
  banner.textContent = "IFCX: wachten op project…";
  document.body.append(banner);
  const send = (type: string, extra: object = {}) =>
    opener.postMessage(
      { protocol, version: 1, token: config.token, app, type, ...extra },
      config.origin,
    );
  const cleanup = () => {
    clearInterval(ready);
    clearTimeout(expiry);
    window.removeEventListener("message", receive);
  };
  const revoke = (message: string) => {
    if (finished) return;
    finished = true;
    abort.abort();
    cleanup();
    banner.textContent = message;
    banner.dataset.error = "true";
  };
  const guard: ImportGuard = {
    signal: abort.signal,
    assertActive: () => {
      if (abort.signal.aborted || Date.now() >= deadline || opener.closed)
        throw Error("IFCX overdracht afgebroken of verlopen");
    },
  };
  const receive = async (e: MessageEvent) => {
    if (finished || !matchesHandoff(e, { ...config, source: opener, app }))
      return;
    if (e.data.type === "cancel") {
      revoke("IFCX: overdracht afgebroken; open opnieuw vanuit de viewer.");
      return;
    }
    if (started || e.data.type !== "project") return;
    started = true;
    clearInterval(ready);
    try {
      const file = e.data.file;
      if (
        !file ||
        typeof file.contents !== "string" ||
        file.contents.length > 32000000 ||
        typeof file.name !== "string" ||
        typeof file.warning !== "string"
      )
        throw Error("Invalid IFCX payload");
      guard.assertActive();
      banner.textContent = file.warning;
      const summary = await load(file, guard);
      guard.assertActive();
      finished = true;
      cleanup();
      banner.textContent = `IFCX · ${summary} · ${file.warning}`;
      banner.dataset.loaded = "true";
      send("loaded", { summary });
      history.replaceState(null, "", location.pathname + location.search);
    } catch (error) {
      if (finished) return;
      finished = true;
      abort.abort();
      cleanup();
      banner.textContent = `IFCX: ${String(error)}`;
      banner.dataset.error = "true";
      send("error", { message: String(error) });
    }
  };
  window.addEventListener("message", receive);
  const ready = setInterval(() => send("ready"), 250);
  const expiry = setTimeout(
    () => revoke("IFCX: overdracht verlopen; open opnieuw vanuit de viewer."),
    60000,
  );
  send("ready");
}
