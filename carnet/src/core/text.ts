/** Lowercase, no accents, single spaces: the form we search on. */
export function normalize(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").replace(/\s+/g, " ").trim();
}

/** Text around the first occurrence of a word, for a search result. */
export function excerpt(text: string, query: string, width = 90): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const words = normalize(query).split(" ").filter(Boolean);
  const n = normalize(flat);
  // normalize() keeps one character per character once accents are removed, except œ/æ.
  let at = -1;
  for (const w of words) {
    const i = n.indexOf(w);
    if (i >= 0 && (at < 0 || i < at)) at = i;
  }
  if (at < 0 || flat.length <= width) return flat.slice(0, width) + (flat.length > width ? "…" : "");
  const start = Math.max(0, at - Math.floor(width / 3));
  return (start > 0 ? "…" : "") + flat.slice(start, start + width) + (start + width < flat.length ? "…" : "");
}

/** « Structure A340 » → « structure-a340 »; same rule as the old app (40 characters at most). */
export function slugify(title: string): string {
  const ascii = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/g, "oe")
    .replace(/Œ/g, "OE")
    .replace(/æ/g, "ae")
    .replace(/Æ/g, "AE")
    .replace(/ß/g, "ss")
    .toLowerCase();
  const slug = ascii.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (slug.length <= 40) return slug;
  const cut = slug.slice(0, 40);
  const dash = cut.lastIndexOf("-");
  return (dash > 20 ? cut.slice(0, dash) : cut).replace(/-+$/, "");
}

/** « 1 figure », « 3 figures », « 0 figure » (French: plural from 2). */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString("fr-FR")} ${Math.abs(n) >= 2 ? many : one}`;
}
