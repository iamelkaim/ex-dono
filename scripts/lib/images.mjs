// Conversion des photos (y compris HEIC d'iPhone) en WebP de plusieurs tailles.
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";
import decodeHeic from "heic-decode";

export const MEDIA_DIR = path.resolve(import.meta.dirname, "../../public/media");
const MANIFEST = path.join(MEDIA_DIR, "manifest.json");

// Clé stable : l'URL Notion signée change à chaque appel, mais pas son chemin.
export const fileKey = (url) =>
  crypto.createHash("sha1").update(url.split("?")[0]).digest("hex").slice(0, 16);

export async function loadManifest() {
  await fs.mkdir(MEDIA_DIR, { recursive: true });
  try { return JSON.parse(await fs.readFile(MANIFEST, "utf8")); } catch { return {}; }
}
export const saveManifest = (m) => fs.writeFile(MANIFEST, JSON.stringify(m));

const isHeic = (buf) => /ftyp(heic|heix|hevc|hevx|mif1|msf1)/.test(buf.subarray(4, 12).toString("latin1"));

async function open(buf) {
  if (isHeic(buf)) {
    const { width, height, data } = await decodeHeic({ buffer: buf });
    return sharp(Buffer.from(data.buffer), { raw: { width, height, channels: 4 } });
  }
  return sharp(buf, { failOn: "none" }).rotate(); // respecte l'orientation EXIF
}

/** Convertit une image (Buffer) et renvoie sa fiche { key, width, height, widths, placeholder }. */
export async function processBuffer(key, buf, widths) {
  const img = await open(buf);
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true }); // décodage unique
  const raw = () => sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } });
  const sizes = [...new Set(widths.map((w) => Math.min(w, info.width)))];
  for (const w of sizes) {
    await raw().resize({ width: w }).webp({ quality: 78 }).toFile(path.join(MEDIA_DIR, `${key}-${w}.webp`));
  }
  const tiny = await raw().resize({ width: 16 }).webp({ quality: 35 }).toBuffer();
  return { key, width: info.width, height: info.height, widths: sizes, cfg: widths.join(","),
    placeholder: `data:image/webp;base64,${tiny.toString("base64")}` };
}

/** Retire du manifeste les photos qui ne sont plus utilisées, puis supprime tout fichier orphelin. */
export async function removeUnused(manifest, used) {
  for (const key of Object.keys(manifest)) if (!used.has(key)) delete manifest[key];
  const keep = new Set(Object.values(manifest).flatMap((m) => m.widths.map((w) => `${m.key}-${w}.webp`)));
  for (const f of await fs.readdir(MEDIA_DIR)) {
    if (f.endsWith(".webp") && !keep.has(f)) await fs.rm(path.join(MEDIA_DIR, f), { force: true });
  }
}

/** Exécute fn sur chaque élément avec au plus n tâches en parallèle. */
export async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}
