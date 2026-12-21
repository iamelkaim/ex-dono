// Correspondance entre les colonnes de la base Notion « Dédicaces — Ex Dono » et le site.
// Le nom EXACT de chaque colonne est attendu (plusieurs variantes possibles : la première trouvée est utilisée).
// Pour vérifier : `npm run sync -- --schema`
export default {
  properties: {
    title: ["Livre"],
    author: ["Auteur"],
    date: ["Date"],
    location: ["Lieu"],
    categories: ["Catégories"],
    anecdote: ["Anecdote"],
    coverPhotos: ["Photo de l’ouvrage", "Photo de l'ouvrage"],
    dedicationPhotos: ["Photo de la dédicace"],

    // Colonnes facultatives : créez-les dans Notion si vous le souhaitez, le site les affichera.
    dedicationTranscription: ["Transcription"],   // texte
    publisher: ["Éditeur"],                       // texte ou sélection
    featured: ["À la une"],                       // case à cocher
  },
  // Utiliser l'image de couverture de la page Notion si aucune photo de l'ouvrage
  usePageCover: true,
  // Images insérées dans le corps de la page : ajoutées aux photos de dédicace
  includeBodyImages: true,
  // Largeurs générées (px) pour chaque photo. Toute modification reconvertit les photos.
  widths: [400, 640, 960, 1600],
  // Nombre de photos converties en parallèle
  concurrency: 4,
};
