export type Photo = { key: string; width: number; height: number; widths: number[]; placeholder: string };

const base = import.meta.env.BASE_URL.replace(/\/$/, "");
export const url = (p: Photo, w: number) => `${base}/media/${p.key}-${w}.webp`;
export const srcset = (p: Photo) => p.widths.map((w) => `${url(p, w)} ${w}w`).join(", ");
export const href = (path: string) => `${base}${path}`;
