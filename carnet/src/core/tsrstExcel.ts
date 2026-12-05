/**
 * Classeur Excel des résultats TSRST d'une campagne (ou d'une seule formulation) :
 *
 *   Synthèse      une ligne par formulation : moyenne, écart-type, nombre d'éprouvettes
 *   Éprouvettes   une ligne par éprouvette : date, les deux pesées, variation, résultats
 *   <formulation> une feuille par formulation : les courbes, trois colonnes par éprouvette
 */
import { GRANDEURS, masseRetenue, synthese, variationMasse, type EssaiTsrst, type Formulation } from "./tsrst";
import { ecrireClasseur, type Cellule, type Feuille } from "./xlsxEcriture";

const VALIDITE: Record<string, string> = { valide: "valide", ecarte: "écartée", "": "à juger" };

export function classeurTsrst(fs: readonly Formulation[], es: readonly EssaiTsrst[], masses: readonly string[]): Uint8Array {
  const parId = new Map(fs.map((f) => [f.id, f]));
  const garder = es.filter((e) => parId.has(e.formulation));

  const synth: Cellule[][] = [["Formulation", "Éprouvettes", ...GRANDEURS.flatMap(([, l, u]) => [`${l} (${u}) — moyenne`, "écart-type", "n"])]];
  for (const f of fs) {
    const s = synthese(garder, f.id);
    synth.push([f.nom, garder.filter((e) => e.formulation === f.id).length, ...GRANDEURS.flatMap(([g]) => [s[g].moyenne, s[g].ecartType, s[g].n])]);
  }

  const eprouvettes: Cellule[][] = [
    [
      "Formulation",
      "Éprouvette",
      "Date d'essai",
      "Validité",
      "Première pesée (date)",
      ...masses.map((m) => `${m} — première pesée`),
      "Pesée J-1 (date)",
      ...masses.map((m) => `${m} — J-1`),
      ...masses.map((m) => `${m} — retenue`),
      ...masses.map((m) => `${m} — variation (%)`),
      ...GRANDEURS.map(([, l, u]) => `${l} (${u})`),
      "Rupture observée",
      "Température initiale (°C)",
      "Durée (h)",
      "Lignes mesurées",
      "Fichier",
      "Notes",
    ],
  ];
  for (const e of garder) {
    const r = e.resultats;
    eprouvettes.push([
      parId.get(e.formulation)!.nom,
      e.nom,
      e.date,
      VALIDITE[e.validite] ?? e.validite,
      e.pesees.initiale.date,
      ...masses.map((m) => e.pesees.initiale.masses[m] ?? null),
      e.pesees.veille.date,
      ...masses.map((m) => e.pesees.veille.masses[m] ?? null),
      ...masses.map((m) => masseRetenue(e, m)),
      ...masses.map((m) => {
        const v = variationMasse(e, m);
        return v === null ? null : Number(v.toFixed(3));
      }),
      ...GRANDEURS.map(([g]) => r?.[g] ?? null),
      r ? (r.rompu ? "oui" : "non") : null,
      r?.tempInitiale ?? null,
      r?.duree ?? null,
      e.lignes || null,
      e.fichier,
      e.notes,
    ]);
  }

  const courbes: Feuille[] = fs.map((f) => {
    const siens = garder.filter((e) => e.formulation === f.id);
    const entete: Cellule[] = siens.flatMap((e) => [`${e.nom} — temps (h)`, `${e.nom} — T (°C)`, `${e.nom} — σ (MPa)`]);
    const n = Math.max(0, ...siens.map((e) => e.courbe.t.length));
    const lignes: Cellule[][] = [entete.length ? entete : ["Aucune éprouvette"]];
    for (let i = 0; i < n; i++) lignes.push(siens.flatMap((e) => (i < e.courbe.t.length ? [e.courbe.t[i]!, e.courbe.T[i]!, e.courbe.s[i]!] : [null, null, null])));
    return { nom: f.nom, lignes };
  });

  return ecrireClasseur([
    { nom: "Synthèse", lignes: synth },
    { nom: "Éprouvettes", lignes: eprouvettes },
    ...courbes,
  ]);
}
