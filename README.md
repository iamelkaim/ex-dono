# Ex Dono — Auctoris Orangis

Catalogue de la collection de livres et d'œuvres dédicacés, alimenté par la base Notion,
**sans jamais charger les photos depuis Notion pendant une visite**.

## Pourquoi l'ancienne version était lente

Mesures faites sur la version ai.studio (70 fiches, 144 photos) :

- à chaque visite, le site interroge l'API Notion (`/api/notion/books`, 1,1 Mo, ~1,8 s) ;
- 142 photos sur 144 sont des **HEIC d'iPhone** (~2 Mo chacune, 304 Mo au total), que la plupart des
  navigateurs ne savent pas afficher : chaque photo est téléchargée depuis Notion puis convertie
  à la volée par `/api/image-proxy` (~2 s par photo) ;
- les liens Notion expirent au bout d'une heure, ce qui empêche le cache.

## Ce que fait cette version

La conversion se fait **une seule fois**, au moment de la publication :

1. `npm run sync` lit la base Notion, télécharge chaque **nouvelle** photo et la convertit
   (HEIC compris) en WebP de 400, 800 et 1600 px ;
2. le site est généré en pages HTML statiques, servies par un CDN.

Résultat sur la collection actuelle (70 livres, 144 photos) :
- vignette ≈ 21 Ko (400 px) à 53 Ko (640 px) au lieu de ~2 Mo ;
- premier écran sur mobile ≈ 0,5 Mo, toute la frise en défilant ≈ 5 Mo ;
- les grandes versions (1600 px) ne sont chargées que dans la visionneuse, pour le zoom ;
- aperçu flou intégré à la page pendant le chargement, photos hors écran chargées au dernier moment,
  polices hébergées avec le site (aucune requête vers Google).

## Fonctionnalités

Reprises du site d'origine :
- **Frise chronologique** : un parcours en courbes qui relie les livres et se dessine au fil du
  défilement, avec un médaillon par année ; ordre croissant ou décroissant.
- **Frise chaotique** : alternance des catégories dans un ordre tiré au sort, médaillons de
  transition (« Poésie ➔ Art »), bouton « Remélanger le chaos ».
- **Galerie** et **Index alphabétique des auteurs**.
- Recherche (auteur, titre, lieu, anecdote…), filtre par catégorie, compteur d'ouvrages.
- **Mode Jour / Nuit**, mémorisé d'une visite à l'autre.
- **Dédicace au hasard** (bouton flottant, défilement des noms et confettis).
- **Visionneuse** : photo de la dédicace / de l'ouvrage, photos côte à côte ou une par une,
  zoom de 100 à 250 % (boutons, double-clic, glisser pour se déplacer), livre précédent / suivant
  (flèches du clavier ou balayage sur mobile), Échap pour fermer, **copier le lien**.

En plus : chaque livre a sa propre page (`/livres/<titre>/`), qui sert de lien à partager, et les
choix d'affichage sont gardés dans l'adresse (`?vue=chaos&categorie=BD`).

## Colonnes Notion utilisées

Base « Dédicaces — Ex Dono » : **Livre**, **Auteur**, **Date**, **Lieu**, **Catégories**, **Anecdote**,
**Photo de l’ouvrage**, **Photo de la dédicace**.

Colonnes facultatives, affichées si vous les créez : **Transcription** (texte de l'envoi),
**Éditeur**, **À la une** (case à cocher : remplace « Dernières dédicaces » par votre sélection).

## Mise en route

1. **Créer une intégration Notion** : https://www.notion.so/profile/integrations →
   « Nouvelle intégration » (type interne), copier le jeton secret (`ntn_…`).
2. Dans Notion, ouvrir la **base de données** des livres → `•••` → **Connexions** → ajouter l'intégration.
3. Copier l'identifiant de la base : les 32 caractères de son URL, avant `?v=`.
4. En local :
   ```bash
   npm install
   cp .env.example .env          # remplir NOTION_TOKEN et NOTION_DATABASE_ID
   npm run sync -- --schema      # liste vos colonnes et vérifie notion.config.mjs
   npm run sync                  # télécharge et convertit les photos (≈ 1 s par photo la 1re fois)
   npm run dev                   # http://localhost:4321
   ```
   Si `--schema` signale une colonne ✗, mettre son nom exact dans `notion.config.mjs`.
   Pour essayer sans Notion : `npm run demo && npm run dev`.

## Publication (GitHub Pages, gratuit)

1. Dépôt GitHub → **Settings → Secrets and variables → Actions** : ajouter le secret `NOTION_TOKEN`
   (l'identifiant de la base est déjà inscrit dans le workflow).
2. **Settings → Pages** → Source : **GitHub Actions**.
3. Le workflow `.github/workflows/deploy.yml` publie à chaque push sur `main`, chaque nuit,
   et à la demande (onglet **Actions** → « Synchroniser Notion et publier » → **Run workflow**).
   Les photos déjà converties sont gardées en cache : seules les nouvelles sont traitées.

Netlify, Vercel ou Cloudflare Pages conviennent aussi : commande `npm run sync && npm run build`,
dossier `dist`.

## Fichiers

- `notion.config.mjs` — noms des colonnes Notion utilisées
- `scripts/sync-notion.mjs` — synchronisation Notion → `src/data/books.json` + `public/media/`
- `scripts/lib/images.mjs` — conversion des photos (HEIC, JPEG, PNG → WebP)
- `src/pages/index.astro` — accueil : en-tête, commandes, visionneuse
- `src/scripts/app.ts` — frises, galerie, index, visionneuse, hasard, Jour/Nuit
- `src/styles/` — thème (`global.css`) et vues (`views.css`)
- `src/pages/livres/[slug].astro` — page permanente d'un livre
- `public/logo.png` — ex-libris (encre transparente : blanc la nuit, noir le jour)
