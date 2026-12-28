import { verifiedMember, signInRequired } from "../../../lib/account";
import { readyList } from "../../../lib/directory";
import { meter } from "../../../lib/limits";
import { assets, names } from "../../../lib/market";

export async function POST(r: Request) {
  const member = await verifiedMember();
  if (!member) return signInRequired();

  const reject = (error: string) => Response.json({ error }, { status: 400 });
  if (
    !/^image\/(png|jpeg|webp)$/.test(r.headers.get("content-type") || "") ||
    Number(r.headers.get("content-length")) > 8388608 ||
    r.headers.get("sec-fetch-site") === "cross-site"
  )
    return reject("Use a PNG, JPEG or WebP under 8 MB.");

  try {
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 8388608) return reject("Use an image under 8 MB.");

    // Vercel serverless cannot run Tesseract OCR binary.
    // Chart reading requires a cloud OCR API (Google Vision, AWS Textract, etc.).
    return reject(
      "Chart OCR is not available on this deployment. Tesseract is not installed on serverless functions. Use text questions instead.",
    );
  } catch {
    return reject("Image recognition unavailable.");
  }
}
