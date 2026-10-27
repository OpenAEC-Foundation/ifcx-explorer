/** Development servers may return the HTML fallback with status 200. */
export async function readPackageResponse(
  response: Response,
): Promise<ArrayBuffer> {
  if (!response.ok)
    throw new Error("Voorbeeldpakket ontbreekt; bereid de viewer-assets voor.");
  if (response.headers.get("content-type")?.includes("text/html"))
    throw new Error(
      "Het voorbeeldpakket is nog niet beschikbaar op de server.",
    );
  const bytes = await response.arrayBuffer();
  const signature = new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength));
  if (
    signature.length !== 4 ||
    signature[0] !== 80 ||
    signature[1] !== 75 ||
    signature[2] !== 3 ||
    signature[3] !== 4
  )
    throw new Error("De server gaf geen geldig ZIP-pakket terug.");
  return bytes;
}
