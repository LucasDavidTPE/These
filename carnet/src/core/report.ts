/**
 * Progress report for the individual follow-up committee (comité de suivi individuel) or the
 * supervisor: what was done over a period, from the files only, and what comes next. A draft to
 * complete (difficulties, outlook), downloaded as Word.
 */
import { campaignFigures, campaignNotes, campaigns, trials } from "./campaigns";
import { mediumDay, shiftDay } from "./dates";
import type { Block, Run } from "./docx";
import { avancement, barresDuPlanning } from "./gantt";
import { citation } from "./library";
import { manuscripts, parseProgress, parseState, partVersions, progressPath, statePath, totals } from "./manuscripts";
import { deadlines, isMilestone } from "./planning";
import { library, paragraphs, planning, type Reader } from "./views";

const COMMITTEE = /comit[ée] de suivi|\bCSI\b/i;
const fr = (n: number) => n.toLocaleString("fr-FR");
const plural = (n: number, one: string, many = `${one}s`) => `${fr(n)} ${n > 1 ? many : one}`;
const inPeriod = (day: string, from: string, to: string) => !!day && day >= from && day <= to;

/** Start of the period by default: the last committee before today in the planning, else a year ago. */
export function defaultReportStart(ws: Reader, today: string): string {
  const last = planning(ws)
    .items.filter((i) => i.actif && COMMITTEE.test(i.titre) && i.debut < today)
    .map((i) => i.debut)
    .sort()
    .at(-1);
  return last ?? shiftDay(today, -365);
}

export function progressReport(ws: Reader, from: string, to: string, author: string): Block[] {
  const b: Block[] = [];
  const h1 = (t: string) => b.push({ kind: "h1", runs: [{ text: t }] });
  const h2 = (t: string) => b.push({ kind: "h2", runs: [{ text: t }] });
  const p = (...runs: Run[]) => b.push({ kind: "p", runs });
  const li = (...runs: Run[]) => b.push({ kind: "li", runs });
  const todo = (t: string) => b.push({ kind: "note", runs: [{ text: t, italic: true }] });

  b.push({ kind: "title", runs: [{ text: "Rapport d'avancement" }] });
  b.push({
    kind: "note",
    runs: [
      { text: `${author ? `${author} — ` : ""}du ${mediumDay(from)} au ${mediumDay(to)}. Brouillon préparé par le Carnet à partir des notes de la période : à relire et compléter.`, italic: true },
    ],
  });

  // ---- Where the thesis stands
  const { items } = planning(ws);
  const a = avancement(barresDuPlanning(items), to);
  h1("Où en est la thèse");
  if (a) p({ text: `${Math.round(a.part * 100)} % du planning écoulé (du ${mediumDay(a.debut)} au ${mediumDay(a.fin)}), ${fr(a.joursRestants)} jours restants.` });
  const done = items.filter((i) => i.actif && !isMilestone(i) && i.fin >= from && i.fin <= to && i.fin !== i.debut);
  if (done.length) {
    p({ text: "Phases arrivées à échéance sur la période :" });
    for (const i of done) li({ text: i.titre }, { text: ` (fin le ${mediumDay(i.fin)}${i.avancement ? `, ${i.avancement} %` : ""})` });
  }

  // ---- Bibliography
  const lib = library(ws);
  const read = lib.refs.filter((r) => r.statut === "Lu" && inPeriod(r.dateLecture, from, to)).sort((x, y) => x.dateLecture.localeCompare(y.dateLecture));
  const totalRead = lib.refs.filter((r) => r.statut === "Lu").length;
  const paras = paragraphs(ws).filter((x) => inPeriod(x.date, from, to));
  h1("Bibliographie");
  p({ text: `${plural(read.length, "lecture terminée", "lectures terminées")} sur la période (${fr(totalRead)} sur ${fr(lib.refs.length)} références de la bibliothèque).` });
  for (const r of read.slice(0, 40)) li({ text: `${citation(r) || r.cle} — ` }, { text: r.titre, italic: true });
  if (read.length > 40) li({ text: `et ${fr(read.length - 40)} autres.` });
  if (paras.length) {
    const themes = [...new Set(paras.map((x) => x.theme))];
    p({ text: `${plural(paras.length, "paragraphe")} d'état de l'art écrit${paras.length > 1 ? "s" : ""}, sur ${themes.length > 1 ? "les thèmes" : "le thème"} : ${themes.join(", ")}.` });
  }

  // ---- Experiments
  const camps = campaigns(ws)
    .campaigns.map((c) => {
      const ts = trials(ws, c.slug).filter((t) => inPeriod(t.debut.slice(0, 10), from, to));
      const notes = campaignNotes(ws, c.slug).filter((n) => inPeriod(n.date, from, to));
      const figs = campaignFigures(ws, c.slug).filter((f) => inPeriod((f.info?.date ?? "").slice(0, 10), from, to));
      return { c, ts, notes, figs };
    })
    .filter((x) => x.ts.length || x.notes.length || x.figs.length);
  h1("Travaux expérimentaux");
  if (!camps.length) todo("Aucun essai noté sur la période.");
  for (const { c, ts, notes, figs } of camps) {
    h2(c.titre);
    const excluded = ts.filter((t) => t.validite === "ecarte");
    const parts = [
      ts.length ? `${plural(ts.length, "essai")}${excluded.length ? ` dont ${fr(excluded.length)} écarté${excluded.length > 1 ? "s" : ""}` : ""}` : "",
      notes.length ? plural(notes.length, "note de carnet de bord", "notes de carnet de bord") : "",
      figs.length ? plural(figs.length, "figure") : "",
    ].filter(Boolean);
    p({ text: `${[c.materiau, c.statut].filter(Boolean).join(", ")}${c.materiau || c.statut ? " : " : ""}${parts.join(", ")}.` });
    for (const t of excluded) li({ text: `${t.nom} écarté` }, { text: t.motif ? ` : ${t.motif}` : "" });
    for (const f of figs.slice(0, 12)) li({ text: "Figure : " }, { text: f.info?.titre || f.name, italic: true });
  }

  // ---- Writing
  const docs = manuscripts(ws).docs;
  h1("Rédaction");
  if (!docs.length) todo("Pas de manuscrit suivi dans le Carnet.");
  for (const { projet, m } of docs) {
    const t = totals(m, parseState(ws.read(statePath(projet))));
    const prog = parseProgress(ws.read(progressPath(projet)));
    const before = [...prog].reverse().find((x) => x.date < from);
    const versions = m.parties.flatMap((part) =>
      partVersions(ws, projet, part.id)
        .filter((v) => inPeriod(v.date.slice(0, 10), from, to))
        .map((v) => ({ part: part.nom, v })),
    );
    p(
      { text: `${m.titre} : ` },
      { text: `${fr(t.mots)} mots`, bold: true },
      {
        text: `${t.objectif ? ` sur un objectif de ${fr(t.objectif)} (${Math.round((100 * t.mots) / t.objectif)} %)` : ""}${before ? `, ${fr(t.mots - before.mots)} de plus que le ${mediumDay(before.date)}` : ""}.`,
      },
    );
    for (const { part, v } of versions) li({ text: `${mediumDay(v.date.slice(0, 10))} : « ${part} »${v.note ? ` — ${v.note}` : ""}` });
  }

  // ---- Conferences, training, meetings
  const cat = (id: string) => items.filter((i) => i.actif && i.categorie === id && inPeriod(i.debut, from, to)).sort((x, y) => x.debut.localeCompare(y.debut));
  const confs = cat("congres");
  const trainings = cat("formation");
  const meetings = cat("reunion");
  if (confs.length || trainings.length || meetings.length) {
    h1("Valorisation, formation, réunions");
    for (const i of confs) li({ text: `${mediumDay(i.debut)} : ${i.titre}` });
    if (trainings.length) p({ text: `Formations : ${trainings.map((i) => i.titre).join(" ; ")}.` });
    if (meetings.length) p({ text: `${plural(meetings.length, "réunion")} de suivi notée${meetings.length > 1 ? "s" : ""} au planning.` });
  }

  // ---- Next
  h1("Prochaines étapes");
  const next = deadlines(items, shiftDay(to, 1), 183);
  if (!next.length) todo("Rien au planning pour les six prochains mois.");
  for (const d of next) li({ text: `${mediumDay(d.day)} : ${d.kind === "fin" ? "fin de « " : ""}${d.item.titre}${d.kind === "fin" ? " »" : ""}` });

  h1("Difficultés et remarques");
  todo("À compléter.");
  return b;
}

/** The report as plain text (preview, copy into an email). */
export function reportText(blocks: readonly Block[]): string {
  return blocks
    .map((b) => {
      const t = b.runs.map((r) => r.text).join("");
      return b.kind === "title" ? `# ${t}` : b.kind === "h1" ? `\n## ${t}` : b.kind === "h2" ? `\n### ${t}` : b.kind === "li" ? `- ${t}` : t;
    })
    .join("\n")
    .trim();
}
