# Ex Dono — collection de livres dédicacés

Site statique qui affiche la collection gérée dans Notion, **sans charger les
photos depuis Notion au moment de la visite**.

## Pourquoi c'était lent, et ce qui change

| Avant (photos lues dans Notion à chaque visite) | Maintenant |
|---|---|
| Chaque visite interroge l'API Notion | Les données sont lues **une fois**, au moment de la publication |
| Photos originales (souvent 3–8 Mo, prises au téléphone) | Photos converties en **WebP** en 400, 800 et 1600 px (≈ 30–150 Ko) |
| Liens Notion signés qui expirent au bout d'une heure, donc jamais mis en cache | Fichiers fixes servis par un CDN, **mis en cache par le navigateur** |
| La page attend les photos | Aperçu flou de 20 px intégré à la page, chargement différé (`lazy`) des photos hors écran, taille réservée (pas de saut de mise en page) |

## Mise en route

1. **Créer une intégration Notion** : https://www.notion.so/profile/integrations
   → « Nouvelle intégration » (interne), copier le jeton (`ntn_…`).
2. Dans Notion, ouvrir la base Ex Dono → menu `•••` → **Connexions** → ajouter l'intégration.
3. Récupérer l'identifiant de la base : les 32 caractères de son URL (avant `?v=`).
4. Ouvrir `notion.config.mjs` et mettre les **noms exacts de vos colonnes** Notion.
5. En local :
   ```bash
   npm install
   cp .env.example .env   # puis remplir NOTION_TOKEN et NOTION_DATABASE_ID
   npm run sync           # télécharge et convertit les photos
   npm run dev            # http://localhost:4321
   ```
   Pour essayer sans Notion : `npm run demo && npm run dev`.

## Publication (GitHub Pages, gratuit)

1. Dans le dépôt GitHub : **Settings → Secrets and variables → Actions** → ajouter
   `NOTION_TOKEN` et `NOTION_DATABASE_ID`.
2. **Settings → Pages** → Source : **GitHub Actions**.
3. Le workflow `.github/workflows/deploy.yml` se lance à chaque push sur `main`,
   chaque nuit, et à la demande (onglet **Actions** → « Run workflow »).
   Seules les nouvelles photos sont retraitées.

Le site fonctionne aussi tel quel sur Netlify, Vercel ou Cloudflare Pages
(commande `npm run sync && npm run build`, dossier `dist`).

## Structure

- `scripts/sync-notion.mjs` — lit la base Notion, convertit les photos dans `public/media/`, écrit `src/data/books.json`
- `notion.config.mjs` — correspondance colonnes Notion → champs du site
- `src/pages/index.astro` — grille de la collection, recherche et filtre par auteur
- `src/pages/livres/[slug].astro` — fiche d'un livre, galerie et agrandissement
