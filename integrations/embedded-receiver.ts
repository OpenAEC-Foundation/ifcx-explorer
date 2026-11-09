/** Parent bridge for pinned Planner/Pile frames; native application readers/writers remain authoritative. */
export const embeddedProtocol = "openaec-ifcx-embedded";
export type EmbeddedFile = { name: string; contents: string; warning: string };
export type EmbeddedGuard = { assertActive(): void };
export function embeddedConfig(host: Window) {
  const p = new URLSearchParams(host.location.hash.slice(1)),
    token = p.get("ifcx-embed"),
    origin = p.get("origin");
  if (
    host.parent === host ||
    origin !== host.location.origin ||
    !token ||
    !/^[a-f0-9-]{36}$/i.test(token)
  )
    return;
  return { token, origin };
}
export function connectEmbedded(
  host: Window,
  app: string,
  handlers: {
    load(file: EmbeddedFile, guard: EmbeddedGuard): Promise<string>;
    exportFile(): Promise<string>;
    setTheme?(theme: string): void;
    setLanguage?(language: "nl" | "en"): void | Promise<void>;
    select?(selection: {
      ids: string[];
      column?: "quantity" | "description";
    }): Promise<string>;
  },
) {
  const config = embeddedConfig(host);
  let disposed = false,
    state = "waiting",
    summary = "";
  let language: "nl" | "en" | undefined;
  let languageQueue = Promise.resolve();
  const guard = {
    assertActive() {
      if (disposed) throw Error("Studio session closed");
    },
  };
  // Native locale bundles can load asynchronously. Apply changes in order and
  // converge on the latest host choice before reporting the document ready.
  const applyLanguage = () => {
    languageQueue = languageQueue
      .catch(() => {})
      .then(async () => {
        guard.assertActive();
        let next = language;
        while (next) {
          await handlers.setLanguage?.(next);
          guard.assertActive();
          if (next === language) break;
          next = language;
        }
      });
    return languageQueue;
  };
  const send = (message: Record<string, unknown>) => {
    if (!disposed && config)
      host.parent.postMessage(
        {
          protocol: embeddedProtocol,
          version: 1,
          app,
          token: config.token,
          ...message,
        },
        config.origin,
      );
  };
  async function receive(event: MessageEvent) {
    const m = event.data;
    if (
      !config ||
      disposed ||
      event.source !== host.parent ||
      event.origin !== config.origin ||
      m?.protocol !== embeddedProtocol ||
      m.version !== 1 ||
      m.token !== config.token ||
      m.app !== app ||
      typeof m.id !== "string"
    )
      return;
    if (m.type === "dispose") {
      close();
      return;
    }
    try {
      if (m.type === "language") {
        if (m.language === "nl" || m.language === "en") {
          language = m.language;
          if (state === "loaded") await applyLanguage();
        }
      } else if (m.type === "init") {
        if (state !== "waiting") {
          if (state === "loaded") send({ type: "loaded", id: m.id, summary });
          return;
        }
        const f = m.file;
        if (
          !f ||
          typeof f.name !== "string" ||
          typeof f.contents !== "string" ||
          f.contents.length > 32000000 ||
          typeof f.warning !== "string"
        )
          throw Error("Invalid native project payload");
        if (!language && (m.language === "nl" || m.language === "en"))
          language = m.language;
        state = "loading";
        summary = await handlers.load(f, guard);
        guard.assertActive();
        await applyLanguage();
        guard.assertActive();
        state = "loaded";
        if (["light", "dark"].includes(m.theme)) handlers.setTheme?.(m.theme);
        send({ type: "loaded", id: m.id, summary });
      } else if (m.type === "theme") {
        if (["light", "dark"].includes(m.theme)) handlers.setTheme?.(m.theme);
      } else if (m.type === "select") {
        if (state !== "loaded" || !handlers.select)
          throw Error("Native selection is unavailable");
        const s = m.selection;
        if (
          !s ||
          !Array.isArray(s.ids) ||
          !s.ids.length ||
          s.ids.length > 128 ||
          s.ids.some(
            (id: unknown) =>
              typeof id !== "string" || !id.length || id.length > 1024,
          ) ||
          (s.column !== undefined &&
            !["quantity", "description"].includes(s.column))
        )
          throw Error("Invalid native selection");
        const summary = await handlers.select({
          ids: [...new Set<string>(s.ids)],
          ...(s.column ? { column: s.column } : {}),
        });
        guard.assertActive();
        send({ type: "selected", id: m.id, summary });
      } else if (m.type === "export") {
        if (state !== "loaded")
          throw Error("Native Studio document is not loaded");
        const contents = await handlers.exportFile();
        guard.assertActive();
        if (typeof contents !== "string" || contents.length > 32000000)
          throw Error("Invalid native export");
        send({ type: "exported", id: m.id, contents });
      }
    } catch (e) {
      if (m.type === "init") state = "failed";
      send({ type: "error", id: m.id, message: String(e) });
    }
  }
  function close() {
    disposed = true;
    host.removeEventListener("message", receive);
  }
  if (config) host.addEventListener("message", receive);
  return { close };
}
