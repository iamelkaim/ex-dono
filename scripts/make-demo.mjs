// Génère des données et photos fictives pour tester le site sans Notion.
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import config from "../notion.config.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const MEDIA = path.join(ROOT, "public/media");
await fs.mkdir(MEDIA, { recursive: true });

const samples = [
  ["Le Voyage d'hiver", "Amélie Nothomb", "Albin Michel", "2009", "Paris", "Pour Daniel, ce voyage glacé et brûlant."],
  ["Les Particules élémentaires", "Michel Houellebecq", "Flammarion", "1998", "Paris", "À Daniel, cordialement."],
  ["L'Anomalie", "Hervé Le Tellier", "Gallimard", "2020", "Orange", "Pour Daniel, ce double de lui-même."],
  ["Chanson douce", "Leïla Slimani", "Gallimard", "2016", "Avignon", "À Daniel, avec mon amitié."],
  ["La Carte et le Territoire", "Michel Houellebecq", "Flammarion", "2010", "Paris", "Pour Daniel."],
  ["Vernon Subutex", "Virginie Despentes", "Grasset", "2015", "Lyon", "Pour Daniel, rock'n'roll !"],
];
const hues = [20, 200, 340, 110, 45, 260];
const books = [];
for (const [i, [title, author, publisher, year, place, inscription]] of samples.entries()) {
  const photos = [];
  for (let j = 0; j < 3; j++) {
    const key = `demo${i}${j}`;
    const [W, H] = j === 0 ? [1200, 1800] : [1800, 1200];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
      <rect width="100%" height="100%" fill="hsl(${hues[i]},35%,${40 + j * 12}%)"/>
      <text x="50%" y="50%" font-size="${W / 14}" fill="#fff" text-anchor="middle" font-family="serif">${j === 0 ? title.replace("'", "’") : "Dédicace " + j}</text></svg>`;
    const base = sharp(Buffer.from(svg));
    const widths = config.widths.filter((w) => w <= W);
    for (const w of widths) await base.clone().resize({ width: w }).webp({ quality: 78 }).toFile(path.join(MEDIA, `${key}-${w}.webp`));
    const tiny = await base.clone().resize({ width: 20 }).webp({ quality: 40 }).toBuffer();
    photos.push({ key, width: W, height: H, widths, placeholder: `data:image/webp;base64,${tiny.toString("base64")}` });
  }
  books.push({ id: `demo-${i}`, slug: title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-"),
    title, author, publisher, year, dedicatee: "Daniel", date: `${year}-03-1${i}`, place, inscription, tags: ["Roman"], photos });
}
await fs.writeFile(path.join(ROOT, "src/data/books.json"), JSON.stringify(books, null, 2));
console.log("Données de démonstration générées.");
