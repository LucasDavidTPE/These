import { comparisons } from "../../core/annotations/comparisons";
import { notesCount } from "../../core/annotations/library";
import { isOpenLead } from "../../core/leads";
import { isUrgent, requestAlert } from "../../core/requests";
import { leads, library, requests } from "../../core/views";
import { useToday, useWs } from "../context";
import { unfoundLabel } from "../../core/annotations/unfound";
import { unfoundHref, useUnfound } from "./reader/Unfound";

export type LecturesSection = "references" | "notes" | "confronter" | "plan" | "demandes" | "pistes" | "zotero" | "import";

/**
 * The pages of the reading part, one click from each other (references, notes, plan, requests,
 * leads, Zotero, PDF import), with what is waiting on each.
 */
export function LecturesNav({ current }: { current: LecturesSection }) {
  const ws = useWs();
  const today = useToday();
  const { params } = library(ws);
  const nNotes = [...notesCount(ws).values()].reduce((a, b) => a + b, 0);
  const urgent = requests(ws).filter((d) => isUrgent(requestAlert(d, params, today))).length;
  const openLeads = leads(ws).filter(isOpenLead).length;
  const nUnfound = useUnfound().size;
  const items: [LecturesSection, string, string, number, boolean?][] = [
    ["references", "#/lectures", "Références", 0],
    ["notes", "#/notes", "Notes", nNotes],
    ["confronter", "#/confronter", "Confronter", comparisons(ws).length],
    ["plan", "#/plan", "Plan de rédaction", 0],
    ["demandes", "#/demandes", "Demandes", urgent, true],
    ["pistes", "#/pistes", "Pistes", openLeads],
    ["zotero", "#/zotero", "Zotero", 0],
    ["import", "#/import-pdf", "Importer des PDF", 0],
  ];
  return (
    <nav className="sous-nav" aria-label="Lectures">
      {items.map(([id, href, label, n, alert]) => (
        <a key={id} href={href} className={id === current ? "actif" : undefined} aria-current={id === current ? "page" : undefined}>
          {label}
          {n ? <span className={alert ? "compteur" : "sous-nav-nombre"}>{n}</span> : null}
        </a>
      ))}
      {nUnfound ? (
        <a href={unfoundHref()} className="sous-nav-introuvables" title={`${unfoundLabel(nUnfound)} dans le texte de leur PDF`} aria-label={`${unfoundLabel(nUnfound)} dans le texte de leur PDF`}>
          <span className="compteur">{nUnfound}</span> introuvable{nUnfound > 1 ? "s" : ""}
        </a>
      ) : null}
    </nav>
  );
}
