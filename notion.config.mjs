// Correspondance entre les colonnes de votre base Notion et les champs du site.
// Mettez entre guillemets le nom EXACT de chaque colonne (casse et accents compris).
// Plusieurs noms possibles peuvent être donnés : le premier qui existe est utilisé.
// Pour lister les colonnes de votre base : `npm run sync -- --schema`
export default {
  properties: {
    title: ["Titre", "Nom", "Name"],
    author: ["Auteur", "Artiste", "Auteur / Artiste"],
    date: ["Date de rencontre", "Date de dédicace", "Date"],
    location: ["Lieu de rencontre", "Lieu"],
    theme: ["Thème", "Catégorie"],
    publisher: ["Éditeur", "Edition", "Édition"],
    editionDetails: ["Détails de l'édition", "Détails édition", "Édition détails"],
    dedicationTranscription: ["Transcription de la dédicace", "Transcription", "Dédicace"],
    anecdote: ["Anecdote", "Notes"],
    inventoryNumber: ["N° d'inventaire", "Numéro d'inventaire", "Inventaire"],
    featured: ["À la une", "Coup de cœur", "Featured"],
    coverPhotos: ["Couverture", "Photo couverture", "Photos couverture"],
    dedicationPhotos: ["Photo dédicace", "Photos dédicace", "Dédicace photo"],
  },
  // Utiliser l'image de couverture de la page Notion si aucune photo de couverture
  usePageCover: true,
  // Images insérées dans le corps de la page : ajoutées aux photos de dédicace
  includeBodyImages: true,
  // Largeurs générées (px) pour chaque photo
  widths: [400, 800, 1600],
  // Nombre de photos converties en parallèle
  concurrency: 4,
};
