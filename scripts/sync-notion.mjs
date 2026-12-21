// Synchronise la base Notion vers des fichiers statiques :
//   - src/data/books.json            données des livres
//   - public/media/<clé>-<largeur>.webp  photos converties (HEIC compris)
// Une photo déjà convertie n'est jamais retéléchargée.
//
//   npm run sync               synchronisation
//   npm run sync -- --schema   affiche les colonnes de la base Notion
//
// Variables d'environnement (ou fichier .env) :
//   NOTION_TOKEN        jeton d'une intégration interne Notion
//   NOTION_DATABASE_ID  identifiant de la base (32 caractères dans son URL)
import fs from "node:fs/promises";
import path from "node:path";
import config from "../notion.config.mjs";
import { fileKey, loadManifest, saveManifest, processBuffer, removeUnused, pool } from "./lib/images.mjs";

const TOKEN = process.env.NOTION_TOKEN;
const DB = process.env.NOTION_DATABASE_ID?.replace(/-/g, "").match(/[0-9a-f]{32}/i)?.[0];
if (!TOKEN || !DB) {
  console.error("NOTION_TOKEN et NOTION_DATABASE_ID sont requis (voir .env.example).");
  process.exit(1);
}
const DATA_FILE = path.resolve(import.meta.dirname, "../src/data/books.json");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function notion(endpoint, { method = "GET", body } = {}) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`https://api.notion.com/v1/${endpoint}`, {
      method,
      headers: { Authorization: `Bearer ${TOKEN}`, "Notion-Version": "2022-06-28", "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if ((res.status === 429 || res.status >= 500) && attempt < 5) {
      await sleep(Number(res.headers.get("retry-after") || 1) * 1000 * (attempt + 1));
      continue;
    }
    if (!res.ok) throw new Error(`Notion ${res.status} (${endpoint}) : ${await res.text()}`);
    return res.json();
  }
}

async function paginate(fn) {
  const all = [];
  let cursor;
  do { const r = await fn(cursor); all.push(...r.results); cursor = r.has_more ? r.next_cursor : undefined; } while (cursor);
  return all;
}

const richText = (arr = []) => arr.map((t) => t.plain_text).join("").trim();

function raw(p) {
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
    case "email": return p.email;
    case "phone_number": return p.phone_number;
    case "checkbox": return p.checkbox;
    case "files": return p.files;
    case "unique_id": return p.unique_id.number == null ? undefined : `${p.unique_id.prefix ? p.unique_id.prefix + "-" : ""}${p.unique_id.number}`;
    case "formula": return p.formula[p.formula.type];
    case "rollup": return p.rollup.array?.flatMap((x) => raw(x) ?? []);
    case "place": return p.place?.name ?? p.place?.address;
    default: return undefined;
  }
}

const relationTitles = new Map();
async function relationNames(ids) {
  return Promise.all(ids.map(async (id) => {
    if (!relationTitles.has(id)) {
      const pg = await notion(`pages/${id}`);
      const t = Object.values(pg.properties).find((x) => x.type === "title");
      relationTitles.set(id, t ? richText(t.title) : "");
    }
    return relationTitles.get(id);
  }));
}

function findProp(page, field) {
  const names = [config.properties[field]].flat().filter(Boolean);
  for (const n of names) if (page.properties[n]) return page.properties[n];
  // tolère casse et accents différents
  const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  for (const n of names) {
    const k = Object.keys(page.properties).find((k) => norm(k) === norm(n));
    if (k) return page.properties[k];
  }
}

async function text(page, field) {
  const p = findProp(page, field);
  if (p?.type === "relation") return (await relationNames(p.relation.map((r) => r.id))).filter(Boolean).join(", ") || undefined;
  const v = raw(p);
  if (Array.isArray(v)) return v.join(", ") || undefined;
  return v === "" || v == null ? undefined : String(v);
}

const fileUrl = (f) => (f.type === "external" ? f.external.url : f.file?.url);

async function showSchema() {
  const db = await notion(`databases/${DB}`);
  console.log(`Base « ${richText(db.title)} » — colonnes :`);
  for (const [name, p] of Object.entries(db.properties)) console.log(`  - ${name}  (${p.type})`);
  const used = new Set(Object.values(config.properties).flat());
  console.log("\nColonnes de notion.config.mjs trouvées :");
  for (const [field, names] of Object.entries(config.properties)) {
    const hit = [names].flat().find((n) => db.properties[n]);
    console.log(`  ${hit ? "✓" : "✗"} ${field.padEnd(24)} ${hit ?? "(aucune de : " + [names].flat().join(", ") + ")"}`);
  }
}

async function main() {
  if (process.argv.includes("--schema")) return showSchema();

  const manifest = await loadManifest();
  const used = new Set();
  const pages = (await paginate((c) => notion(`databases/${DB}/query`, { method: "POST", body: { page_size: 100, start_cursor: c } })))
    .filter((p) => !p.archived && !p.in_trash);
  console.log(`${pages.length} fiches dans Notion.`);

  // 1. Lecture des fiches
  const books = await pool(pages, 3, async (page) => {
    const title = (await text(page, "title")) ||
      richText(Object.values(page.properties).find((p) => p.type === "title")?.title) || "Sans titre";
    let cover = raw(findProp(page, "coverPhotos")) || [];
    if (!cover.length && config.usePageCover && page.cover) cover = [page.cover];
    let dedic = raw(findProp(page, "dedicationPhotos")) || [];
    if (config.includeBodyImages) {
      const blocks = await paginate((c) => notion(`blocks/${page.id}/children?page_size=100${c ? `&start_cursor=${c}` : ""}`));
      dedic = [...dedic, ...blocks.filter((b) => b.type === "image").map((b) => b.image)];
    }
    const date = await text(page, "date");
    const featured = raw(findProp(page, "featured"));
    const place = findProp(page, "location");
    const cats = raw(findProp(page, "categories"));
    const cap = (c) => c.charAt(0).toLocaleUpperCase("fr") + c.slice(1);
    return {
      id: page.id, title,
      author: await text(page, "author"),
      date: date?.slice(0, 10),
      year: date ? Number(date.slice(0, 4)) : undefined,
      location: await text(page, "location"),
      address: place?.type === "place" ? place.place?.address : undefined,
      categories: (Array.isArray(cats) ? cats : cats ? [cats] : []).map(cap),
      publisher: await text(page, "publisher"),
      dedicationTranscription: await text(page, "dedicationTranscription"),
      anecdote: await text(page, "anecdote"),
      featured: featured === true || featured === "Oui",
      _cover: cover.map(fileUrl).filter(Boolean),
      _dedic: dedic.map(fileUrl).filter(Boolean),
    };
  });

  // 2. Photos : seules les nouvelles sont téléchargées et converties
  const urls = [...new Map(books.flatMap((b) => [...b._cover, ...b._dedic]).map((u) => [fileKey(u), u])).entries()];
  const cfg = config.widths.join(",");
  const todo = urls.filter(([k]) => manifest[k]?.cfg !== cfg); // nouvelles photos, ou tailles modifiées
  console.log(`${urls.length} photos, dont ${todo.length} nouvelles à convertir.`);
  let done = 0;
  await pool(todo, config.concurrency, async ([key, url]) => {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      manifest[key] = await processBuffer(key, Buffer.from(await res.arrayBuffer()), config.widths);
      console.log(`  [${++done}/${todo.length}] ${url.split("?")[0].split("/").pop()}`);
    } catch (e) { console.warn(`  ⚠ ${url.split("?")[0]} : ${e.message}`); }
  });

  // Lignes vides de la base (ni titre, ni auteur, ni photo) : ignorées
  const empty = books.filter((b) => b.title === "Sans titre" && !b.author && !b._cover.length && !b._dedic.length);
  if (empty.length) console.log(`${empty.length} fiche(s) vide(s) ignorée(s).`);
  books.splice(0, books.length, ...books.filter((b) => !empty.includes(b)));
  for (const b of books) {
    const photos = (list) => list.map(fileKey).filter((k) => manifest[k] && used.add(k))
      .map((k) => { const { cfg, ...p } = manifest[k]; return p; });
    b.coverPhotos = photos(b._cover);
    b.dedicationPhotos = photos(b._dedic);
    delete b._cover; delete b._dedic;
  }
  await removeUnused(manifest, used);
  await saveManifest(manifest);
  await writeBooks(books);
  console.log(`Terminé : ${books.length} livres, ${used.size} photos.`);
}

async function writeBooks(books) {
  const slugify = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 70);
  const seen = new Set();
  books.sort((a, b) => (b.date || "").localeCompare(a.date || "") || a.title.localeCompare(b.title, "fr"));
  for (const b of books) {
    let s = slugify(`${b.title}`) || b.id.slice(0, 8);
    if (seen.has(s)) s = `${s}-${b.id.replace(/-/g, "").slice(-6)}`;
    seen.add(s); b.slug = s;
  }
  await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(books, null, 1));
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
