// Correspondance entre les colonnes de votre base Notion et les champs du site.
// Adaptez les noms entre guillemets à ceux de vos propriétés Notion
// (la casse et les accents comptent). Un champ absent est simplement ignoré.
export default {
  properties: {
    title: "Titre",               // propriété de type Titre
    author: "Auteur",             // texte, select, multi-select ou relation
    publisher: "Éditeur",
    year: "Année",                // nombre, date ou texte
    dedicatee: "Dédicataire",     // à qui le livre est dédicacé
    date: "Date de dédicace",
    place: "Lieu",
    inscription: "Dédicace",      // transcription du texte de l'envoi
    notes: "Notes",
    tags: "Tags",
    photos: "Photos",             // propriété de type Fichiers & médias
  },
  // Utiliser aussi l'image de couverture de la page Notion
  usePageCover: true,
  // Récupérer aussi les images insérées dans le corps de chaque page
  includeBodyImages: true,
  // Largeurs générées (px) pour chaque photo
  widths: [400, 800, 1600],
};
