// Génère des données et photos fictives pour tester le site sans Notion : `npm run demo`
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import config from "../notion.config.mjs";
import { loadManifest, processBuffer } from "./lib/images.mjs";

await loadManifest();
const samples = [
  ["Premier livre", "Autrice A", "Poésie", "2024-05-12", "Paris"],
  ["Deuxième livre", "Artiste B", "Street Art", "2023-10-02", "Lyon"],
  ["Troisième livre", "Auteur C", "Art Contemporain", "2022-03-18", "Marseille"],
  ["Quatrième livre", "Artiste B", "Photographie", "2021-06-30", "Arles"],
];
const photo = async (key, label, hue, [w, h]) => processBuffer(key, await sharp(Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="hsl(${hue},30%,35%)"/>
   <text x="50%" y="50%" font-size="${w / 12}" fill="#fff" text-anchor="middle" font-family="serif">${label}</text></svg>`)).png().toBuffer(), config.widths);

const books = [];
for (const [i, [title, author, theme, date, location]] of samples.entries()) {
  books.push({
    id: `demo-${i}`, slug: `demo-${i}`, title, author, theme, date, year: Number(date.slice(0, 4)), location,
    publisher: "Éditeur", editionDetails: "Édition originale", inventoryNumber: `DEMO-${i + 1}`, featured: i < 2,
    dedicationTranscription: `Pour vous — ${author}`,
    coverPhotos: [await photo(`demo${i}c`, title, i * 70, [1200, 1600])],
    dedicationPhotos: [await photo(`demo${i}d`, "Dédicace", i * 70 + 30, [1600, 1200])],
  });
}
await fs.writeFile(path.resolve(import.meta.dirname, "../src/data/books.json"), JSON.stringify(books, null, 1));
console.log("Données de démonstration générées.");
