// Crée un fichier de données vide si aucune synchronisation n'a encore eu lieu.
import fs from "node:fs";
const f = new URL("../src/data/books.json", import.meta.url);
if (!fs.existsSync(f)) {
  fs.mkdirSync(new URL(".", f), { recursive: true });
  fs.writeFileSync(f, "[]");
  console.log("Aucune donnée : lancez `npm run sync` (Notion) ou `npm run demo`.");
}
