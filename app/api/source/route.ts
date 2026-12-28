import { readFile } from "node:fs/promises";
// Only enabled for the private preview. Do not expose a source archive in public deployments.
export async function GET() {
  if (!process.env.PRYSM_SOURCE_ARCHIVE)
    return new Response(null, { status: 404 });
  const archive = await readFile(process.env.PRYSM_SOURCE_ARCHIVE);
  return new Response(new Uint8Array(archive), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="Prysm.zip"',
      "Cache-Control": "private, no-store",
    },
  });
}
