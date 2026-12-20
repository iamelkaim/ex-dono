export type Photo = { key: string; width: number; height: number; widths: number[]; placeholder: string };
export type Book = {
  id: string; slug: string; title: string; author?: string; date?: string; year?: number; location?: string;
  theme?: string; publisher?: string; editionDetails?: string; dedicationTranscription?: string; anecdote?: string;
  inventoryNumber?: string; featured?: boolean; coverPhotos: Photo[]; dedicationPhotos: Photo[];
};

const base = import.meta.env.BASE_URL.replace(/\/$/, "");
export const url = (p: Photo, w: number) => `${base}/media/${p.key}-${w}.webp`;
export const srcset = (p: Photo) => p.widths.map((w) => `${url(p, w)} ${w}w`).join(", ");
export const largest = (p: Photo) => url(p, p.widths[p.widths.length - 1]);
export const href = (path: string) => `${base}${path}`;
export const bookHref = (b: Book) => href(`/livres/${b.slug}/`);
export const fmtDate = (d?: string) => {
  if (!d) return undefined;
  const dt = new Date(d + "T12:00:00");
  return isNaN(+dt) ? d : dt.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
};
