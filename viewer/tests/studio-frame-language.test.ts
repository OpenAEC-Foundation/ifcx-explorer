import { test } from "node:test";
import assert from "node:assert/strict";
import { createStudioFrame } from "../src/studios/frame.ts";
import { setLanguagePreference } from "../src/i18n/language.ts";

test("Planner and Pile frames receive initial and pending language changes without replacement", async () => {
  const previous = Object.fromEntries(
    ["window", "document", "location"].map((k) => [
      k,
      Object.getOwnPropertyDescriptor(globalThis, k),
    ]),
  );
  try {
    for (const app of ["planner", "pile"] as const) {
      const sent: any[] = [],
        native = { postMessage: (message: any) => sent.push(message) };
      const frame = Object.assign(new EventTarget(), {
        contentWindow: native,
        dataset: {},
        remove() {},
      });
      const win = new EventTarget();
      Object.defineProperties(globalThis, {
        window: { value: win, configurable: true },
        document: {
          value: {
            baseURI: "https://example.test/",
            createElement: () => frame,
          },
          configurable: true,
        },
        location: {
          value: { origin: "https://example.test" },
          configurable: true,
        },
      });
      setLanguagePreference("en", []);
      let appended = 0;
      const session = createStudioFrame(
        {
          append() {
            appended++;
          },
        } as any,
        app,
        { name: "school.ifc", contents: "native project", warning: "test" },
        "light",
      );
      try {
        frame.dispatchEvent(new Event("load"));
        assert.equal(sent[0].language, "en");
        session.updateLanguage!("nl");
        assert.equal(sent.at(-1).type, "language");
        assert.equal(sent.at(-1).language, "nl");
        frame.dispatchEvent(new Event("load"));
        assert.equal(sent.at(-1).type, "init");
        assert.equal(sent.at(-1).language, "nl");
        const event = Object.assign(new Event("message"), {
          source: native,
          origin: "https://example.test",
          data: { ...sent[0], type: "loaded", summary: "native project ready" },
        });
        win.dispatchEvent(event);
        assert.equal(await session.ready, "native project ready");
        session.updateLanguage!("en");
        assert.equal(sent.at(-1).language, "en");
        assert.equal(appended, 1);
      } finally {
        session.close();
      }
      const messages = sent.length;
      session.updateLanguage!("nl");
      assert.equal(sent.length, messages);
    }
  } finally {
    setLanguagePreference("nl", []);
    for (const [key, value] of Object.entries(previous)) {
      if (value) Object.defineProperty(globalThis, key, value);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
