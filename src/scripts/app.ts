// Ex Dono — vues interactives : frises (chronologique / chaotique), galerie, index,
// visionneuse, dédicace au hasard, mode Jour/Nuit.
import confetti from "canvas-confetti";
import { icon } from "../lib/icons";

type Photo = { key: string; width: number; height: number; widths: number[]; placeholder: string };
type Book = {
  slug: string; title: string; author?: string; date?: string; year?: number; location?: string; address?: string;
  categories: string[]; publisher?: string; dedicationTranscription?: string; anecdote?: string;
  coverPhotos: Photo[]; dedicationPhotos: Photo[];
};
type View = "chrono" | "chaos" | "gallery" | "index";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const books: Book[] = JSON.parse(document.getElementById("books-data")!.textContent!);
const bySlug = new Map(books.map((b) => [b.slug, b]));

/* ---------- utilitaires ---------- */
const $ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => root.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => [...root.querySelectorAll(s)] as T[];
const esc = (s: unknown = "") =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const norm = (s = "") => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const media = (p: Photo, w: number) => `${BASE}/media/${p.key}-${w}.webp`;
// max : largeur maximale proposée (les vignettes n'ont pas besoin de la version 1600 px, réservée au zoom)
const srcset = (p: Photo, max = Infinity) => {
  const ws = p.widths.filter((w) => w <= max);
  return (ws.length ? ws : [p.widths[0]]).map((w) => `${media(p, w)} ${w}w`).join(", ");
};
const THUMB = 960;
const img = (p: Photo, sizes: string, alt: string, cls = "", eager = false, max = THUMB) =>
  `<img class="ph ${cls}" src="${media(p, p.widths[0])}" srcset="${srcset(p, max)}" sizes="${sizes}" width="${p.width}" height="${p.height}"` +
  ` alt="${esc(alt)}" loading="${eager ? "eager" : "lazy"}" decoding="async" style="background-image:url(${p.placeholder})">`;
const fmtDate = (d?: string) => {
  if (!d) return "";
  const dt = new Date(d + "T12:00:00");
  return isNaN(+dt) ? d : dt.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
};
const bookUrl = (b: Book) => `${BASE}/livres/${b.slug}/`;
const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const textIndex = new Map(books.map((b) => [b, norm([b.title, b.author, b.location, b.address, b.year, fmtDate(b.date),
  ...b.categories, b.publisher, b.anecdote, b.dedicationTranscription].join(" "))]));

/* ---------- état (conservé dans l'adresse) ---------- */
const params = new URLSearchParams(location.search);
const state = {
  view: (["chrono", "chaos", "gallery", "index"].includes(params.get("vue")!) ? params.get("vue") : "chrono") as View,
  order: params.get("ordre") === "asc" ? "asc" : "desc",
  cat: params.get("categorie") ?? "",
  q: params.get("q") ?? "",
  seed: Math.floor(Math.random() * 1e9),
};
let ordered: Book[] = []; // liste affichée, dans l'ordre (sert aussi à précédent / suivant)

function saveUrl() {
  const p = new URLSearchParams();
  if (state.view !== "chrono") p.set("vue", state.view);
  if (state.order === "asc") p.set("ordre", "asc");
  if (state.cat) p.set("categorie", state.cat);
  if (state.q) p.set("q", state.q);
  history.replaceState(history.state, "", (p.size ? `?${p}` : location.pathname) + location.hash);
}

/* ---------- filtres et ordres ---------- */
function filtered() {
  const t = norm(state.q.trim());
  return books.filter((b) => (!state.cat || b.categories.includes(state.cat)) && (!t || textIndex.get(b)!.includes(t)));
}
const byDate = (dir: string) => (a: Book, b: Book) => {
  if (!a.date !== !b.date) return a.date ? -1 : 1; // sans date : à la fin
  const c = (a.date ?? "").localeCompare(b.date ?? "");
  return dir === "asc" ? c : -c;
};
function rng(seed: number) { // mulberry32
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle<T>(arr: T[], r: () => number) {
  const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a;
}
const primary = (b: Book) => b.categories[0] ?? "Sans catégorie";
// Frise chaotique : on alterne les catégories, une à une, dans un ordre tiré au sort
function chaosOrder(list: Book[]) {
  const r = rng(state.seed);
  const groups = new Map<string, Book[]>();
  for (const b of list) groups.set(primary(b), [...(groups.get(primary(b)) ?? []), b]);
  const lanes = shuffle([...groups.values()].map((g) => shuffle(g, r)), r);
  const out: Book[] = [];
  for (let i = 0; out.length < list.length; i++) for (const g of lanes) if (g[i]) out.push(g[i]);
  return out;
}

/* ---------- gabarits ---------- */
const chips = (b: Book) => b.categories.map((c) => `<span class="chip">${esc(c)}</span>`).join("");
function card(b: Book, sizes: string, eager = false) {
  const cover = b.coverPhotos[0] ?? b.dedicationPhotos[0];
  const alt = b.coverPhotos[0] && b.dedicationPhotos[0];
  const n = b.dedicationPhotos.length;
  return `<a class="card" href="${bookUrl(b)}" data-open="${esc(b.slug)}" title="Ouvrir le livre et voir la dédicace">
    <div class="card-media">
      ${cover ? `<picture><source media="(max-width: 760px)" srcset="${srcset(cover, 640)}" sizes="80vw">${img(cover, sizes, `${b.title} — ${b.author ?? ""}`, "", eager)}</picture>` : ""}
      ${alt ? `<img class="ph alt" data-srcset="${srcset(alt, THUMB)}" sizes="${sizes}" alt="" width="${alt.width}" height="${alt.height}" decoding="async">` : ""}
      ${n > 1 ? `<span class="badge">${icon("pen")}${n} photos</span>` : ""}
      ${b.year ? `<span class="badge yr">${b.year}</span>` : ""}
    </div>
    <div class="card-body">
      ${b.categories.length ? `<div class="chips">${chips(b)}</div>` : ""}
      <h3>${esc(b.title)}</h3>
      ${b.author ? `<p class="by">par <span>${esc(b.author)}</span></p>` : ""}
      ${b.anecdote ? `<p class="anec">${esc(b.anecdote)}</p>` : ""}
      <p class="meta">
        ${b.location ? `<span>${icon("pin")}${esc(b.location)}</span>` : ""}
        ${b.date ? `<span>${icon("cal")}${esc(fmtDate(b.date))}</span>` : ""}
      </p>
      <span class="go">${icon("arrow")}</span>
    </div>
  </a>`;
}
const SIZES_FRISE = "(max-width: 760px) 75vw, 470px";
const empty = `<p class="empty">Aucun livre ne correspond aux critères sélectionnés.</p>`;

function renderChrono(list: Book[]) {
  ordered = [...list].sort(byDate(state.order));
  if (!ordered.length) return empty;
  const ys = ordered.map((b) => b.year).filter(Boolean) as number[];
  const [first, last] = [ys[0], ys[ys.length - 1]];
  let html = `<div class="v-head">
      <div><span class="chip">${icon("clock")}Frise chronologique</span>
      <p class="sub">${state.order === "desc" ? `Ordre décroissant : du plus récent au plus ancien` : `Ordre croissant : du plus ancien au plus récent`}${first ? ` (${first} → ${last})` : ""}</p></div>
      <button type="button" class="pill" data-act="order" title="Passer en ordre chronologique ${state.order === "desc" ? "croissant" : "décroissant"}">
        ${icon(state.order === "desc" ? "sortDown" : "sortUp")}Ordre : ${state.order === "desc" ? "plus récent d'abord" : "plus ancien d'abord"}</button>
    </div><div class="frise"><svg class="path" aria-hidden="true"><path class="track"/><path class="trail"/></svg><ol class="steps">`;
  let year: number | undefined | null = null, side = 0;
  ordered.forEach((b, i) => {
    if (b.year !== year) { year = b.year; html += `<li class="mark"><span class="medal node">${year ?? "—"}</span></li>`; }
    html += step(b, side++ % 2 ? "r" : "l", i < 2);
  });
  return html + `</ol><div class="frise-end"><span class="medal node"></span></div></div>`;
}
const step = (b: Book, side: string, eager: boolean, before = "") =>
  `<li class="step ${side}">${before}<span class="node"></span>${card(b, SIZES_FRISE, eager).replace('class="card"', 'class="card reveal"')}</li>`;

function renderChaos(list: Book[]) {
  ordered = chaosOrder(list);
  if (!ordered.length) return empty;
  const cats = [...new Set(ordered.map(primary))];
  let html = `<div class="v-head">
      <div><span class="chip">${icon("zap")}Frise chaotique • Alternance inter-catégories</span>
      <p class="sub">Entrelacement imprévisible des genres (${cats.slice(0, 4).map(esc).join(" ⇄ ")}${cats.length > 4 ? " ⇄ …" : ""})</p></div>
      <button type="button" class="pill" data-act="shuffle" title="Générer une nouvelle permutation chaotique des catégories">${icon("shuffle")}Remélanger le chaos</button>
    </div><div class="frise chaos"><svg class="path" aria-hidden="true"><path class="track"/><path class="trail"/></svg><ol class="steps">`;
  ordered.forEach((b, i) => {
    const prev = ordered[i - 1];
    // changement de genre : une étiquette posée sur le parcours, juste avant la carte
    const trans = prev && primary(prev) !== primary(b)
      ? `<span class="medal trans node">${esc(primary(prev))}<span class="arr">➔</span>${esc(primary(b))}</span>` : "";
    html += step(b, i % 2 ? "r" : "l", i < 2, trans);
  });
  return html + `</ol><div class="frise-end"><span class="medal node"></span></div></div>`;
}

function renderGallery(list: Book[]) {
  ordered = [...list].sort(byDate(state.order));
  if (!ordered.length) return empty;
  return `<div class="gallery">${ordered.map((b, i) => card(b, "(max-width: 600px) 92vw, 280px", i < 4).replace('class="card"', 'class="card reveal"')).join("")}</div>`;
}

function renderIndex(list: Book[]) {
  ordered = [...list].sort((a, b) => (a.author ?? "").localeCompare(b.author ?? "", "fr") || byDate("asc")(a, b));
  if (!ordered.length) return `<p class="empty">Aucun auteur ne correspond aux filtres.</p>`;
  const letter = (b: Book) => norm(b.author?.trim().charAt(0) || "#").toUpperCase();
  const groups = new Map<string, Map<string, Book[]>>();
  for (const b of ordered) {
    const L = letter(b), a = b.author ?? "Auteur inconnu";
    if (!groups.has(L)) groups.set(L, new Map());
    groups.get(L)!.set(a, [...(groups.get(L)!.get(a) ?? []), b]);
  }
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  return `<div class="v-head"><div><span class="chip">${icon("index")}Index alphabétique des auteurs</span>
      <p class="sub">${groups.size} lettres · ${[...groups.values()].reduce((n, g) => n + g.size, 0)} auteurs et artistes</p></div></div>
    <nav class="letters" aria-label="Lettres">${alphabet.map((L) => groups.has(L) ? `<a href="#idx-${L}">${L}</a>` : `<span>${L}</span>`).join("")}</nav>
    ${[...groups].map(([L, authors]) => `<section class="idx-sec reveal" id="idx-${L}"><span class="medal">${L}</span><ul class="idx-list">
      ${[...authors].map(([a, bs]) => `<li><p class="idx-author">${esc(a)}</p><div class="idx-books">
        ${bs.map((b) => `<button type="button" data-open="${esc(b.slug)}">${esc(b.title)}${b.year ? `<small>${b.year}</small>` : ""}</button>`).join("")}
      </div></li>`).join("")}</ul></section>`).join("")}`;
}

/* ---------- rendu ---------- */
const viewEl = $("#view");
function render() {
  const list = filtered();
  const html = { chrono: renderChrono, chaos: renderChaos, gallery: renderGallery, index: renderIndex }[state.view](list);
  viewEl.innerHTML = html;
  $("#count").innerHTML = `Affichage de <strong>${list.length}</strong> ${plural(list.length, "ouvrage dédicacé", "ouvrages dédicacés")}`;
  $$<HTMLButtonElement>("[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === state.view)));
  $$<HTMLButtonElement>("[data-cat]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cat === state.cat)));
  saveUrl();
  setupReveal();
  setupFrise();
}

/* Apparition douce des cartes */
let io: IntersectionObserver | undefined;
function setupReveal() {
  io?.disconnect();
  const els = $$(".reveal", viewEl);
  if (reduced || !("IntersectionObserver" in window)) { els.forEach((e) => e.classList.add("in")); return; }
  io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("in"); io!.unobserve(e.target); }
  }), { rootMargin: "0px 0px -8% 0px" });
  els.forEach((e) => io!.observe(e));
}

/* ---------- le parcours : une courbe qui relie chaque étape de la frise ---------- */
let frise: { el: HTMLElement; trail: SVGPathElement; len: number; nodes: { el: Element; y: number }[] } | null = null;
function setupFrise() {
  const el = $<HTMLElement>(".frise", viewEl);
  frise = null;
  if (!el) return;
  const box = el.getBoundingClientRect();
  const nodes = $$(".node", el).map((n) => {
    const r = n.getBoundingClientRect();
    return { el: n, x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top };
  });
  if (!nodes.length) return;
  const W = box.width, H = el.offsetHeight;
  const start = { x: nodes[0].x, y: 0 };
  let d = `M ${start.x} ${start.y}`;
  let prev = start;
  for (const p of nodes) {
    const dy = p.y - prev.y;
    // courbes en S : tangentes verticales à chaque étape → un tracé tout en rondeur
    d += ` C ${prev.x} ${prev.y + dy * 0.55}, ${p.x} ${p.y - dy * 0.55}, ${p.x} ${p.y}`;
    prev = p;
  }
  const svg = $<SVGSVGElement>("svg.path", el);
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const [track, trail] = $$<SVGPathElement>("path", svg);
  track.setAttribute("d", d); trail.setAttribute("d", d);
  const len = trail.getTotalLength();
  trail.style.strokeDasharray = `${len}`;
  frise = { el, trail, len, nodes: nodes.map(({ el, y }) => ({ el, y })) };
  onScroll();
}
let ticking = false;
function onScroll() {
  if (!frise || ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    if (!frise) return;
    const r = frise.el.getBoundingClientRect();
    const line = innerHeight * 0.62 - r.top; // hauteur atteinte par le « crayon »
    const progress = Math.max(0, Math.min(1, line / r.height));
    frise.trail.style.strokeDashoffset = `${frise.len * (1 - progress)}`;
    for (const n of frise.nodes) n.el.classList.toggle("on", n.y <= line);
  });
}
addEventListener("scroll", onScroll, { passive: true });
let resizeT: number;
new ResizeObserver(() => { clearTimeout(resizeT); resizeT = window.setTimeout(setupFrise, 120); }).observe(viewEl);
document.fonts?.ready.then(() => setupFrise());

/* Survol d'une carte : on charge puis on dévoile la photo de la dédicace */
viewEl.addEventListener("pointerover", (e) => {
  const alt = (e.target as Element).closest(".card")?.querySelector<HTMLImageElement>("img.alt[data-srcset]");
  if (!alt) return;
  alt.srcset = alt.dataset.srcset!; alt.removeAttribute("data-srcset");
  alt.decode().then(() => alt.classList.add("ready")).catch(() => {});
});

/* ---------- commandes ---------- */
const q = $<HTMLInputElement>("#q");
q.value = state.q;
let qT: number;
q.addEventListener("input", () => { clearTimeout(qT); qT = window.setTimeout(() => { state.q = q.value; render(); }, 120); });
$$<HTMLButtonElement>("[data-view]").forEach((b) => b.addEventListener("click", () => { state.view = b.dataset.view as View; render(); }));
$$<HTMLButtonElement>("[data-cat]").forEach((b) => b.addEventListener("click", () => {
  state.cat = b.dataset.cat!; render();
}));
viewEl.addEventListener("click", (e) => {
  const t = e.target as Element;
  const letter = t.closest<HTMLAnchorElement>(".letters a");
  if (letter) { e.preventDefault(); $(letter.getAttribute("href")!)?.scrollIntoView({ behavior: reduced ? "auto" : "smooth" }); return; }
  const act = t.closest<HTMLElement>("[data-act]")?.dataset.act;
  if (act === "order") { state.order = state.order === "desc" ? "asc" : "desc"; render(); return; }
  if (act === "shuffle") { state.seed = Math.floor(Math.random() * 1e9); render(); return; }
  const open = t.closest<HTMLElement>("[data-open]");
  if (open && !(e as MouseEvent).metaKey && !(e as MouseEvent).ctrlKey) {
    e.preventDefault(); openBook(open.dataset.open!, true);
  }
});

/* Mode Jour / Nuit */
$("#theme").addEventListener("click", () => {
  const html = document.documentElement;
  const next = html.dataset.theme === "day" ? "night" : "day";
  html.dataset.theme = next;
  try { localStorage.setItem("exdono-theme", next); } catch {}
  $("#theme").title = `Basculer en mode ${next === "day" ? "Nuit" : "Jour"}`;
});

/* ---------- Dédicace au hasard ---------- */
const rnd = $<HTMLButtonElement>("#random");
rnd.addEventListener("click", () => {
  if (!books.length || rnd.classList.contains("busy")) return;
  rnd.classList.add("busy");
  const label = $(".label", rnd), original = label.textContent;
  const pick = () => books[Math.floor(Math.random() * books.length)];
  let n = 0;
  const timer = setInterval(() => {
    label.textContent = `${pick().author ?? "…"}`;
    if (++n > 8) {
      clearInterval(timer);
      const chosen = pick();
      label.textContent = chosen.author ?? "";
      const night = document.documentElement.dataset.theme !== "day";
      if (!reduced) confetti({ particleCount: 40, spread: 55, origin: { y: 0.9 }, scalar: 0.9,
        colors: night ? ["#ffffff", "#bbbbbb", "#777777"] : ["#000000", "#444444", "#999999"] });
      setTimeout(() => { rnd.classList.remove("busy"); label.textContent = original; openBook(chosen.slug, true, books); }, 420);
    }
  }, 110);
});

/* ---------- Visionneuse ---------- */
const dlg = $<HTMLDialogElement>("#viewer");
const stage = $("#v-stage"), photosEl = $("#v-photos");
const v = { book: null as Book | null, list: [] as Book[], tab: "dedic" as "dedic" | "cover", pick: -1, zoom: 1, pushed: false };

function openBook(slug: string, push: boolean, list = ordered) {
  const b = bySlug.get(slug);
  if (!b) return;
  v.list = list.includes(b) ? list : books;
  v.book = b; v.zoom = 1; v.pick = -1;
  v.tab = b.dedicationPhotos.length ? "dedic" : "cover";
  if (!dlg.open) dlg.showModal(); // ouvrir d'abord : la taille de la scène sert au calcul des photos
  fillViewer();
  const hash = `#${b.slug}`;
  if (location.hash !== hash) {
    if (push && !v.pushed) { history.pushState({ viewer: true }, "", hash); v.pushed = true; }
    else history.replaceState(history.state, "", hash);
  }
  document.title = `${b.title} — ${b.author ?? ""} · Ex Dono`;
}
function closeViewer() {
  if (!dlg.open) return;
  dlg.close();
}
dlg.addEventListener("close", () => {
  document.title = "Ex Dono — Fonds & archives de David Elkaïm";
  if (location.hash) {
    if (v.pushed) history.back();
    else history.replaceState(history.state, "", location.pathname + location.search);
  }
  v.pushed = false;
});
addEventListener("popstate", () => {
  const slug = decodeURIComponent(location.hash.slice(1));
  if (bySlug.has(slug)) openBook(slug, false);
  else if (dlg.open) { v.pushed = false; dlg.close(); }
});

function move(d: number) {
  if (!v.book) return;
  const i = v.list.indexOf(v.book) + d;
  if (i >= 0 && i < v.list.length) openBook(v.list[i].slug, false, v.list);
}

function fillViewer() {
  const b = v.book!;
  $("#v-chips").innerHTML = chips(b) + (b.year ? `<span class="chip">${b.year}</span>` : "");
  const i = v.list.indexOf(b);
  $<HTMLButtonElement>("#v-prev").disabled = i <= 0;
  $<HTMLButtonElement>("#v-next").disabled = i >= v.list.length - 1;
  $$<HTMLButtonElement>(".v-tabs [data-tab]").forEach((t) => {
    const arr = t.dataset.tab === "dedic" ? b.dedicationPhotos : b.coverPhotos;
    t.disabled = !arr.length;
    t.setAttribute("aria-selected", String(t.dataset.tab === v.tab));
    t.querySelector("small")!.textContent = arr.length > 1 ? `(${arr.length})` : "";
  });
  const facts = [
    b.date && ["cal", "Date de la rencontre", esc(fmtDate(b.date))],
    b.location && ["pin", "Lieu", esc(b.location) + (b.address && b.address !== b.location ? `<br><small>${esc(b.address.replace(`${b.location}, `, ""))}</small>` : "")],
    b.publisher && ["book", "Éditeur", esc(b.publisher)],
  ].filter(Boolean) as string[][];
  $("#v-info").innerHTML = `
    <h2 id="v-title">${esc(b.title)}</h2>
    ${b.author ? `<p class="by">par <a href="${BASE}/?vue=index&q=${encodeURIComponent(b.author)}">${esc(b.author)}</a></p>` : ""}
    ${b.dedicationTranscription ? `<blockquote class="v-quote">${esc(b.dedicationTranscription)}</blockquote>` : ""}
    ${facts.length ? `<ul class="v-facts">${facts.map(([ic, k, val]) => `<li>${icon(ic)}<div><b>${k}</b><span>${val}</span></div></li>`).join("")}</ul>` : ""}
    ${b.anecdote ? `<div class="v-anec"><h3>Anecdote</h3><p>${esc(b.anecdote)}</p></div>` : ""}
    <a class="v-perma" href="${bookUrl(b)}">${icon("open")}Fiche permanente de ce livre</a>`;
  fillPhotos();
}
function fillPhotos() {
  const b = v.book!;
  $(".v-media", dlg).hidden = !b.dedicationPhotos.length && !b.coverPhotos.length;
  const arr = v.tab === "dedic" ? b.dedicationPhotos : b.coverPhotos;
  const shown = v.pick >= 0 && arr[v.pick] ? [arr[v.pick]] : arr;
  const label = v.tab === "dedic" ? "Dédicace" : "Ouvrage";
  photosEl.classList.toggle("multi", shown.length > 1);
  photosEl.innerHTML = shown.map((p, i) => img(p, shown.length > 1 ? "(max-width: 860px) 80vw, 40vw" : "(max-width: 860px) 100vw, 60vw",
    `${label} — ${b.title}${shown.length > 1 ? ` (${i + 1})` : ""}`, "", true, Infinity)).join("");
  $("#v-pick").innerHTML = arr.length > 1
    ? `<button type="button" data-pick="-1" aria-pressed="${v.pick < 0}" title="Afficher toutes les photos côte à côte">${icon("layers")} Côte à côte</button>` +
      arr.map((_, i) => `<button type="button" data-pick="${i}" aria-pressed="${v.pick === i}">Photo ${i + 1}</button>`).join("")
    : "";
  applyZoom();
  stage.scrollTo(0, 0);
}
function applyZoom() {
  // Taille de chaque photo calculée pour tenir dans la scène, puis multipliée par le zoom
  const imgs = $$<HTMLImageElement>("img", photosEl), n = imgs.length || 1;
  const W = (stage.clientWidth - 24 - (n - 1) * 12) / n, H = stage.clientHeight - 24;
  for (const im of imgs) {
    const w = Number(im.getAttribute("width")), h = Number(im.getAttribute("height"));
    const s = Math.min(W / w, H / h) * v.zoom;
    im.style.width = `${Math.floor(w * s)}px`;
    im.style.height = `${Math.floor(h * s)}px`;
  }
  stage.classList.toggle("zoomed", v.zoom > 1);
  $("#z-val").textContent = `${Math.round(v.zoom * 100)} %`;
  $<HTMLButtonElement>("#z-out").disabled = v.zoom <= 1;
  $<HTMLButtonElement>("#z-in").disabled = v.zoom >= 2.5;
  $<HTMLButtonElement>("#z-reset").disabled = v.zoom === 1;
}
function zoomBy(dz: number) {
  const before = v.zoom;
  v.zoom = Math.min(2.5, Math.max(1, Math.round((v.zoom + dz) * 100) / 100));
  // garde le centre de la vue au même endroit
  const cx = (stage.scrollLeft + stage.clientWidth / 2) / before, cy = (stage.scrollTop + stage.clientHeight / 2) / before;
  applyZoom();
  stage.scrollTo(cx * v.zoom - stage.clientWidth / 2, cy * v.zoom - stage.clientHeight / 2);
}
$("#z-in").addEventListener("click", () => zoomBy(0.25));
$("#z-out").addEventListener("click", () => zoomBy(-0.25));
$("#z-reset").addEventListener("click", () => { v.zoom = 1; applyZoom(); });
stage.addEventListener("dblclick", () => (v.zoom > 1 ? ((v.zoom = 1), applyZoom()) : zoomBy(1)));
$$<HTMLButtonElement>(".v-tabs [data-tab]").forEach((t) => t.addEventListener("click", () => {
  v.tab = t.dataset.tab as "dedic" | "cover"; v.pick = -1; v.zoom = 1;
  $$(".v-tabs [data-tab]").forEach((x) => x.setAttribute("aria-selected", String(x === t)));
  fillPhotos();
}));
$("#v-pick").addEventListener("click", (e) => {
  const p = (e.target as Element).closest<HTMLElement>("[data-pick]");
  if (p) { v.pick = Number(p.dataset.pick); v.zoom = 1; fillPhotos(); }
});
$("#v-prev").addEventListener("click", () => move(-1));
$("#v-next").addEventListener("click", () => move(1));
$("#v-close").addEventListener("click", closeViewer);
dlg.addEventListener("click", (e) => { if (e.target === dlg) closeViewer(); }); // clic en dehors
dlg.addEventListener("keydown", (e) => {
  if ((e.target as Element).closest("input")) return;
  if (e.key === "ArrowLeft") move(-1);
  if (e.key === "ArrowRight") move(1);
  if (e.key === "+" || e.key === "=") zoomBy(0.25);
  if (e.key === "-") zoomBy(-0.25);
});

/* Glisser pour se déplacer dans une photo zoomée ; balayer pour changer de livre */
let drag: { x: number; y: number; sl: number; st: number } | null = null;
stage.addEventListener("pointerdown", (e) => {
  drag = { x: e.clientX, y: e.clientY, sl: stage.scrollLeft, st: stage.scrollTop };
  if (v.zoom > 1 && e.pointerType === "mouse") { stage.setPointerCapture(e.pointerId); stage.classList.add("dragging"); }
});
stage.addEventListener("pointermove", (e) => {
  if (!drag || v.zoom <= 1 || e.pointerType !== "mouse") return;
  stage.scrollLeft = drag.sl - (e.clientX - drag.x); stage.scrollTop = drag.st - (e.clientY - drag.y);
});
stage.addEventListener("pointerup", () => { stage.classList.remove("dragging"); drag = null; });
let touch: { x: number; y: number; t: number } | null = null;
stage.addEventListener("touchstart", (e) => {
  touch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() } : null;
}, { passive: true });
stage.addEventListener("touchend", (e) => {
  if (!touch || v.zoom > 1) return;
  const dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - touch.t < 700) move(dx < 0 ? 1 : -1);
  touch = null;
}, { passive: true });
addEventListener("resize", () => { if (dlg.open) applyZoom(); });
stage.addEventListener("pointercancel", () => { drag = null; stage.classList.remove("dragging"); });

/* Copier le lien */
const toast = $("#toast");
$("#v-copy").addEventListener("click", async () => {
  const b = v.book!;
  const link = new URL(bookUrl(b), location.href).href;
  const text = `Ex Dono — ${b.title}${b.author ? ` par ${b.author}` : ""}${b.date ? ` (${fmtDate(b.date)})` : ""}\n${link}`;
  try { await navigator.clipboard.writeText(text); } catch { prompt("Copiez ce lien :", link); return; }
  $("#v-copy").classList.add("done");
  toast.textContent = "Lien copié"; toast.classList.add("show");
  setTimeout(() => { $("#v-copy").classList.remove("done"); toast.classList.remove("show"); }, 2500);
});

/* ---------- démarrage ---------- */
render();
const initial = decodeURIComponent(location.hash.slice(1));
if (bySlug.has(initial)) openBook(initial, false);
