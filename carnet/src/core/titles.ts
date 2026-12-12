/** Titles of works as citations give them (light: no Word reading here). */
import { normalize } from "./text";

/** Title without the rich text of Zotero (`<i>in situ</i>`). */
export const plainTitle = (t: string) =>
  t
    .replace(/<\/?(?:i|b|em|strong|sub|sup|span|sc|nocase)\b[^>]*>/gi, "")
    .replace(/\s+/g, " ")
    .trim();

/** The key a title is compared on: lower case, no accents, letters and digits only. */
export const titleWords = (t: string) =>
  normalize(plainTitle(t))
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
