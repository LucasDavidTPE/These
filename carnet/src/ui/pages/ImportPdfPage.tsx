import { useRef, useState } from "react";
import { PDF_ROOT, checkedAtFirst, importWrites, matchPdfs, metaFromPdf, pdfField, withCrossref, type FoundReference, type ImportRow, type Match, type Origin } from "../../core/biblio/pdfImport";
import { PRIORITIES, STATUSES, citation } from "../../core/library";
import { library } from "../../core/views";
import { crossrefLookup } from "../../platform/crossref";
import { folderBlocker, folderSupported, openFile, pickFolder, placeInEspace } from "../../platform/folder";
import { listPdfs, readFacts, type FoundFile } from "../../platform/pdfScan";
import { useWs } from "../context";
import { Icon } from "../components/Icon";

type Tab = "relier" | "nouvelle" | "relie" | "doublon" | "illisible";
const TABS: [Tab, string][] = [
  ["nouvelle", "Nouvelles"],
  ["relier", "À relier"],
  ["relie", "Déjà reliés"],
  ["doublon", "Doublons"],
  ["illisible", "Illisibles"],
];
const tabOf = (r: ImportRow): Tab => (r.error ? "illisible" : r.match.kind);
const REASON = { nom: "même nom de fichier", DOI: "même DOI", clé: "sa clé est dans le nom", titre: "même titre" } as const;
const ORIGIN: Record<Origin, string> = { pdf: "propriétés du PDF", texte: "lu sur la première page", nom: "tiré du nom du fichier", crossref: "Crossref" };

/** Lectures → Importer des PDF: a folder of the PC walked, each PDF linked to its reference or offered as a new one. */
export function ImportPdfPage() {
  const ws = useWs();
  const blocker = folderSupported() ? null : folderBlocker();
  const { refs } = library(ws);
  const [folder, setFolder] = useState<{ name: string; place: string | null } | null>(null);
  const [files, setFiles] = useState<Map<string, FoundFile>>(new Map());
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [busy, setBusy] = useState<{ what: string; done: number; total: number; current: string } | null>(null);
  const [tab, setTab] = useState<Tab>("nouvelle");
  const [priorite, setPriorite] = useState<string>("Important");
  const [statut, setStatut] = useState<string>("À lire");
  const [done, setDone] = useState<string | null>(null);
  const stop = useRef<AbortController | null>(null);

  const rematch = (list: ImportRow[]): ImportRow[] => {
    const m = matchPdfs(list, refs);
    return list.map((r, i) => {
      const match = r.error ? r.match : m[i]!;
      const same = JSON.stringify(match) === JSON.stringify(r.match);
      return { ...r, match, checked: same ? r.checked : checkedAtFirst(match) };
    });
  };

  const scan = async () => {
    setDone(null);
    const h = await pickFolder(PDF_ROOT, "read");
    if (!h) return;
    const place = await placeInEspace(h);
    setFolder({ name: h.name, place });
    const ctl = new AbortController();
    stop.current = ctl;
    setBusy({ what: "Recherche des PDF", done: 0, total: 0, current: "" });
    try {
      const found = await listPdfs(h, (p) => setBusy({ what: "Recherche des PDF", done: 0, total: 0, current: p || h.name }));
      setFiles(new Map(found.map((f) => [f.path, f])));
      // First without reading: what the file names already settle is not opened.
      let list: ImportRow[] = found.map((f) => ({ path: f.path, field: pdfField(f.path, place), meta: null, match: { kind: "nouvelle" }, checked: false }));
      const first = matchPdfs(list, refs);
      list = list.map((r, i) => ({ ...r, match: first[i]! }));
      const toRead = list.filter((r) => r.match.kind === "nouvelle");
      for (let i = 0; i < toRead.length && !ctl.signal.aborted; i++) {
        const r = toRead[i]!;
        setBusy({ what: "Lecture des PDF", done: i, total: toRead.length, current: r.path });
        try {
          r.meta = metaFromPdf(await readFacts(await handleOf(found, r.path).getFile(), r.path));
        } catch (e) {
          r.error = e instanceof Error && /password/i.test(e.message) ? "protégé par un mot de passe" : "pas un PDF lisible";
        }
      }
      const out = rematch(list.map((r) => ({ ...r, checked: false })));
      setRows(out.map((r) => ({ ...r, checked: !r.error && checkedAtFirst(r.match) })));
      setTab(out.some((r) => tabOf(r) === "nouvelle") ? "nouvelle" : out.some((r) => tabOf(r) === "relier") ? "relier" : "relie");
    } finally {
      setBusy(null);
      stop.current = null;
    }
  };

  const crossref = async () => {
    if (!rows) return;
    const ctl = new AbortController();
    stop.current = ctl;
    const todo = rows.map((r, i) => [r, i] as const).filter(([r]) => r.match.kind === "nouvelle" && r.checked && r.meta && r.crossref !== "ok");
    const next = [...rows];
    try {
      for (let k = 0; k < todo.length && !ctl.signal.aborted; k++) {
        const [r, i] = todo[k]!;
        setBusy({ what: "Crossref", done: k, total: todo.length, current: r.meta!.titre || r.path });
        try {
          const c = await crossrefLookup(r.meta!, ctl.signal);
          next[i] = { ...next[i]!, meta: c ? withCrossref(next[i]!.meta!, c) : next[i]!.meta, crossref: c ? "ok" : "rien" };
        } catch {
          if (ctl.signal.aborted) break;
          next[i] = { ...next[i]!, crossref: "erreur" };
        }
        setRows([...next]);
        // Politely: one question at a time.
        await new Promise((d) => setTimeout(d, 120));
      }
      // A DOI found by Crossref may be one of the library's.
      setRows(rematch(next));
    } finally {
      setBusy(null);
      stop.current = null;
    }
  };

  const save = async () => {
    if (!rows) return;
    const { writes, linked, added } = importWrites(rows, refs, (p) => ws.read(p), { priorite, statut });
    if (!writes.length) return;
    await ws.writeMany(writes);
    setDone(
      [
        linked ? `${linked} référence${linked > 1 ? "s" : ""} reliée${linked > 1 ? "s" : ""} à son PDF` : "",
        added.length ? `${added.length} référence${added.length > 1 ? "s" : ""} ajoutée${added.length > 1 ? "s" : ""} (${added[0]}${added.length > 1 ? ` à ${added.at(-1)}` : ""})` : "",
      ]
        .filter(Boolean)
        .join(", ") + ".",
    );
    setRows(null);
  };

  const patch = (path: string, p: Partial<ImportRow>) => setRows((rs) => rs && rs.map((r) => (r.path === path ? { ...r, ...p } : r)));
  const edit = (r: ImportRow, f: Partial<FoundReference>) =>
    patch(r.path, {
      meta: {
        ...(r.meta ?? metaFromPdf({ path: r.path, info: {}, xmp: {}, lines: [], text: "" })),
        ...f,
        origine: { ...r.meta?.origine, ...Object.fromEntries(Object.keys(f).map((k) => [k, undefined])) },
      },
    });
  const open = async (path: string) => {
    const f = files.get(path);
    if (f) openFile(await f.handle.getFile());
  };

  const counts = new Map<Tab, number>();
  for (const r of rows ?? []) counts.set(tabOf(r), (counts.get(tabOf(r)) ?? 0) + 1);
  const shown = (rows ?? []).filter((r) => tabOf(r) === tab);
  const nLink = (rows ?? []).filter((r) => r.checked && r.match.kind === "relier").length;
  const nNew = (rows ?? []).filter((r) => r.checked && r.match.kind === "nouvelle").length;
  const toCheck = (rows ?? []).filter((r) => r.match.kind === "nouvelle" && r.checked && r.meta && r.crossref !== "ok").length;
  const refLabel = (id: string) => {
    const r = refs.find((x) => x.id === id);
    return r ? `${citation(r) || id} — ${r.titre}` : id;
  };
  const setAll = (on: boolean) => setRows((rs) => rs && rs.map((r) => (tabOf(r) === tab && (r.match.kind === "relier" || r.match.kind === "nouvelle") ? { ...r, checked: on } : r)));

  return (
    <div className="page import-pdf">
      <a href="#/lectures" className="retour">
        <Icon name="gauche" size={16} /> Lectures
      </a>
      <header className="page-tete">
        <div className="page-titre">
          <h1>Importer des PDF</h1>
          <p className="discret">Tes PDF restent dans OneDrive : le Carnet les relie à tes références, pour les ouvrir d'un clic.</p>
        </div>
      </header>

      {!folderSupported() && blocker ? (
        <section className="carte">
          <p>
            <strong>{blocker.title}</strong> {blocker.text}
          </p>
          <p className="petit discret">Ici, un PDF s'ouvre quand même un par un : ouvre une référence puis « Lire et annoter » → « Choisir le PDF… ». L'appareil garde ensuite sa copie.</p>
        </section>
      ) : null}

      {folderSupported() && !rows && !busy ? (
        <section className="carte import-debut">
          <h2>Choisir le dossier de tes PDF</h2>
          <p>
            Par exemple <code>Espace/bibliotheque/pdf</code>, ou ton dossier d'articles dans OneDrive. Les sous-dossiers sont parcourus. Les PDF sont lus sur ce PC : rien n'est envoyé.
          </p>
          <ol className="petit import-etapes">
            <li>Chaque PDF est rapproché d'une référence de ta bibliothèque : nom du fichier, clé (« Olard2003 »), DOI ou titre.</li>
            <li>Les autres deviennent de nouvelles références, remplies avec ce que dit le PDF (titre, auteurs, année, DOI) ; Crossref complète si tu le demandes.</li>
            <li>Tu vérifies, tu coches, et tout s'enregistre d'un coup. Ensuite « Ouvrir le PDF » et « Lire et annoter » le trouvent tout seuls.</li>
          </ol>
          {done ? (
            <p className="succes">
              {done} <a href="#/lectures?etagere=toutes">Voir dans Lectures</a>. Sur l'autre PC : Réglages → Fichiers sur ce PC → dossier « {PDF_ROOT} », le même dossier OneDrive.
            </p>
          ) : null}
          <div className="actions gauche">
            <button className="bouton principal" onClick={() => void scan()}>
              Choisir le dossier…
            </button>
          </div>
        </section>
      ) : null}

      {busy ? (
        <section className="carte import-avance" aria-live="polite">
          <p>
            <strong>{busy.what}</strong>
            {busy.total ? ` : ${busy.done + 1} / ${busy.total}` : "…"}
          </p>
          <progress max={busy.total || undefined} value={busy.total ? busy.done : undefined} />
          <p className="discret petit import-courant">{busy.current}</p>
          <button className="bouton petit" onClick={() => stop.current?.abort()}>
            Arrêter
          </button>
        </section>
      ) : null}

      {rows && !busy ? (
        <>
          <section className="carte import-bilan">
            <p>
              <strong>« {folder?.name} »</strong> : {rows.length} PDF.{" "}
              {folder?.place !== null && folder?.place !== undefined ? (
                <span className="discret">Dans ton dossier « espace » : les chemins restent valables sur l'autre PC.</span>
              ) : (
                <span className="discret">Sur l'autre PC, choisis le même dossier une fois (Réglages → Fichiers sur ce PC → « {PDF_ROOT} »).</span>
              )}
            </p>
            <div className="segments import-onglets" role="tablist" aria-label="Les PDF">
              {TABS.filter(([t]) => counts.get(t) || t === "nouvelle" || t === "relier").map(([t, label]) => (
                <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "actif" : ""} onClick={() => setTab(t)}>
                  {label} <span className="compte">{counts.get(t) ?? 0}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="carte import-liste">
            {tab === "nouvelle" && shown.length ? (
              <div className="import-outils">
                <button
                  className="bouton petit"
                  disabled={!toCheck}
                  onClick={() => void crossref()}
                  title="Envoie à api.crossref.org le DOI, ou le titre, le premier auteur et l'année de chaque PDF coché ; rien d'autre"
                >
                  Compléter avec Crossref{toCheck ? ` (${toCheck})` : ""}
                </button>
                <span className="discret petit">Crossref, base publique des articles : revue, volume, pages, auteurs complets. Seuls le DOI ou le titre sont envoyés.</span>
              </div>
            ) : null}
            {(tab === "nouvelle" || tab === "relier") && shown.length ? (
              <div className="import-outils">
                <button className="lien-texte petit" onClick={() => setAll(true)}>
                  Tout cocher
                </button>
                <button className="lien-texte petit" onClick={() => setAll(false)}>
                  Tout décocher
                </button>
              </div>
            ) : null}
            {!shown.length ? <p className="discret">{tab === "nouvelle" ? "Aucun PDF hors de ta bibliothèque." : tab === "relier" ? "Rien à relier." : "Aucun."}</p> : null}
            <ul className="import-lignes">
              {shown.map((r) => (
                <li key={r.path} className={`import-ligne${r.checked ? " coche" : ""}`}>
                  {r.match.kind === "relier" || r.match.kind === "nouvelle" ? (
                    <input type="checkbox" checked={r.checked} aria-label={`Importer ${r.path}`} onChange={(e) => patch(r.path, { checked: e.target.checked })} />
                  ) : (
                    <span />
                  )}
                  <div className="import-corps">
                    <p className="import-fichier">
                      <button className="lien-texte" onClick={() => void open(r.path)} title="Ouvrir ce PDF pour vérifier">
                        {r.path}
                      </button>
                      {r.crossref === "ok" ? (
                        <span className="badge succes">Crossref ✓</span>
                      ) : r.crossref === "rien" ? (
                        <span className="badge">pas sur Crossref</span>
                      ) : r.crossref === "erreur" ? (
                        <span className="badge attention">Crossref injoignable</span>
                      ) : null}
                    </p>
                    <MatchLine r={r} refLabel={refLabel} />
                    {r.match.kind === "nouvelle" && r.meta ? <NewFields r={r} onEdit={(f) => edit(r, f)} /> : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="carte import-pied">
            {nNew ? (
              <div className="ligne">
                <label>
                  Priorité des nouvelles
                  <select value={priorite} onChange={(e) => setPriorite(e.target.value)}>
                    {PRIORITIES.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Statut
                  <select value={statut} onChange={(e) => setStatut(e.target.value)}>
                    {STATUSES.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
              </div>
            ) : null}
            <div className="actions gauche">
              <button className="bouton principal" disabled={!nLink && !nNew} onClick={() => void save()}>
                {nLink || nNew ? `Importer : ${[nLink ? `relier ${nLink} PDF` : "", nNew ? `ajouter ${nNew} référence${nNew > 1 ? "s" : ""}` : ""].filter(Boolean).join(", ")}` : "Rien de coché"}
              </button>
              <button className="bouton discret" onClick={() => setRows(null)}>
                Annuler
              </button>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}

function handleOf(found: readonly FoundFile[], path: string): FileSystemFileHandle {
  return found.find((f) => f.path === path)!.handle;
}

function MatchLine({ r, refLabel }: { r: ImportRow; refLabel(id: string): string }) {
  const m: Match = r.match;
  if (r.error) return <p className="discret petit">Illisible : {r.error}.</p>;
  if (m.kind === "relie") return <p className="petit">→ {refLabel(m.id)}</p>;
  if (m.kind === "doublon") return <p className="discret petit">Même article que « {m.of} » : ignoré.</p>;
  if (m.kind === "relier")
    return (
      <p className="petit">
        → <strong>{refLabel(m.id)}</strong> <span className="badge">{REASON[m.reason]}</span>
        {m.remplace ? <span className="discret"> · {m.reason === "nom" ? `chemin mis à jour (avant : « ${m.remplace} »)` : `remplacerait « ${m.remplace} »`}</span> : null}
      </p>
    );
  return null;
}

/** The fields of a new reference, to check: those guessed (first page, file name) are marked. */
function NewFields({ r, onEdit }: { r: ImportRow; onEdit(f: Partial<FoundReference>): void }) {
  const m = r.meta!;
  const unsure = (k: "titre" | "auteurs" | "annee" | "doi") => (m.origine[k] === "texte" || m.origine[k] === "nom" ? " incertain" : "");
  const hint = (k: "titre" | "auteurs" | "annee" | "doi") => (m.origine[k] ? ORIGIN[m.origine[k]] : undefined);
  return (
    <div className="import-champs">
      <input className={`import-titre${unsure("titre")}`} value={m.titre} placeholder="Titre" aria-label="Titre" title={hint("titre")} onChange={(e) => onEdit({ titre: e.target.value })} />
      <input className={unsure("auteurs").trim()} value={m.auteurs} placeholder="Nom, P.; Nom, P." aria-label="Auteurs" title={hint("auteurs")} onChange={(e) => onEdit({ auteurs: e.target.value })} />
      <input
        key={m.annee ?? ""}
        className={`import-annee${unsure("annee")}`}
        defaultValue={m.annee ?? ""}
        inputMode="numeric"
        placeholder="Année"
        aria-label="Année"
        title={hint("annee")}
        onBlur={(e) => {
          const y = /^\d{4}$/.test(e.target.value.trim()) ? Number(e.target.value.trim()) : null;
          if (y !== m.annee) onEdit({ annee: y });
        }}
      />
      <input className={unsure("doi").trim()} value={m.doi} placeholder="DOI" aria-label="DOI" title={hint("doi")} onChange={(e) => onEdit({ doi: e.target.value.trim() })} />
      {m.support ? <span className="discret petit import-revue">{[m.support, m.volume && `vol. ${m.volume}`, m.pages && `p. ${m.pages}`].filter(Boolean).join(", ")}</span> : null}
    </div>
  );
}
