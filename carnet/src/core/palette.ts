/**
 * Command palette (Ctrl+K on the PC): type a few letters to go anywhere — a page, a reference, a
 * campaign, a note… (the global search's entries) — or to a day typed as « 12/03 ».
 */
import { dayTitle, mondayOf, shortDay } from "./dates";
import { search, type SearchEntry } from "./search";

const page = (title: string, href: string, words = ""): SearchEntry => ({ id: `page:${href}`, kind: "Page", title, href, words });

export const PAGES: readonly SearchEntry[] = [
  page("Aujourd'hui", "#/", "jour tâches"),
  page("Semaine", "#/semaine", "agenda planning rendez-vous"),
  page("Frise de la thèse", "#/frise", "gantt planning phases jalons"),
  page("Tableau de bord", "#/tableau", "avancement progression"),
  page("Rapport d'avancement", "#/rapport", "comité de suivi csi directeur word bilan annuel"),
  page("Lectures", "#/lectures", "bibliothèque références à lire"),
  page("État de l'art", "#/etat-de-l-art", "paragraphes brouillon word"),
  page("Demandes de documents", "#/demandes", "relance"),
  page("Notes de lecture", "#/notes", "annotations surlignages pdf passages etiquettes"),
  page("Confronter des articles", "#/confronter", "comparer comparaison comparaisons thème étiquette articles côte à côte pupitre"),
  page("Plan de rédaction", "#/plan", "chapitre parties squelette brouillon notes word citavi"),
  page("Pistes", "#/pistes", "bibliographie trous"),
  page("Zotero", "#/zotero", "ris bibtex import export doublons"),
  page("Importer des PDF", "#/import-pdf", "dossier onedrive pdf relier métadonnées crossref doi"),
  page("Campagnes d'essais", "#/campagnes", "essais figures"),
  page("Python", "#/python", "python script code exécuter matplotlib numpy pandas scipy figure tracer courbe"),
  page("Aide Python", "#/python/aide", "aide python documentation doc carnet fonctions donnees figure note essai envoyer racine vscode bien démarrer"),
  page("Manuscrits", "#/manuscrits", "word rédaction fusion versions retours"),
  page("Lexique et notations", "#/lexique", "notations nomenclature symboles sigles glossaire unités formules"),
  page("Questions de recherche", "#/questions", "hypothèses problématique fil rouge pour contre pièces preuves csi comité de suivi"),
  page("Ta thèse cette année", "#/annee", "année rétrospective bilan annuel wrapped souvenirs image"),
  page("Fermer la journée", "#/soir", "soir rituel bilan du jour reporter demain fin de journée"),
  page("Concentration", "#/concentration", "pomodoro minuteur chrono session focus pause travail"),
  page("Échéances", "#/echeances", "jalons dates"),
  page("Bilan de la semaine", "#/bilan", "directeur point"),
  page("Journal", "#/journal", "notes jours"),
  page("Boîte", "#/boite", "captures idées"),
  page("Recherche", "#/recherche"),
  page("Réglages", "#/reglages", "dépôt github thème outlook dossiers sauvegarde"),
  page("À régler", "#/a-regler", "problèmes conflits supprimés corbeille remettre restaurer historique"),
];

/** « 12/03 », « 12/03/27 », « 12/03/2027 » → YYYY-MM-DD (this year by default), or null. */
export function typedDay(query: string, today: string): string | null {
  const m = /^\s*(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?\s*$/.exec(query);
  if (!m) return null;
  const d = Number(m[1]);
  const mo = Number(m[2]);
  const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : Number(today.slice(0, 4));
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

/** Pages + entries, the same array while the entries do not change (so the search keeps its index). */
const withPages = new WeakMap<readonly SearchEntry[], SearchEntry[]>();
const all = (entries: readonly SearchEntry[]) => {
  let a = withPages.get(entries);
  if (!a) {
    a = [...PAGES, ...entries];
    withPages.set(entries, a);
  }
  return a;
};

export function paletteResults(entries: readonly SearchEntry[], query: string, today: string, limit = 12): SearchEntry[] {
  if (!query.trim()) return PAGES.slice(0, limit);
  const day = typedDay(query, today);
  const dated: SearchEntry[] = day
    ? [
        { id: `jour:${day}`, kind: "Jour", title: dayTitle(day), href: `#/jour/${day}` },
        { id: `semaine:${day}`, kind: "Semaine", title: `Semaine du ${shortDay(mondayOf(day))}`, href: `#/semaine/${mondayOf(day)}` },
      ]
    : [];
  return [...dated, ...search(all(entries), query, limit)].slice(0, limit);
}
