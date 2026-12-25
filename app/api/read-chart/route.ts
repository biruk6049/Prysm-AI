import { verifiedMember, signInRequired } from "../../../lib/account";
import { readyList } from "../../../lib/directory";
import sharp from "sharp";
import { spawn } from "node:child_process";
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
    const image = sharp(buf, { limitInputPixels: 16000000 });
    const meta = await image.metadata();
    if (!["png", "jpeg", "webp"].includes(meta.format) || meta.width < 240)
      return reject(
        "Choose a clearer chart with a visible symbol and price labels.",
      );
    const meterResult = meter("images", true, member.id);
    if (meterResult.blocked)
      return reject("Daily screenshot limit reached. Try again tomorrow UTC.");
    const stats = await image.clone().resize(60).grayscale().stats();
    const input = await image
      .removeAlpha()
      .resize({
        width: Math.min(meta.width * 2, 2250),
        height: 2600,
        fit: "inside",
      })
      .grayscale()
      .negate(stats.channels[0].mean < 126)
      .normalize()
      .png()
      .toBuffer();
    const text = await new Promise<string>((resolve, reject) => {
      const child = spawn("tesseract", ["stdin", "stdout", "--psm", "11"], {
        timeout: 24000,
        env: {
          NODE_ENV: process.env.NODE_ENV,
          PATH: process.env.PATH,
          OMP_THREAD_LIMIT: "1",
        },
      });
      let out = "";
      child.stdout.on("data", (b) => (out += b));
      child.stderr.resume();
      child.on("error", reject);
      child.stdin.on("error", reject);
      child.on("close", (code) => (code ? reject() : resolve(out)));
      child.stdin.end(input);
    });
    const symbols = assets.filter((s) =>
      new RegExp("\\b(" + s + "|" + names[s] + ")\\b", "i").test(text),
    );
    const list = await readyList();
    const tokens = text.match(/\b[A-Z0-9]{2,12}(?:[.-][A-Z]{1,3})?\b/g) || [];
    for (const t of tokens) {
      if (
        /^(?:USD|UTC|EST|HIGH|LOW|VOL|TIME|FROM|OPEN|LAST|PRICE|DATA|THE|AI|TO|IS|ON|BY|AS|US|IT|AM|PM|ET|DAY|IN|OF|FOR|AND|AT|CLOSE|LOCK|NEW|OR|NASDAQ|NYSE)$/.test(
          t,
        )
      )
        continue;
      const id = t.replace(/USD[T]?$/, "").replace(/-$/, "");
      for (const k of [id + "-USD", id])
        if (list.has(k) && !symbols.includes(k)) symbols.push(k);
    }
    const figures = Array.from(
      new Set(
        text.match(/\$\s*\d[\d,]*(?:\.\d+)?|\b\d[\d,]*\.\d{2,12}\b(?!%)/g) ||
          [],
      ),
    ).slice(0, 14);
    if (!symbols.length || !figures.length)
      return reject(
        "I could not read both a supported asset and a price. Crop the chart to include the symbol and labels.",
      );
    return Response.json(
      { symbols, figures },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return reject(
      "Image recognition unavailable. Try a smaller, clearer screenshot.",
    );
  }
}
