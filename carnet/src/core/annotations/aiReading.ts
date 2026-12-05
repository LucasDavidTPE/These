/**
 * Reading done by an AI (Claude, ChatGPT…): the Carnet gives it instructions (`aiBrief`), the AI
 * reads the PDFs and answers with a JSON file of passages — page, exact quote, colour, remark,
 * tags — and the Carnet turns them into its own highlights (`parseAiReading`, `addAiPassages`).
 * The AI cannot know where a passage is drawn on the page: the Carnet finds the quote in the
 * text of the PDF (`anchorQuote`) when the PDF is opened, and the highlight appears there.
 */
import type { Reference } from "../library";
import type { ContenuTexte } from "../word/lirePdf";
import { pdfName } from "../biblio/pdfImport";
import { COLORS, byPosition, cleanQuote, palette, type Annotation, type AnnotationDoc, type Box, type Color, type ColorNames } from "./model";
import type { ImportDocument } from "./importPdf";

export const AI_FORMAT = "carnet-lecture/1";

// ---- The instructions -----------------------------------------------------------------------------

type BriefRef = Pick<Reference, "id" | "cle" | "auteurs" | "annee" | "titre" | "fichierPdf">;

/** The instructions to give the AI, in Markdown, with the user's colours, tags and (optionally) references. */
export function aiBrief(o: { names?: ColorNames; tags?: readonly string[]; refs?: readonly BriefRef[] } = {}): string {
  const colors = palette(o.names)
    .map(([c, name]) => `| \`${c}\` | ${name} | ${COLOR_USE[c]} |`)
    .join("\n");
  const tags = o.tags?.length ? o.tags.map((t) => `\`${t}\``).join(", ") : "";
  const refs = (o.refs ?? []).filter((r) => r.fichierPdf.trim());
  return `# Consignes de lecture pour le Carnet

Tu lis des articles scientifiques (PDF) pour un doctorant en génie civil (chaussées aéronautiques).
Pour chaque PDF, relève les passages importants comme on les surlignerait sur papier, et rends-les
dans **un seul fichier JSON** au format ci-dessous. Le Carnet l'importe : chaque passage devient un
surlignage de la bonne couleur, placé au bon endroit du PDF, avec ta remarque et tes étiquettes.

## Reconnaître le PDF

- Les PDF sont nommés \`BIB-020_Olard2003.pdf\` : le numéro \`BIB-020\` est la référence dans la
  bibliothèque, \`Olard2003\` sa clé (premier auteur et année).
- Reporte le nom exact du fichier dans \`fichier\`, et le numéro dans \`reference\` quand le nom en a un.
- Un PDF nommé autrement (« Olard et al. - 2003 - Titre.pdf ») : seulement \`fichier\` ; le Carnet
  le retrouve par son nom${refs.length ? " ou par la liste des références plus bas" : ""}.

## Format du fichier

\`\`\`json
{
  "format": "${AI_FORMAT}",
  "lectures": [
    {
      "fichier": "BIB-020_Olard2003.pdf",
      "reference": "BIB-020",
      "passages": [
        {
          "page": 3,
          "texte": "The complex Poisson's ratio is not constant and depends on temperature and frequency.",
          "couleur": "bleu",
          "note": "Contredit l'hypothèse ν = 0,35 des méthodes rationnelles : à citer en 2.3.",
          "etiquettes": ["coefficient de Poisson", "viscoélasticité"]
        }
      ]
    }
  ]
}
\`\`\`

## Règles pour chaque passage

1. **\`texte\` : copie exacte** du PDF, mot pour mot, dans sa langue, sans reformuler, sans
   « … » au milieu. Le Carnet retrouve le passage dans le PDF grâce à ce texte : une citation
   modifiée ne peut pas être placée. Une à trois phrases ; pas de passage coupé en plein mot.
2. **\`page\`** : numéro de la page **dans le fichier PDF** (1 = première page du fichier), pas le
   numéro imprimé par la revue.
3. **\`couleur\`** : une des cinq, selon ce que dit le passage :

| couleur | sens | quand |
|---|---|---|
${colors}

4. **\`note\`** (facultatif) : ce qu'il faut en retenir pour la thèse, en français, une ou deux
   phrases : pourquoi c'est important, ce que ça confirme ou contredit, où s'en servir.
   Une remarque sans passage (une idée sur la page) : \`"texte": ""\` et la remarque dans \`note\`.
5. **\`etiquettes\`** (facultatif) : 1 à 3 thèmes courts, en minuscules, en français.${tags ? `\n   Reprends d'abord les étiquettes déjà utilisées : ${tags}.` : ""}
6. Entre 8 et 25 passages par article, dans l'ordre des pages ; pas deux fois le même passage.
   Privilégie les définitions, les hypothèses, la méthode d'essai, les résultats chiffrés, les
   limites et ce qui sert directement la thèse (enrobés bitumineux, module complexe, fatigue,
   orniérage, chaussées aéronautiques, dimensionnement).

## Ce qu'il faut rendre

Uniquement le JSON, valide (guillemets droits, pas de virgule finale, pas de commentaire), sans
texte avant ni après. Plusieurs PDF : plusieurs entrées dans \`lectures\`, dans un seul fichier.
Enregistré sous \`lecture-ia.json\`, il s'importe dans le Carnet : Notes → « Passages d'une IA ».
${
  refs.length
    ? `
## Les références de la bibliothèque (pour reconnaître les PDF)

| reference | clé | PDF | auteurs (année) |
|---|---|---|---|
${refs.map((r) => `| ${r.id} | ${r.cle} | ${pdfName(r.fichierPdf)} | ${(r.auteurs.split(";")[0] ?? "").split(",")[0]!.trim()}${r.auteurs.includes(";") ? " et al." : ""} (${r.annee ?? "s.d."}) |`).join("\n")}
`
    : ""
}`;
}

const COLOR_USE: Record<Color, string> = {
  jaune: "une idée, une définition, un fait à retenir",
  vert: "la méthode : essais, matériaux, protocole, modèle, hypothèses de calcul",
  bleu: "un résultat : valeurs, tendances, comparaisons, conclusions chiffrées",
  rose: "une limite, une critique, une incohérence, une hypothèse discutable",
  violet: "une phrase à citer telle quelle dans le manuscrit",
};

// ---- Reading the answer -------------------------------------------------------------------------

export interface AiPassage {
  page: number;
  quote: string;
  color: Color;
  note: string;
  tags: string[];
}
export interface AiReading {
  fichier: string;
  reference: string;
  passages: AiPassage[];
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const pick = (o: Record<string, unknown>, ...keys: string[]) => keys.map((k) => o[k]).find((v) => v !== undefined && v !== null);
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** « bleu », « Résultat », « blue », or the name given in the settings → the colour. */
export function colorFrom(v: unknown, names?: ColorNames): Color {
  const s = fold(str(v));
  if (!s) return "jaune";
  const en: Record<string, Color> = { yellow: "jaune", green: "vert", blue: "bleu", pink: "rose", red: "rose", purple: "violet", violet: "violet" };
  for (const [c, name] of palette(names)) if (s === c || s === fold(name)) return c;
  for (const [c, label] of COLORS) if (s === fold(label)) return c;
  return en[s] ?? COLORS.find(([c]) => s.startsWith(c))?.[0] ?? "jaune";
}

/**
 * The AI's answer, however it came: the JSON alone or inside ```json fences or text, one reading
 * or several, French or English keys. `errors` says what was left out, in words.
 */
export function parseAiReading(text: string, names?: ColorNames): { readings: AiReading[]; errors: string[] } {
  const errors: string[] = [];
  const t = text.replace(/^\uFEFF/, "");
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(t)?.[1];
  const body = (fenced ?? t).trim();
  const start = body.search(/[[{]/);
  let data: unknown;
  try {
    data = JSON.parse(start > 0 ? body.slice(start, Math.max(body.lastIndexOf("}"), body.lastIndexOf("]")) + 1) : body);
  } catch (e) {
    return { readings: [], errors: [`Ce n'est pas du JSON lisible${e instanceof Error ? ` (${e.message})` : ""}.`] };
  }
  const root = obj(data);
  const list: unknown[] = Array.isArray(data) ? data : Array.isArray(pick(root, "lectures", "readings", "documents")) ? (pick(root, "lectures", "readings", "documents") as unknown[]) : [data];
  const readings: AiReading[] = [];
  list.forEach((x, i) => {
    const o = obj(x);
    const fichier = str(pick(o, "fichier", "file", "pdf", "nom"));
    const reference = str(pick(o, "reference", "référence", "ref", "id")).toUpperCase();
    const raw = pick(o, "passages", "annotations", "highlights", "surlignages");
    if (!Array.isArray(raw)) {
      errors.push(`Lecture ${i + 1}${fichier ? ` (${fichier})` : ""} : pas de liste « passages ».`);
      return;
    }
    const passages: AiPassage[] = [];
    raw.forEach((p, j) => {
      const q = obj(p);
      const page = Number(str(pick(q, "page", "p")));
      const quote = cleanQuote(str(pick(q, "texte", "citation", "quote", "text")));
      const note = str(pick(q, "note", "remarque", "commentaire", "comment"));
      if (!Number.isInteger(page) || page < 1 || (!quote && !note)) {
        errors.push(`${fichier || reference || `Lecture ${i + 1}`}, passage ${j + 1} : ${!Number.isInteger(page) || page < 1 ? "page manquante" : "ni texte ni note"}.`);
        return;
      }
      const tagsRaw = pick(q, "etiquettes", "étiquettes", "tags");
      const tags = [...new Set((Array.isArray(tagsRaw) ? tagsRaw.map(str) : str(tagsRaw).split(/[,;]/)).map((s) => s.trim().toLowerCase()).filter(Boolean))];
      passages.push({ page, quote, color: colorFrom(pick(q, "couleur", "color"), names), note, tags });
    });
    if (fichier || reference) readings.push({ fichier, reference, passages });
    else errors.push(`Lecture ${i + 1} : ni « fichier » ni « reference ».`);
  });
  return { readings, errors };
}

/** The reference a reading is about: its number, the PDF the library names, a number or key in the file name. */
export function readingReference(r: Pick<AiReading, "fichier" | "reference">, refs: readonly Pick<Reference, "id" | "cle" | "fichierPdf">[]): string | null {
  const ids = new Set(refs.map((x) => x.id));
  if (r.reference && ids.has(r.reference)) return r.reference;
  const name = pdfName(r.fichier).toLowerCase();
  if (name) {
    const byFile = refs.find((x) => x.fichierPdf.trim() && pdfName(x.fichierPdf).toLowerCase() === name);
    if (byFile) return byFile.id;
  }
  const num = /\bBIB-(\d{3,})/i.exec(r.fichier)?.[1];
  if (num && ids.has(`BIB-${num}`)) return `BIB-${num}`;
  const stem = name.replace(/\.pdf$/, "");
  const byKey = refs.filter((x) => x.cle.length >= 5 && stem.includes(x.cle.toLowerCase())).sort((a, b) => b.cle.length - a.cle.length)[0];
  return byKey?.id ?? null;
}

/** A stable id for a passage (page + text): importing the same answer twice adds nothing. */
export function aiId(p: Pick<AiPassage, "page" | "quote" | "note">): string {
  const s = `${p.page}|${key(p.quote) || key(p.note)}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return `ia${h.toString(16).padStart(8, "0")}`;
}

/** The passages added to a reference's notes (those not there yet, nor deleted on purpose), not yet placed. */
export function addAiPassages(doc: AnnotationDoc, passages: readonly AiPassage[], now: string): { doc: AnnotationDoc; added: number } {
  const known = new Set([...doc.annotations.map((a) => a.id), ...(doc.removed ?? [])]);
  const fresh: Annotation[] = [];
  for (const p of passages) {
    const id = aiId(p);
    if (known.has(id)) continue;
    known.add(id);
    fresh.push({ id, kind: p.quote ? "surlignage" : "note", page: p.page, color: p.color, quote: p.quote, note: p.note, tags: p.tags, boxes: [], created: now, modified: now });
  }
  return { doc: fresh.length ? { ...doc, annotations: [...doc.annotations, ...fresh].sort(byPosition) } : doc, added: fresh.length };
}

// ---- Placing them on the page ---------------------------------------------------------------------

/** Letters and digits only, lower case, no accents, ligatures opened: the text as compared. */
function key(s: string): string {
  return s
    .replace(/ﬁ/g, "fi")
    .replace(/ﬂ/g, "fl")
    .replace(/ﬀ/g, "ff")
    .replace(/ﬃ/g, "ffi")
    .replace(/ﬄ/g, "ffl")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const r4 = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 10000) / 10000;

/**
 * Where a quote is on a page: one box per line of text it covers, in fractions of the page; null if
 * the page does not have it. Spaces, punctuation, hyphens at line ends and accents are ignored; a
 * quote whose middle differs (an AI's slip) is still found by its first and last words.
 */
export function anchorQuote(content: ContenuTexte, view: readonly number[], quote: string): Box[] | null {
  const q = key(quote);
  if (q.length < 8) return null;
  // The page's text as compared, each character with its item and its place in the item.
  let text = "";
  const at: [number, number][] = [];
  content.items.forEach((it, i) => {
    const s = it.str ?? "";
    for (let k = 0; k < s.length; k++) {
      const c = key(s[k]!);
      for (const ch of c) {
        text += ch;
        at.push([i, k]);
      }
    }
  });
  let from = text.indexOf(q);
  let to = from + q.length - 1;
  if (from < 0) {
    const n = Math.min(30, Math.floor(q.length / 3));
    const head = text.indexOf(q.slice(0, n));
    const tail = head < 0 ? -1 : text.indexOf(q.slice(-n), head + n);
    if (head < 0 || tail < 0 || tail + n - head > q.length * 1.3 + 10) return null;
    [from, to] = [head, tail + n - 1];
  }
  // Items covered, with the part of each.
  const parts = new Map<number, [number, number]>();
  for (let c = from; c <= to; c++) {
    const [i, k] = at[c]!;
    const p = parts.get(i);
    parts.set(i, p ? [Math.min(p[0], k), Math.max(p[1], k)] : [k, k]);
  }
  const [vx0, vy0, vx1, vy1] = view as [number, number, number, number];
  const W = vx1 - vx0 || 1;
  const H = vy1 - vy0 || 1;
  const lines: { y: number; x1: number; x2: number; top: number; bottom: number }[] = [];
  for (const [i, [a, b]] of [...parts].sort((x, y) => x[0] - y[0])) {
    const it = content.items[i]!;
    const len = (it.str ?? "").length || 1;
    const x = it.transform[4]!;
    const y = it.transform[5]!;
    const h = it.height || Math.abs(it.transform[3] ?? 10);
    const x1 = x + (it.width * a) / len;
    const x2 = x + (it.width * (b + 1)) / len;
    const line = lines.find((l) => Math.abs(l.y - y) < h * 0.5);
    if (line) [line.x1, line.x2, line.top, line.bottom] = [Math.min(line.x1, x1), Math.max(line.x2, x2), Math.max(line.top, y + h * 0.85), Math.min(line.bottom, y - h * 0.25)];
    else lines.push({ y, x1, x2, top: y + h * 0.85, bottom: y - h * 0.25 });
  }
  const boxes = lines
    .sort((l, m) => m.y - l.y)
    .map((l): Box => [r4((l.x1 - vx0) / W), r4((vy1 - l.top) / H), r4((l.x2 - l.x1) / W), r4((l.top - l.bottom) / H)])
    .filter((b) => b[2] > 0 && b[3] > 0);
  return boxes.length ? boxes : null;
}

/**
 * The passages not placed yet (no box) looked for in the PDF: on their page first, then the pages
 * next to it, then everywhere (the page an AI gives can be the printed number). A remark alone is
 * pinned in the margin of its page. Those not found stay in the list, without a place.
 */
export async function anchorPassages(doc: ImportDocument, ann: AnnotationDoc): Promise<{ doc: AnnotationDoc; placed: number; missed: number }> {
  const waiting = ann.annotations.filter((a) => !a.boxes.length);
  if (!waiting.length) return { doc: ann, placed: 0, missed: 0 };
  const cache = new Map<number, { content: ContenuTexte; view: number[] }>();
  const page = async (n: number) => {
    if (!cache.has(n)) {
      const p = await doc.getPage(n);
      cache.set(n, { content: await p.getTextContent(), view: p.view });
    }
    return cache.get(n)!;
  };
  const moved = new Map<string, { page: number; boxes: Box[] }>();
  let missed = 0;
  let pins = 0;
  for (const a of waiting) {
    if (a.kind === "note" || !a.quote) {
      const p = Math.min(doc.numPages, Math.max(1, a.page));
      moved.set(a.id, { page: p, boxes: [[0.02, r4(0.06 + 0.035 * (pins++ % 20)), 0, 0]] });
      continue;
    }
    const order = [a.page, a.page - 1, a.page + 1, ...Array.from({ length: doc.numPages }, (_, i) => i + 1)].filter((n, i, all) => n >= 1 && n <= doc.numPages && all.indexOf(n) === i);
    let hit: { page: number; boxes: Box[] } | null = null;
    for (const n of order) {
      const { content, view } = await page(n);
      const boxes = anchorQuote(content, view, a.quote);
      if (boxes) {
        hit = { page: n, boxes };
        break;
      }
    }
    if (hit) moved.set(a.id, hit);
    else missed++;
  }
  if (!moved.size) return { doc: ann, placed: 0, missed };
  const annotations = ann.annotations.map((a) => (moved.has(a.id) ? { ...a, ...moved.get(a.id)! } : a)).sort(byPosition);
  const placed = waiting.filter((a) => a.quote && a.kind !== "note" && moved.has(a.id)).length;
  return { doc: { ...ann, annotations }, placed, missed };
}
