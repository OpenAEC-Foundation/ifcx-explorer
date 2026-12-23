import manifest from "./hello-wall.json";

// Prefer the verified local copies in development. The website retrieves
// only these fixed upstream files, and only when Hello Wall is opened.
const local = import.meta.env.DEV
  ? import.meta.glob<string>("/generated/hello-wall/*.ifcx", {
      query: "?raw",
      import: "default",
    })
  : {};
const upstream = `https://raw.githubusercontent.com/buildingSMART/IFC5-development/${manifest.revision}/examples/Hello%20Wall/`;

export const helloWall = manifest.files.map(({ name, integrity }) => ({
  name,
  async text() {
    const read = local["/generated/hello-wall/" + name];
    if (read) return read();
    try {
      const response = await fetch(upstream + name, {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
        integrity,
        signal: AbortSignal.timeout(12000),
      });
      if (response.ok) return await response.text();
    } catch {
      // Network failures and rejected integrity checks leave the current project open.
    }
    throw Error("helloUnavailable");
  },
}));
