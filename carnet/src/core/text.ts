/** Lowercase, no accents, single spaces: the form we search on. */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/\s+/g, " ")
    .trim();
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
