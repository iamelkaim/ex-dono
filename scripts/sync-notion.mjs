// Synchronise la base Notion vers des fichiers statiques :
//   - src/data/books.json        (données des livres)
//   - public/media/<hash>-<w>.webp (photos redimensionnées, servies par le site)
// Les photos déjà traitées ne sont pas retéléchargées (cache par identifiant de fichier).
//
// Variables d'environnement :
//   NOTION_TOKEN        jeton d'une intégration interne Notion
//   NOTION_DATABASE_ID  identifiant de la base (32 caractères dans l'URL)
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";
import config from "../notion.config.mjs";

const TOKEN = process.env.NOTION_TOKEN;
const DB = process.env.NOTION_DATABASE_ID;
if (!TOKEN || !DB) {
  console.error("NOTION_TOKEN et NOTION_DATABASE_ID sont requis.");
  process.exit(1);
}

const ROOT = path.resolve(import.meta.dirname, "..");
const MEDIA_DIR = path.join(ROOT, "public/media");
const DATA_FILE = path.join(ROOT, "src/data/books.json");
const MANIFEST = path.join(ROOT, "public/media/manifest.json");
const P = config.properties;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function notion(endpoint, { method = "GET", body } = {}) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`https://api.notion.com/v1/${endpoint}`, {
      method,
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Notion-Version": "2022-06-28",
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 429 || res.status >= 500) {
      if (attempt >= 5) throw new Error(`Notion ${res.status} sur ${endpoint}`);
      await sleep(Number(res.headers.get("retry-after") || 1) * 1000 * (attempt + 1));
      continue;
    }
    if (!res.ok) throw new Error(`Notion ${res.status}: ${await res.text()}`);
    return res.json();
  }
}

async function queryAll() {
  const pages = [];
  let cursor;
  do {
    const r = await notion(`databases/${DB}/query`, {
      method: "POST",
      body: { page_size: 100, start_cursor: cursor },
    });
    pages.push(...r.results);
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor);
  return pages;
}

async function bodyImages(pageId) {
  const files = [];
  let cursor;
  do {
    const q = cursor ? `?start_cursor=${cursor}&page_size=100` : "?page_size=100";
    const r = await notion(`blocks/${pageId}/children${q}`);
    for (const b of r.results) if (b.type === "image") files.push(b.image);
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor);
  return files;
}

const richText = (arr = []) => arr.map((t) => t.plain_text).join("").trim();

function propValue(page, name) {
  const p = name && page.properties[name];
  if (!p) return undefined;
  switch (p.type) {
    case "title": return richText(p.title);
    case "rich_text": return richText(p.rich_text);
    case "number": return p.number ?? undefined;
    case "select": return p.select?.name;
    case "status": return p.status?.name;
    case "multi_select": return p.multi_select.map((s) => s.name);
    case "date": return p.date?.start;
    case "url": return p.url;
    case "checkbox": return p.checkbox;
    case "files": return p.files;
    case "relation": return p.relation.map((r) => r.id);
    case "formula": return p.formula[p.formula.type];
    case "rollup": return p.rollup.array?.map((x) => propValueRaw(x)).flat().filter(Boolean);
    default: return undefined;
  }
}
const propValueRaw = (x) => propValue({ properties: { x } }, "x");

const asText = (v) => (Array.isArray(v) ? v.join(", ") : v ?? "") || undefined;

// Résout les relations (ex. « Auteur » lié à une autre base) en titres de pages.
const relationCache = new Map();
async function resolveRelation(ids) {
  const names = [];
  for (const id of ids) {
    if (!relationCache.has(id)) {
      const pg = await notion(`pages/${id}`);
      const t = Object.values(pg.properties).find((x) => x.type === "title");
      relationCache.set(id, t ? richText(t.title) : "");
    }
    names.push(relationCache.get(id));
  }
  return names.filter(Boolean);
}
async function textProp(page, name) {
  const p = name && page.properties[name];
  if (p?.type === "relation") return asText(await resolveRelation(p.relation.map((r) => r.id)));
  return asText(propValue(page, name));
}

const fileUrl = (f) => (f.type === "external" ? f.external.url : f.file?.url);
// Clé stable : l'URL Notion signée change à chaque appel, mais pas son chemin.
const fileKey = (url) =>
  crypto.createHash("sha1").update(url.split("?")[0]).digest("hex").slice(0, 16);

function slugify(s) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 80);
}

async function loadManifest() {
  try { return JSON.parse(await fs.readFile(MANIFEST, "utf8")); } catch { return {}; }
}

async function processImage(url, manifest, used) {
  const key = fileKey(url);
  used.add(key);
  if (manifest[key]) return manifest[key];
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Téléchargement impossible (${res.status}) : ${url.split("?")[0]}`);
  const input = Buffer.from(await res.arrayBuffer());
  const base = sharp(input, { failOn: "none" }).rotate(); // respecte l'orientation EXIF
  const meta = await base.metadata();
  const ow = meta.autoOrient?.width ?? meta.width;
  const oh = meta.autoOrient?.height ?? meta.height;
  const widths = [...new Set(config.widths.map((w) => Math.min(w, ow)))];
  for (const w of widths) {
    await base.clone().resize({ width: w }).webp({ quality: 78 })
      .toFile(path.join(MEDIA_DIR, `${key}-${w}.webp`));
  }
  const tiny = await base.clone().resize({ width: 20 }).webp({ quality: 40 }).toBuffer();
  const entry = {
    key, width: ow, height: oh, widths,
    placeholder: `data:image/webp;base64,${tiny.toString("base64")}`,
  };
  manifest[key] = entry;
  return entry;
}

async function main() {
  await fs.mkdir(MEDIA_DIR, { recursive: true });
  const manifest = await loadManifest();
  const used = new Set();
  const pages = await queryAll();
  console.log(`${pages.length} pages trouvées dans Notion.`);

  const books = [];
  const slugs = new Set();
  for (const page of pages) {
    if (page.archived || page.in_trash) continue;
    const title = (await textProp(page, P.title)) ||
      richText(Object.values(page.properties).find((p) => p.type === "title")?.title) || "Sans titre";

    let slug = slugify(title) || page.id.slice(0, 8);
    if (slugs.has(slug)) slug = `${slug}-${page.id.slice(0, 6)}`;
    slugs.add(slug);

    const files = [];
    if (config.usePageCover && page.cover) files.push(page.cover);
    files.push(...(propValue(page, P.photos) || []));
    if (config.includeBodyImages) files.push(...(await bodyImages(page.id)));

    const photos = [];
    for (const f of files) {
      const url = fileUrl(f);
      if (!url) continue;
      try { photos.push(await processImage(url, manifest, used)); }
      catch (e) { console.warn(`  ⚠ ${title} : ${e.message}`); }
    }
    // dédoublonnage (couverture = première photo, par ex.)
    const uniq = [...new Map(photos.map((p) => [p.key, p])).values()];

    const tags = propValue(page, P.tags);
    books.push({
      id: page.id,
      slug,
      title,
      author: await textProp(page, P.author),
      publisher: await textProp(page, P.publisher),
      year: await textProp(page, P.year),
      dedicatee: await textProp(page, P.dedicatee),
      date: await textProp(page, P.date),
      place: await textProp(page, P.place),
      inscription: await textProp(page, P.inscription),
      notes: await textProp(page, P.notes),
      tags: Array.isArray(tags) ? tags : tags ? [tags] : [],
      photos: uniq.map(({ key, width, height, widths, placeholder }) =>
        ({ key, width, height, widths, placeholder })),
      updated: page.last_edited_time,
    });
    console.log(`  ✓ ${title} (${uniq.length} photo${uniq.length > 1 ? "s" : ""})`);
  }

  // Nettoyage des images qui ne sont plus utilisées
  for (const key of Object.keys(manifest)) {
    if (used.has(key)) continue;
    for (const w of manifest[key].widths)
      await fs.rm(path.join(MEDIA_DIR, `${key}-${w}.webp`), { force: true });
    delete manifest[key];
  }

  books.sort((a, b) => (a.author || "").localeCompare(b.author || "", "fr") ||
    a.title.localeCompare(b.title, "fr"));
  await fs.writeFile(MANIFEST, JSON.stringify(manifest));
  await fs.writeFile(DATA_FILE, JSON.stringify(books, null, 2));
  console.log(`Terminé : ${books.length} livres, ${Object.keys(manifest).length} photos.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
