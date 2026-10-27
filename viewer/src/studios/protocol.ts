export const protocol = "openaec-ifcx-handoff";
export function matchesHandoff(
  event: { origin: string; source: unknown; data: any },
  expected: { origin: string; source: unknown; token: string; app: string },
): boolean {
  const d = event.data;
  return (
    event.origin === expected.origin &&
    event.source === expected.source &&
    !!d &&
    typeof d === "object" &&
    d.protocol === protocol &&
    d.version === 1 &&
    d.token === expected.token &&
    d.app === expected.app
  );
}
export function handshakeConfig(
  hash: string,
): { origin: string; token: string } | null {
  const p = new URLSearchParams(hash.replace(/^#/, "")),
    token = p.get("ifcx-handoff"),
    origin = p.get("origin");
  if (
    origin !== "http://127.0.0.1:5173" ||
    !token ||
    !/^\w{8}-\w{4}-\w{4}-\w{4}-\w{12}$/.test(token)
  )
    return null;
  return { origin, token };
}
