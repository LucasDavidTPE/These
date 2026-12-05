/**
 * Écriture d'un classeur .xlsx de plusieurs feuilles : texte et nombres, première ligne en gras
 * et figée, largeur des colonnes d'après leur contenu. Déterministe (dates du zip fixes) : même
 * entrée, mêmes octets.
 */
import { strToU8, zipSync } from "fflate";

export type Cellule = string | number | null;

export interface Feuille {
  nom: string;
  lignes: Cellule[][];
}

const DATE_ZIP = new Date(1980, 0, 1);
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const echapper = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // Caractères de contrôle interdits en XML (sauf tabulation et sauts de ligne).
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

export function colonne(i: number): string {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** Noms de feuilles acceptés par Excel : 31 caractères, sans \ / ? * [ ] :, tous différents. */
export function nomsDeFeuilles(noms: readonly string[]): string[] {
  const pris = new Set<string>();
  return noms.map((n) => {
    const base = (n.replace(/[\\/?*[\]:]/g, "-").trim() || "Feuille").slice(0, 31);
    let nom = base;
    for (let i = 2; pris.has(nom.toLowerCase()); i++) nom = `${base.slice(0, 31 - String(i).length - 1)} ${i}`;
    pris.add(nom.toLowerCase());
    return nom;
  });
}

function feuilleXml(f: Feuille): string {
  const largeurs: number[] = [];
  for (const l of f.lignes)
    l.forEach((v, j) => {
      const n = v === null ? 0 : typeof v === "number" ? String(v).length : Math.min(60, v.length);
      largeurs[j] = Math.max(largeurs[j] ?? 6, n + 2);
    });
  const cols = largeurs.length ? `<cols>${largeurs.map((w, j) => `<col min="${j + 1}" max="${j + 1}" width="${Math.min(62, w)}" customWidth="1"/>`).join("")}</cols>` : "";
  const lignes = f.lignes
    .map((l, i) => {
      const r = i + 1;
      const style = i === 0 ? ' s="1"' : "";
      const cellules = l
        .map((v, j) => {
          const ref = `${colonne(j)}${r}`;
          if (v === null || (typeof v === "number" && !Number.isFinite(v)) || v === "") return "";
          if (typeof v === "number") return `<c r="${ref}"${style}><v>${v}</v></c>`;
          return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${echapper(v)}</t></is></c>`;
        })
        .join("");
      return `<row r="${r}">${cellules}</row>`;
    })
    .join("");
  return `${XML}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${lignes}</sheetData></worksheet>`;
}

export function ecrireClasseur(feuilles: readonly Feuille[]): Uint8Array {
  if (!feuilles.length) throw new Error("Classeur sans feuille.");
  const noms = nomsDeFeuilles(feuilles.map((f) => f.nom));
  const fichiers: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${feuilles
        .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
        .join("")}</Types>`,
    ),
    "_rels/.rels": strToU8(
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    "xl/workbook.xml": strToU8(
      `${XML}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${noms
        .map((n, i) => `<sheet name="${echapper(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join("")}</sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${feuilles
        .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
        .join("")}<Relationship Id="rId${feuilles.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ),
    "xl/styles.xml": strToU8(
      `${XML}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`,
    ),
  };
  feuilles.forEach((f, i) => (fichiers[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(feuilleXml(f))));
  return zipSync(fichiers, { level: 6, mtime: DATE_ZIP });
}
