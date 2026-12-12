import { useEffect, useRef, useState, type CSSProperties } from "react";
import { bibliographies } from "../../core/manuscriptBiblio";
import {
  annotationsOf,
  colorNames,
  ficheFromNotes,
  ficheMapping,
  filterNotes,
  groupNotes,
  libraryNotes,
  libraryTags,
  matrixCsv,
  noteExcerpt,
  noteMatrix,
  notesBlocks,
  notesMarkdown,
  paragraphFromNote,
  quoteCitation,
  retag,
  tagCounts,
  type GroupBy,
  type LibraryNote,
} from "../../core/annotations/library";
import { COLORS, palette, annotationsJson, annotationsPath, updateAnnotation, type Annotation, type Color } from "../../core/annotations/model";
import { dayOf, mediumDay } from "../../core/dates";
import { PARAMETERS_PATH, patchReference, readAxisNames, referencePath } from "../../core/library";
import { library } from "../../core/views";
import { copyRich } from "../../platform/clipboard";
import { downloadBytes, downloadText } from "../../platform/download";
import { LecturesNav } from "../components/LecturesNav";
import { useApp, useWs } from "../context";
import { reasonText } from "../../core/annotations/anchors";
import { unfoundLabel } from "../../core/annotations/unfound";
import { UnfoundActions, useUnfound } from "../components/reader/Unfound";
import { checkAll, useCheckAll } from "../components/reader/checkAll";
import { NotesTriage } from "../components/NotesTriage";
import { PlanPicker } from "../components/PlanPicker";
import { EvidencePicker } from "../components/Evidence";
import { evidenceIndex } from "../../core/research";
import { PLAN_PATH, noteKey, numbering, parsePlan, placements } from "../../core/annotations/plan";
import { SAVED_VIEWS_PATH, dropView, keepView, notesQuery, parseSavedViews, savedViewsJson, type SavedView } from "../../core/annotations/savedViews";
import { TagMap } from "../components/TagMap";
import { AiReadingDialog } from "../components/AiReadingDialog";
import { ParagraphEditor } from "../components/ParagraphEditor";
import { suggestTags } from "../../core/annotations/suggest";
import { AnnotationCard, parseTags } from "../components/reader/AnnotationCard";
import { pupitre, usePupitre, usePupitreList } from "../components/pupitre/store";
import { Icon } from "../components/Icon";
import { useMedia } from "../useMedia";
import { replaceHash } from "../router";

const GROUPS: [GroupBy, string][] = [
  ["reference", "Référence"],
  ["couleur", "Couleur"],
  ["etiquette", "Étiquette"],
  ["date", "Date"],
];
const PAGE = 150;

/**
 * Every reading note of the library in one place: find, filter by colour, tag or axis, group, edit,
 * and take further — to the reading sheet, to a state-of-the-art paragraph, to Word or Markdown.
 */
export function NotesPage({ initial }: { initial?: URLSearchParams }) {
  const ws = useWs();
  const { byId } = library(ws);
  const all = libraryNotes(ws);
  const tags = libraryTags(ws);
  const names = colorNames(ws);
  const axes = readAxisNames(ws.read(PARAMETERS_PATH));
  const [aiOpen, setAiOpen] = useState(false);
  const [text, setText] = useState(initial?.get("q") ?? "");
  const [colors, setColors] = useState<Color[]>(() => (initial?.getAll("couleur") ?? []).filter((c): c is Color => COLORS.some(([x]) => x === c)));
  const [chosenTags, setChosenTags] = useState<string[]>(() => (initial?.getAll("etiquette") ?? []).filter((t) => t !== "aucune"));
  const [axis, setAxis] = useState<number | null>(() => Number(initial?.get("axe")) || null);
  const [refs, setRefs] = useState<string[]>(() => initial?.getAll("ref") ?? []);
  const [withNote, setWithNote] = useState(() => initial?.get("commentaire") === "1");
  // « Citées dans » a manuscript: only the notes of its bibliography, in the order of citation.
  const bibs = bibliographies(ws).filter((b) => b.biblio.refs.length);
  const [cited, setCited] = useState<string>(() => initial?.get("citees") ?? "");
  const bib = bibs.find((b) => b.projet === cited) ?? null;
  const citeRank = new Map((bib?.biblio.refs ?? []).map((r) => [r.id, r.rang]));
  const [untagged, setUntagged] = useState(() => initial?.get("etiquette") === "aucune");
  // The passages not found in their PDF (checked on this device). Those fixed stay in the list
  // shown (marked as such) until the filter is left: the pupitre keeps its place in it.
  const { demo } = useApp();
  const unfound = useUnfound();
  const checking = useCheckAll();
  const [unfoundOnly, setUnfoundOnly] = useState(() => initial?.get("introuvables") === "1");
  const [listed, setListed] = useState<ReadonlySet<string>>(() => new Set(unfound.keys()));
  if ([...unfound.keys()].some((k) => !listed.has(k))) setListed(new Set([...listed, ...unfound.keys()]));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeFilters = colors.length + chosenTags.length + refs.length + (axis ? 1 : 0) + (withNote ? 1 : 0) + (untagged ? 1 : 0) + (bib ? 1 : 0) + (unfoundOnly ? 1 : 0);
  const [by, setBy] = useState<GroupBy>(() => GROUPS.find(([g]) => g === initial?.get("par"))?.[0] ?? "reference");
  const [selected, setSelected] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [paragraph, setParagraph] = useState<{ ref: string; text: string; theme: string } | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [tagText, setTagText] = useState("");
  const [view, setView] = useState<"liste" | "tableau" | "carte" | "trier">(() => (["tableau", "carte", "trier"] as const).find((v) => v === initial?.get("vue")) ?? "liste");
  const [matrixBy, setMatrixBy] = useState<"etiquette" | "couleur">(() => (initial?.get("colonnes") === "couleur" ? "couleur" : "etiquette"));
  const [naming, setNaming] = useState<string | null>(null);
  const [excerpts, setExcerpts] = useState(() => initial?.get("cases") === "extraits");

  const filter = { colors, tags: chosenTags, axis, refs, text, withNote, untagged, within: bib ? new Set(citeRank.keys()) : null, only: unfoundOnly ? listed : undefined };
  const views = parseSavedViews(ws.read(SAVED_VIEWS_PATH));
  const plan = parsePlan(ws.read(PLAN_PATH));
  const inPlan = placements(plan);
  const planNumbers = numbering(plan);
  const query = notesQuery({ text, colors, tags: chosenTags, untagged, axis, refs, withNote, cited: bib?.projet, by, view, matrixBy, excerpts, unfound: unfoundOnly });
  const saveViews = (v: SavedView[]) => void ws.write(SAVED_VIEWS_PATH, savedViewsJson(v));
  const list = filterNotes(all, filter);
  // Sorting one by one: the notes without a tag among those shown, or all of them when every one has a tag.
  const toSort = () => {
    const bare = list.filter((n) => !n.a.tags.length);
    return (bare.length ? bare : list).map((n) => `${n.refId}:${n.a.id}`);
  };
  const [queue, setQueue] = useState<string[] | null>(() => (view === "trier" ? toSort() : null));
  const untaggedCount = filterNotes(all, { ...filter, untagged: true }).length;
  const grouped = groupNotes(list, by, names);
  // Cited in a manuscript and grouped by reference: the articles in the order the manuscript cites them.
  const groups = bib && by === "reference" ? [...grouped].sort((a, b) => (citeRank.get(a.notes[0]?.refId ?? "") ?? 1e9) - (citeRank.get(b.notes[0]?.refId ?? "") ?? 1e9)) : grouped;
  // The pupitre: the notes of the list in their page, beside it on a wide screen.
  const desk = usePupitre();
  const wideScreen = useMedia("(min-width: 1100px)");
  const docked = wideScreen && view === "liste";
  const deskOpen = desk.open === "notes";
  const onDesk = deskOpen ? desk.p.sheets : [];
  const focusedKey = deskOpen ? desk.p.sheets[desk.p.focus]?.key : undefined;
  const sequence = [...new Set(groups.flatMap((g) => g.notes.map((n) => noteKey(n.refId, n.a.id))))];
  usePupitreList("notes", view === "liste" ? sequence : [], "les notes affichées", view === "liste");
  const at = focusedKey ? sequence.indexOf(focusedKey) : -1;
  const shownUpTo = Math.max(limit, at + 1);

  const filtered = colors.length + chosenTags.length + refs.length + (bib ? 1 : 0) + (axis ? 1 : 0) + (text.trim() ? 1 : 0) + (withNote ? 1 : 0) + (untagged ? 1 : 0) + (unfoundOnly ? 1 : 0) > 0;
  const nRefs = new Set(list.map((n) => n.refId)).size;
  // Counts on what the other filters leave, so that a chip never promises notes that are not there.
  const colorCounts = new Map<string, number>();
  for (const n of filterNotes(all, { ...filter, colors: [] })) colorCounts.set(n.a.color, (colorCounts.get(n.a.color) ?? 0) + 1);
  const tagChips = tagCounts(filterNotes(all, { ...filter, tags: [], untagged: false })).slice(0, 30);
  for (const t of chosenTags) if (!tagChips.some(([x]) => x === t)) tagChips.push([t, 0]);
  const axisCounts = new Map<number, number>();
  for (const n of filterNotes(all, { ...filter, axis: null })) if (n.ref?.axe) axisCounts.set(n.ref.axe, (axisCounts.get(n.ref.axe) ?? 0) + 1);

  const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);
  const flash = (what: string) => {
    setDone(what);
    setTimeout(() => setDone(null), 2500);
  };

  const change = (n: LibraryNote, patch: Partial<Pick<Annotation, "color" | "note" | "tags">>) => {
    const doc = annotationsOf(ws, n.refId);
    void ws.write(annotationsPath(n.refId), annotationsJson(updateAnnotation(doc, n.a.id, patch, new Date().toISOString())));
  };

  const title = refs.length === 1 && byId.get(refs[0]!) ? `Notes — ${byId.get(refs[0]!)!.titre || refs[0]}` : chosenTags.length ? `Notes — ${chosenTags.join(", ")}` : "Notes de lecture";
  const today = dayOf(new Date());
  const subtitle = `${list.length} note${list.length > 1 ? "s" : ""} sur ${nRefs} référence${nRefs > 1 ? "s" : ""} — Carnet, ${mediumDay(today)}`;

  // The filters stay in the address: back from the reader (or after a reload), the same notes.
  useEffect(() => replaceHash(`#/notes${query ? `?${query}` : ""}`), [query]);

  // The note shown on the pupitre stays in sight in the list (J / K, back from the reader).
  const listRef = useRef<HTMLDivElement>(null);
  const placed = useRef(false);
  useEffect(() => {
    if (!focusedKey) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-cle="${CSS.escape(focusedKey)}"]`);
    if (!el) return;
    el.scrollIntoView({ block: placed.current ? "nearest" : "center", behavior: placed.current ? "smooth" : "auto" });
    placed.current = true;
  }, [focusedKey, desk.flash]);

  const copyMarkdown = async () => {
    const md = notesMarkdown(title, list, names);
    try {
      await navigator.clipboard.writeText(md);
      flash("md");
    } catch {
      downloadText(`notes-${today}.md`, "text/markdown", md);
    }
  };
  const word = async () => {
    const { docxFromBlocks } = await import("../../core/docx");
    const blocks = notesBlocks(title, subtitle, groups, by !== "reference", names);
    downloadBytes(`notes-${today}.docx`, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", docxFromBlocks(blocks, title, new Date().toISOString()));
  };
  const applyTags = async (change: Parameters<typeof retag>[2], message: string) => {
    const writes = retag(ws, change && "rename" in change ? all : list, change, new Date().toISOString());
    if (writes.length) await ws.writeMany(writes);
    setTagText("");
    if ("rename" in change) setChosenTags(chosenTags.map((t) => (t === change.rename ? change.to : t)).filter((t, i, xs) => xs.indexOf(t) === i));
    flash(message);
  };
  const newTag = parseTags(tagText)[0] ?? "";

  const fillFiche = async (refId: string, notes: LibraryNote[]) => {
    const r = byId.get(refId);
    if (!r) return;
    const fiche = ficheFromNotes(
      r.fiche,
      notes.map((n) => n.a),
    );
    await ws.write(referencePath(refId), patchReference(refId, ws.read(referencePath(refId)), { fiche }));
    flash(`fiche-${refId}`);
  };

  // The first notes only (a few hundred cards stay fast on a phone).
  const visible: { g: (typeof groups)[number]; notes: LibraryNote[] }[] = [];
  let left = shownUpTo;
  for (const g of groups) {
    if (left <= 0) break;
    const notes = g.notes.slice(0, left);
    left -= notes.length;
    visible.push({ g, notes });
  }

  return (
    <div className="notes-et-pupitre">
    <div className="page large notes-page" ref={listRef}>
      <header className="page-titre">
        <h1>Notes de lecture</h1>
        <p className="discret">
          {all.length
            ? `${all.length} note${all.length > 1 ? "s" : ""} sur ${new Set(all.map((n) => n.refId)).size} référence${new Set(all.map((n) => n.refId)).size > 1 ? "s" : ""}. Les passages surlignés dans les PDF, avec leurs commentaires et leurs étiquettes.`
            : "Les passages surlignés dans les PDF, avec leurs commentaires et leurs étiquettes, tous ici."}
        </p>
        {unfound.size ? (
          <p className="notes-introuvables-tete">
            <button className="lien-texte lien-introuvables" onClick={() => setUnfoundOnly(true)} title="Les passages dont les mots ne sont pas dans le texte de leur PDF, avec pourquoi et de quoi les corriger">
              <Icon name="alerte" size={14} /> {unfoundLabel(unfound.size)} dans leur PDF
            </button>
          </p>
        ) : null}
        <div className="notes-ia">
          <button className="bouton petit" onClick={() => setAiOpen(true)} title="Les consignes à donner à une IA avec tes PDF, puis sa réponse importée en surlignages">
            Passages d'une IA…
          </button>
        </div>
      </header>
      <LecturesNav current="notes" />
      {aiOpen ? <AiReadingDialog onClose={() => setAiOpen(false)} /> : null}

      {all.length === 0 ? (
        <section className="carte">
          <p>
            <strong>Pas encore de notes.</strong> Ouvre une référence dans <a href="#/lectures">Lectures</a>, puis <strong>Lire et annoter</strong> : choisis le PDF, sélectionne un passage, donne-lui
            une couleur.
          </p>
          <ul className="legende-couleurs">
            {palette(names).map(([c, name, hex]) => (
              <li key={c}>
                <span className="teinte fixe" style={{ "--c": hex } as CSSProperties} /> {name}
              </li>
            ))}
          </ul>
          <p className="discret petit">
            Toutes les notes arrivent ici : on les trie par couleur, par étiquette, par axe de thèse, on cherche dedans, et on les envoie vers la fiche de lecture, l'état de l'art ou Word.
          </p>
        </section>
      ) : (
        <>
          <section className="carte notes-filtres">
            {views.length || query ? (
              <div className="puces-filtre vues-notes" role="group" aria-label="Vues enregistrées">
                {views.map((v) => (
                  <span key={v.nom} className={`puce-filtre vue-notes${v.requete === query ? " actif" : ""}`}>
                    <a href={`#/notes${v.requete ? `?${v.requete}` : ""}`} aria-current={v.requete === query ? "page" : undefined}>
                      {v.nom}
                    </a>
                    <button className="lien-texte" aria-label={`Oublier la vue ${v.nom}`} title="Oublier cette vue (les notes ne bougent pas)" onClick={() => saveViews(dropView(views, v.nom))}>
                      ×
                    </button>
                  </span>
                ))}
                {query && !views.some((v) => v.requete === query) ? (
                  naming === null ? (
                    <button
                      className="puce-filtre discret"
                      onClick={() => setNaming(chosenTags[0] ?? "")}
                      title="Retrouver d'un clic ces filtres, ce regroupement et cet affichage, sur tous tes appareils"
                    >
                      + Garder cette vue
                    </button>
                  ) : (
                    <form
                      className="vue-nom"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (naming.trim()) saveViews(keepView(views, naming, query));
                        setNaming(null);
                      }}
                    >
                      <input
                        autoFocus
                        value={naming}
                        onChange={(e) => setNaming(e.target.value)}
                        placeholder="Nom de la vue"
                        aria-label="Nom de la vue"
                        onKeyDown={(e) => e.key === "Escape" && setNaming(null)}
                      />
                      <button className="bouton petit" type="submit" disabled={!naming.trim()}>
                        Garder
                      </button>
                    </form>
                  )
                ) : null}
              </div>
            ) : null}
            <div className="notes-recherche">
              <input
                type="search"
                value={text}
                placeholder="Chercher dans les passages, les commentaires, les références…"
                aria-label="Chercher dans les notes"
                onChange={(e) => (setText(e.target.value), setLimit(PAGE))}
              />
              {/* On the phone, the filters are folded behind this button. */}
              <button className={`bouton bouton-filtres${activeFilters ? " actif" : ""}`} aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
                Filtres{activeFilters ? ` (${activeFilters})` : ""}
              </button>
            </div>
            <div className="notes-introuvables" role="group" aria-label="Passages introuvables dans le PDF">
              {unfound.size || unfoundOnly ? (
                <button className={`puce-filtre introuvables${unfoundOnly ? " actif" : ""}`} aria-pressed={unfoundOnly} onClick={() => setUnfoundOnly(!unfoundOnly)} title="Les passages dont les mots ne sont pas dans le texte de leur PDF (vérifiés sur cet appareil)">
                  Introuvables dans le PDF ({unfound.size})
                </button>
              ) : null}
              {checking.running ? (
                <span className="petit" aria-live="polite">
                  Vérification : {checking.done} / {checking.total} PDF{" "}
                  <button className="lien-texte" onClick={() => checkAll.stop()}>
                    Arrêter
                  </button>
                </span>
              ) : (
                <button
                  className="bouton petit"
                  onClick={() => void checkAll.start(ws, [...byId.values()], demo)}
                  title="Comparer les surlignages de chaque PDF gardé sur cet appareil au texte du PDF : replacer ceux qui sont à côté, lister ceux qui sont introuvables"
                >
                  Vérifier tous mes PDF
                </button>
              )}
              {!checking.running && checking.last ? (
                <span className="discret petit" role="status">
                  {checking.last.pdfs
                    ? `${checking.last.pdfs} PDF vérifié${checking.last.pdfs > 1 ? "s" : ""}${checking.last.moved ? `, ${checking.last.moved} surlignage${checking.last.moved > 1 ? "s" : ""} replacé${checking.last.moved > 1 ? "s" : ""}` : ""}${checking.last.stopped ? " (arrêté)" : ""}`
                    : "Aucun PDF annoté n'est gardé sur cet appareil."}
                </span>
              ) : null}
            </div>
            <div className={`filtres-detail${filtersOpen ? " ouvert" : ""}`}>
              <div className="puces-filtre" role="group" aria-label="Couleurs">
                {palette(names).map(([c, name, hex]) => (
                  <button
                    key={c}
                    className={`puce-filtre couleur${colors.includes(c) ? " actif" : ""}`}
                    style={{ "--c": hex } as CSSProperties}
                    aria-pressed={colors.includes(c)}
                    onClick={() => setColors(toggle(colors, c))}
                  >
                    {name} <span className="discret">{colorCounts.get(c) ?? 0}</span>
                  </button>
                ))}
                <button className={`puce-filtre${withNote ? " actif" : ""}`} aria-pressed={withNote} onClick={() => setWithNote(!withNote)}>
                  Avec un commentaire
                </button>
              </div>
              {tagChips.length ? (
                <div className="puces-filtre" role="group" aria-label="Étiquettes">
                  {untaggedCount || untagged ? (
                    <button className={`puce-filtre${untagged ? " actif" : ""}`} aria-pressed={untagged} onClick={() => setUntagged(!untagged)} title="Les notes à trier">
                      Sans étiquette <span className="discret">{untaggedCount}</span>
                    </button>
                  ) : null}
                  {tagChips.map(([t, n]) => (
                    <button key={t} className={`puce-filtre${chosenTags.includes(t) ? " actif" : ""}`} aria-pressed={chosenTags.includes(t)} onClick={() => setChosenTags(toggle(chosenTags, t))}>
                      #{t} <span className="discret">{n}</span>
                    </button>
                  ))}
                  {chosenTags.length === 1 ? (
                    <a className="bouton petit confronter-lien" href={`#/confronter?etiquette=${encodeURIComponent(chosenTags[0]!)}`} title="Les articles sur ce point, une colonne chacun, leurs passages dans leurs pages">
                      <Icon name="comparer" size={14} /> Confronter #{chosenTags[0]}
                    </a>
                  ) : null}
                </div>
              ) : null}
              {bibs.length ? (
                <div className="puces-filtre" role="group" aria-label="Citées dans un manuscrit">
                  <span className="petit discret">Citées dans :</span>
                  {bibs.map((b) => {
                    const ids = new Set(b.biblio.refs.map((r) => r.id));
                    const n = filterNotes(all, { ...filter, within: ids }).length;
                    return (
                      <button
                        key={b.projet}
                        className={`puce-filtre${bib?.projet === b.projet ? " actif" : ""}`}
                        aria-pressed={bib?.projet === b.projet}
                        title={bib?.projet === b.projet ? "Enlever ce filtre" : `Les notes des articles cités dans « ${b.titre} », dans l'ordre de citation : J et K au pupitre pour les relire un à un`}
                        onClick={() => (setCited(bib?.projet === b.projet ? "" : b.projet), setLimit(PAGE))}
                      >
                        {b.titre.length > 32 ? `${b.titre.slice(0, 31)}…` : b.titre} <span className="discret">{n}</span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
              {axisCounts.size || axis ? (
                <div className="puces-filtre" role="group" aria-label="Axes de la thèse">
                  {[...axisCounts.keys(), ...(axis && !axisCounts.has(axis) ? [axis] : [])]
                    .sort((a, b) => a - b)
                    .map((x) => (
                      <button key={x} className={`puce-filtre${axis === x ? " actif" : ""}`} aria-pressed={axis === x} onClick={() => setAxis(axis === x ? null : x)}>
                        Axe {x}
                        {axes.get(x) ? ` · ${axes.get(x)}` : ""} <span className="discret">{axisCounts.get(x) ?? 0}</span>
                      </button>
                    ))}
                </div>
              ) : null}
              {refs.length ? (
                <div className="puces-filtre" role="group" aria-label="Références">
                  {refs.map((r) => (
                    <button key={r} className="puce-filtre actif" aria-label={`Retirer le filtre ${r}`} onClick={() => setRefs(refs.filter((x) => x !== r))}>
                      {byId.get(r)?.cle || r} ×
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="notes-barre">
              <div className="segments" role="radiogroup" aria-label="Affichage">
                {(
                  [
                    ["liste", "Liste"],
                    ["tableau", "Tableau"],
                    ["carte", "Carte"],
                    ["trier", "Trier"],
                  ] as const
                ).map(([v, label]) => (
                  <button
                    key={v}
                    role="radio"
                    aria-checked={view === v}
                    className={view === v ? "actif" : ""}
                    onClick={() => {
                      if (v === "trier" && view !== "trier") setQueue(toSort());
                      setView(v);
                    }}
                    title={
                      v === "tableau"
                        ? "Références × étiquettes : qui parle de quoi, et les trous"
                        : v === "trier"
                          ? "Les notes sans étiquette une à une, à étiqueter d'une touche"
                          : v === "carte"
                            ? "Les étiquettes et leurs liens : les thèmes qui vont ensemble, ceux lus à part"
                            : undefined
                    }
                  >
                    {label}
                    {v === "trier" && untaggedCount ? <span className="discret"> {untaggedCount}</span> : null}
                  </button>
                ))}
              </div>
              {view === "trier" || view === "carte" ? null : view === "liste" ? (
                <span className="avec-libelle">
                  <span className="discret petit">par</span>
                  <div className="segments" role="radiogroup" aria-label="Regrouper par">
                    {GROUPS.map(([g, label]) => (
                      <button key={g} role="radio" aria-checked={by === g} className={by === g ? "actif" : ""} onClick={() => setBy(g)}>
                        {label}
                      </button>
                    ))}
                  </div>
                </span>
              ) : (
                <>
                  <span className="avec-libelle">
                    <span className="discret petit">colonnes</span>
                    <div className="segments" role="radiogroup" aria-label="Colonnes du tableau">
                      {(
                        [
                          ["etiquette", "Étiquettes"],
                          ["couleur", "Couleurs"],
                        ] as const
                      ).map(([v, label]) => (
                        <button key={v} role="radio" aria-checked={matrixBy === v} className={matrixBy === v ? "actif" : ""} onClick={() => setMatrixBy(v)}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </span>
                  <span className="avec-libelle">
                    <span className="discret petit">cases</span>
                    <div className="segments" role="radiogroup" aria-label="Contenu des cases">
                      {(
                        [
                          [false, "Nombres"],
                          [true, "Extraits"],
                        ] as const
                      ).map(([v, label]) => (
                        <button key={label} role="radio" aria-checked={excerpts === v} className={excerpts === v ? "actif" : ""} onClick={() => setExcerpts(v)}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </span>
                </>
              )}
              <span className="discret petit">
                {filtered ? `${list.length} note${list.length > 1 ? "s" : ""} · ${nRefs} réf.` : ""}
                {filtered ? (
                  <>
                    {" · "}
                    <button
                      className="lien-texte"
                      onClick={() => {
                        setText("");
                        setColors([]);
                        setChosenTags([]);
                        setAxis(null);
                        setRefs([]);
                        setWithNote(false);
                        setUntagged(false);
                        setCited("");
                        setUnfoundOnly(false);
                      }}
                    >
                      tout afficher
                    </button>
                  </>
                ) : null}
              </span>
              <span className="notes-exports">
                <a className="bouton petit" href="#/plan" title="Ranger les notes sous les parties d'un chapitre, puis vers Word">
                  Plan
                </a>
                <button className="bouton petit" onClick={() => void copyMarkdown()} disabled={!list.length} title="Les notes affichées, en Markdown, pour un mail ou un brouillon">
                  {done === "md" ? "Copié ✓" : "Copier"}
                </button>
                <button className="bouton petit" onClick={() => void word()} disabled={!list.length} title="Les notes affichées, regroupées comme à l'écran, dans un fichier Word">
                  Word
                </button>
                {view === "tableau" ? (
                  <button
                    className="bouton petit"
                    disabled={!list.length}
                    title="La grille de synthèse (une ligne par référence, les notes de chaque case en entier), à ouvrir dans Excel"
                    onClick={() => downloadText(`grille-de-lecture-${today}.csv`, "text/csv", matrixCsv(noteMatrix(list, matrixBy, 40, names)))}
                  >
                    Excel
                  </button>
                ) : null}
              </span>
            </div>
            {list.length ? (
              <details className="notes-tri">
                <summary className="petit">{chosenTags.length === 1 ? `Étiqueter ces ${list.length} notes, renommer #${chosenTags[0]}…` : `Étiqueter ces ${list.length} notes…`}</summary>
                <form
                  className="notes-tri-corps"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newTag) void applyTags({ add: newTag }, "etiquette");
                  }}
                >
                  <input value={tagText} list="etiquettes-tri" placeholder="Une étiquette" aria-label="Étiquette à ajouter, retirer ou donner" onChange={(e) => setTagText(e.target.value)} />
                  <datalist id="etiquettes-tri">
                    {tags.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                  <button className="bouton petit" type="submit" disabled={!newTag} title={`Ajouter l'étiquette aux ${list.length} notes affichées`}>
                    Ajouter aux {list.length}
                  </button>
                  <button className="bouton petit" type="button" disabled={!newTag || !list.some((n) => n.a.tags.includes(newTag))} onClick={() => void applyTags({ remove: newTag }, "etiquette")}>
                    Retirer des {list.length}
                  </button>
                  {chosenTags.length === 1 ? (
                    <button
                      className="bouton petit"
                      type="button"
                      disabled={!newTag || newTag === chosenTags[0]}
                      title="Partout dans la bibliothèque ; si l'étiquette existe déjà, les deux sont réunies"
                      onClick={() => void applyTags({ rename: chosenTags[0]!, to: newTag }, "etiquette")}
                    >
                      {tags.includes(newTag) && newTag !== chosenTags[0] ? `Fusionner #${chosenTags[0]} dans #${newTag}` : `Renommer #${chosenTags[0]}`}
                    </button>
                  ) : null}
                  {done === "etiquette" ? <span className="discret petit">Fait ✓</span> : null}
                </form>
              </details>
            ) : null}
          </section>

          {list.length === 0 && view !== "trier" ? <p className="discret">Aucune note ne correspond.</p> : null}

          {view === "carte" && list.length ? (
            <TagMap
              notes={filterNotes(all, { ...filter, tags: [] })}
              onPick={(t) => {
                setChosenTags([t]);
                setView("liste");
              }}
            />
          ) : null}

          {view === "trier" && queue ? (
            <NotesTriage queue={queue} all={all} names={names} tagSuggestions={tags} onChange={change} onClose={() => setView("liste")} onTable={() => setView("tableau")} />
          ) : null}

          {view === "tableau" && list.length ? (
            <Matrix
              m={noteMatrix(list, matrixBy, excerpts ? 8 : 14, names)}
              by={matrixBy}
              excerpts={excerpts}
              onPick={(refId, key) => {
                if (refId) setRefs([refId]);
                if (key) {
                  if (matrixBy === "couleur") setColors([key as Color]);
                  else setChosenTags([key]);
                }
                setView("liste");
                setBy(refId ? "reference" : by);
              }}
            />
          ) : null}

          {view === "liste" &&
            visible.map(({ g, notes }) => {
              const ref = by === "reference" ? byId.get(g.key) : undefined;
              return (
                <section key={g.key || "-"} className="notes-groupe">
                  <header className="notes-groupe-tete">
                    {by === "reference" ? (
                      <>
                        <h2>
                          <a href={`#/lectures/${g.key}`}>{g.label}</a> <span className="discret petit">{g.notes.length}</span>
                        </h2>
                        {ref?.titre ? <p className="discret petit titre-ref">{ref.titre}</p> : null}
                        <p className="notes-groupe-outils">
                          <a className="lien-texte" href={`#/lire/${g.key}`}>
                            Ouvrir le PDF
                          </a>
                          <button className="lien-texte" onClick={() => void fillFiche(g.key, g.notes)} title={`Chaque couleur va dans sa rubrique : ${ficheMapping(colorNames(ws))}`}>
                            {done === `fiche-${g.key}` ? "Fiche remplie ✓" : "Remplir la fiche de lecture"}
                          </button>
                        </p>
                      </>
                    ) : (
                      <h2>
                        {by === "etiquette" && g.key ? `#${g.label}` : by === "date" ? mediumDay(g.key) : g.label} <span className="discret petit">{g.notes.length}</span>
                      </h2>
                    )}
                  </header>
                  <div className="annotations">
                    {notes.map((n) => {
                      const key = `${g.key}:${n.refId}:${n.a.id}`;
                      const cle = noteKey(n.refId, n.a.id);
                      const sheet = onDesk.findIndex((x) => x.key === cle);
                      const r = n.ref;
                      return (
                        <div key={key} data-cle={cle} className={`note-ligne${sheet >= 0 ? " au-pupitre" : ""}${cle === focusedKey ? " focus" : ""}`}>
                          {sheet >= 0 && onDesk.length > 1 ? (
                            <span className="note-feuillet" title="Sur le pupitre">
                              {sheet + 1}
                            </span>
                          ) : null}
                          <AnnotationCard
                            a={n.a}
                            inHypotheses={evidenceIndex(ws).get(noteKey(n.refId, n.a.id))}
                            inPlan={(inPlan.get(noteKey(n.refId, n.a.id)) ?? []).map((s) => planNumbers.get(s)).join(", ")}
                            selected={selected === key}
                            unfound={unfound.has(cle) ? reasonText(unfound.get(cle)!.reason) : undefined}
                            tagSuggestions={tags}
                            names={names}
                            suggested={selected === key ? suggestTags(n.a, n.refId, all) : undefined}
                            source={by === "reference" ? undefined : { label: r ? `${r.cle || n.refId} — ${r.titre}` : n.refId, href: `#/lectures/${n.refId}` }}
                            onSelect={() => {
                              setSelected(selected === key ? null : key);
                              if (docked && selected !== key) pupitre.show(cle);
                            }}
                            onGoTo={() => pupitre.show(cle)}
                            onChange={(p) => change(n, p)}
                            onRemove={undefined}
                          />
                          {(unfoundOnly || selected === key) && unfound.has(cle) ? (
                            <UnfoundActions refId={n.refId} a={n.a} reason={unfound.get(cle)!.reason} from="notes" />
                          ) : unfoundOnly && listed.has(cle) ? (
                            <p className="introuvable-fait petit">✓ Plus parmi les introuvables</p>
                          ) : null}
                          {selected === key ? (
                            <p className="notes-actions">
                              <button className="bouton petit" onClick={() => pupitre.show(cle)} title="La note dans sa page du PDF, sans quitter la liste ; « Comparer » en garde plusieurs côte à côte">
                                <Icon name="pupitre" size={15} /> Dans sa page
                              </button>
                              <a className="bouton petit discret" href={`#/lire/${n.refId}?note=${n.a.id}&depuis=notes`} title="Ouvrir le lecteur à ce passage (surligner, annoter)">
                                Lecteur
                              </a>
                              <button className="bouton petit" onClick={() => setParagraph({ ref: n.refId, text: paragraphFromNote(n.refId, n.a), theme: n.a.tags[0] ?? "" })}>
                                → Paragraphe d'état de l'art
                              </button>
                              <button
                                className="bouton petit discret"
                                onClick={() => {
                                  const c = quoteCitation(n.a.quote, n.a.page, r ?? null, n.refId, n.a.note);
                                  void copyRich(c.text, c.html);
                                  flash(key);
                                }}
                              >
                                {done === key ? "Copié ✓" : "Copier"}
                              </button>
                              <PlanPicker refId={n.refId} id={n.a.id} />
                              <EvidencePicker cible={noteKey(n.refId, n.a.id)} />
                            </p>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          {view === "liste" && list.length > shownUpTo ? (
            <button className="bouton" onClick={() => setLimit(shownUpTo + PAGE)}>
              Afficher {Math.min(PAGE, list.length - shownUpTo)} de plus ({list.length - shownUpTo} restantes)
            </button>
          ) : null}
        </>
      )}
      {paragraph ? <ParagraphEditor reference={paragraph.ref} initialText={paragraph.text} initialTheme={paragraph.theme} onClose={() => setParagraph(null)} /> : null}
    </div>
    </div>
  );
}

/** The literature matrix: a click on a cell shows its notes. */
function Matrix({ m, by, excerpts, onPick }: { m: ReturnType<typeof noteMatrix>; by: "etiquette" | "couleur"; excerpts: boolean; onPick(refId: string | null, key: string | null): void }) {
  if (!m.cols.length) return <p className="discret">Aucune étiquette sur ces notes : ajoute-en dans le lecteur, ou d'un coup avec « Étiqueter ces notes ».</p>;
  const max = Math.max(1, ...m.rows.flatMap((r) => r.cells));
  return (
    <div className="matrice-cadre">
      <p className="discret petit matrice-legende">
        {m.rows.length} référence{m.rows.length > 1 ? "s" : ""} × {m.cols.length} {by === "couleur" ? "couleurs" : "étiquettes les plus utilisées"} —{" "}
        {excerpts ? "les passages et tes remarques ; un passage ouvre le PDF à cet endroit" : "nombre de notes"} ; une case vide est un trou.
      </p>
      <table className={excerpts ? "matrice extraits" : "matrice"} aria-label="Notes par référence et par étiquette">
        <thead>
          <tr>
            <th scope="col">Référence</th>
            {m.cols.map((c) => (
              <th key={c.key} scope="col">
                <button className="lien-texte" onClick={() => onPick(null, c.key)} title={`Les ${c.total} notes ${by === "couleur" ? `« ${c.label} »` : `#${c.label}`}`}>
                  {by === "couleur" ? <span className="teinte fixe" style={{ "--c": COLORS.find(([x]) => x === c.key)?.[2] } as CSSProperties} /> : "#"}
                  {c.label}
                </button>
              </th>
            ))}
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {m.rows.map((r) => (
            <tr key={r.refId}>
              <th scope="row">
                <a href={`#/lectures/${r.refId}`} title={r.title}>
                  {r.label}
                </a>
              </th>
              {r.cells.map((n, i) => (
                <td key={m.cols[i]!.key}>
                  {n && excerpts ? (
                    <ul className="extraits-case">
                      {r.notes[i]!.slice(0, 3).map((x) => (
                        <li key={x.a.id} style={{ "--c": COLORS.find(([c]) => c === x.a.color)?.[2] } as CSSProperties}>
                          <a
                            href={`#/lire/${r.refId}?note=${x.a.id}`}
                            onClick={(e) => {
                              if (e.ctrlKey || e.metaKey || e.shiftKey) return;
                              e.preventDefault();
                              pupitre.show(noteKey(r.refId, x.a.id));
                            }}
                          >
                            {noteExcerpt(x.a, 140)}
                          </a>
                        </li>
                      ))}
                      {n > 3 ? (
                        <li className="extraits-plus">
                          <button className="lien-texte" onClick={() => onPick(r.refId, m.cols[i]!.key)}>
                            + {n - 3} autre{n - 3 > 1 ? "s" : ""}
                          </button>
                        </li>
                      ) : null}
                    </ul>
                  ) : n ? (
                    <button
                      className="case-matrice"
                      style={{ "--f": String(0.15 + (0.85 * n) / max) } as CSSProperties}
                      onClick={() => onPick(r.refId, m.cols[i]!.key)}
                      aria-label={`${r.label}, ${m.cols[i]!.label} : ${n} note${n > 1 ? "s" : ""}`}
                    >
                      {n}
                    </button>
                  ) : (
                    <span className="case-vide" aria-label="aucune">
                      ·
                    </span>
                  )}
                </td>
              ))}
              <td>
                <button className="lien-texte" onClick={() => onPick(r.refId, null)}>
                  {r.total}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
