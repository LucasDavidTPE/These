import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import {
  columnsOf,
  comparisonOf,
  comparisonPath,
  comparisons,
  firstOfEach,
  newInTheme,
  notesOf,
  notesTagged,
  patchComparison,
  type Column,
  type Comparison,
} from "../../core/annotations/comparisons";
import { libraryNotes, tagCounts, type LibraryNote } from "../../core/annotations/library";
import { colorOf } from "../../core/annotations/model";
import { hypothesisOf, research, SENS_LABEL, type Sens } from "../../core/research";
import { citation } from "../../core/library";
import { mediumDay } from "../../core/dates";
import { EvidencePicker } from "../components/Evidence";
import { Icon } from "../components/Icon";
import { LecturesNav } from "../components/LecturesNav";
import { Markdown, RichText } from "../components/Markdown";
import { KeepComparison } from "../components/pupitre/KeepComparison";
import { PassageCrop } from "../components/pupitre/PassageCrop";
import { pupitre, usePupitre, usePupitreList } from "../components/pupitre/store";
import { useMedia } from "../useMedia";
import { useToday, useWs } from "../context";
import { go } from "../router";

const keyOf = (n: LibraryNote) => `${n.refId}/${n.a.id}`;
const labelOf = (n: LibraryNote) => (n.ref ? citation(n.ref) || n.ref.cle || n.refId : n.refId);
const isNoteKey = (c: string) => /^BIB-\d{3,}\/\S+$/.test(c);

/** The first passage of each article side by side on the pupitre (the last one follows J / K). */
function putOnPupitre(columns: readonly Column[]): void {
  const keys = firstOfEach(columns);
  pupitre.put({ sheets: keys.map((key, i) => ({ key, kept: i < keys.length - 1 })), focus: Math.max(0, keys.length - 1) });
}

/**
 * Confronter : the articles on one point, one column each — a tag of the reading notes, a
 * hypothesis, or a comparison kept under a name. Without any, the choice of a theme and the
 * comparisons kept.
 */
export function ConfrontPage({ etiquette, hypothese, comparaison }: { etiquette?: string; hypothese?: string; comparaison?: string }) {
  if (comparaison) return <SavedComparison id={comparaison} />;
  if (hypothese) return <HypothesisTheme id={hypothese} />;
  if (etiquette) return <TagTheme tag={etiquette} />;
  return <ConfrontHome />;
}

function Shell({ title, subtitle, actions, children }: { title: React.ReactNode; subtitle?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="page large confronter-page">
      <header className="page-titre">
        <h1>{title}</h1>
        {subtitle ? <p className="discret">{subtitle}</p> : null}
        {actions ? <div className="confronter-actions">{actions}</div> : null}
      </header>
      <LecturesNav current="confronter" />
      {children}
    </div>
  );
}

function ConfrontHome() {
  const ws = useWs();
  const all = libraryNotes(ws);
  const kept = comparisons(ws);
  const { hypotheses, numbers } = research(ws);
  // Tags that several articles share first: those are the ones worth confronting.
  const tags = tagCounts(all)
    .map(([t, n]) => ({ t, n, articles: new Set(notesTagged(all, t).map((x) => x.refId)).size }))
    .sort((a, b) => b.articles - a.articles || b.n - a.n || a.t.localeCompare(b.t, "fr"));
  const withNotes = hypotheses.filter((h) => h.pieces.some((p) => isNoteKey(p.cible)));
  return (
    <Shell title="Confronter" subtitle="Les articles sur un même point, une colonne chacun : leurs passages dans leurs pages, d'un coup d'œil.">
      <section className="carte">
        <h2>Tes comparaisons</h2>
        {kept.length ? (
          <ul className="liste confronter-gardees">
            {kept.map((c) => (
              <li key={c.id}>
                <a className="liste-ligne" href={`#/confronter?comparaison=${c.id}`}>
                  <span className="liste-titre">{c.titre || c.id}</span>
                  <span className="discret petit">
                    {c.notes.length} passage{c.notes.length > 1 ? "s" : ""} · {c.theme.etiquette ? `#${c.theme.etiquette} · ` : ""}
                    {c.modifiee || c.creee ? mediumDay(c.modifiee || c.creee) : ""}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="discret">
            Aucune pour l'instant. Choisis une étiquette ci-dessous, ou mets deux pages côte à côte au pupitre, puis <strong>Garder</strong> : la comparaison est retrouvée sur tous tes
            appareils et se cite avec <code>[[CMP-…]]</code>.
          </p>
        )}
      </section>
      <section className="carte">
        <h2>Par étiquette</h2>
        {tags.length ? (
          <div className="puces-filtre" role="list">
            {tags.map(({ t, n, articles }) => (
              <a key={t} role="listitem" className={`puce-filtre${articles > 1 ? " forte" : ""}`} href={`#/confronter?etiquette=${encodeURIComponent(t)}`}>
                #{t}{" "}
                <span className="discret">
                  {articles} article{articles > 1 ? "s" : ""} · {n}
                </span>
              </a>
            ))}
          </div>
        ) : (
          <p className="discret">Donne des étiquettes à tes notes de lecture (#protocole, #échelle…) : chacune devient un thème à confronter.</p>
        )}
      </section>
      {withNotes.length ? (
        <section className="carte">
          <h2>Par hypothèse</h2>
          <ul className="liste">
            {withNotes.map((h) => (
              <li key={h.id}>
                <a className="liste-ligne" href={`#/confronter?hypothese=${h.id}`}>
                  <span className="liste-titre">
                    {numbers.get(h.id)} · <RichText text={h.enonce} />
                  </span>
                  <span className="discret petit">{h.pieces.filter((p) => isNoteKey(p.cible)).length} passages</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </Shell>
  );
}

function TagTheme({ tag }: { tag: string }) {
  const ws = useWs();
  const notes = notesTagged(libraryNotes(ws), tag);
  const [keep, setKeep] = useState(false);
  const columns = columnsOf(notes, labelOf);
  return (
    <Shell
      title={`#${tag}`}
      subtitle={notes.length ? `${notes.length} passage${notes.length > 1 ? "s" : ""} de ${columns.length} article${columns.length > 1 ? "s" : ""}, les plus anciens à gauche.` : undefined}
      actions={
        notes.length ? (
          <>
            <a className="bouton petit" href={`#/notes?etiquette=${encodeURIComponent(tag)}`}>
              Dans Notes de lecture
            </a>
            <PupitreButton columns={columns} />
            <button className="bouton principal petit" onClick={() => setKeep(true)}>
              Garder
            </button>
          </>
        ) : null
      }
    >
      {keep ? <KeepComparison notes={columns.flatMap((c) => c.notes.map(keyOf))} theme={{ etiquette: tag }} themeLabel={tag} onClose={() => setKeep(false)} /> : null}
      {notes.length ? (
        <Columns columns={columns} />
      ) : (
        <section className="carte">
          <p>
            Aucune note n'a l'étiquette <strong>#{tag}</strong>. <a href="#/confronter">Choisir une autre étiquette</a>.
          </p>
        </section>
      )}
    </Shell>
  );
}

function HypothesisTheme({ id }: { id: string }) {
  const ws = useWs();
  const h = hypothesisOf(ws, id);
  const { numbers } = research(ws);
  const [keep, setKeep] = useState(false);
  const pieces = (h?.pieces ?? []).filter((p) => isNoteKey(p.cible));
  const sens = new Map(pieces.map((p) => [p.cible, p.sens]));
  const notes = notesOf(libraryNotes(ws), pieces.map((p) => p.cible));
  const columns = columnsOf(notes, labelOf);
  if (!h)
    return (
      <Shell title="Hypothèse introuvable">
        <p>
          <a href="#/questions">Questions de recherche</a>
        </p>
      </Shell>
    );
  const number = numbers.get(h.id) ?? "";
  return (
    <Shell
      title={
        <>
          {number} · <RichText text={h.enonce} />
        </>
      }
      subtitle={`${notes.length} passage${notes.length > 1 ? "s" : ""} versé${notes.length > 1 ? "s" : ""} au dossier, de ${columns.length} article${columns.length > 1 ? "s" : ""}.`}
      actions={
        <>
          <a className="bouton petit" href={`#/questions/${h.id}`}>
            L'hypothèse
          </a>
          {notes.length ? <PupitreButton columns={columns} /> : null}
          {notes.length ? (
            <button className="bouton principal petit" onClick={() => setKeep(true)}>
              Garder
            </button>
          ) : null}
        </>
      }
    >
      {keep ? <KeepComparison notes={columns.flatMap((c) => c.notes.map(keyOf))} theme={{ hypothese: h.id }} themeLabel={number} onClose={() => setKeep(false)} /> : null}
      {notes.length ? (
        <Columns columns={columns} sens={sens} />
      ) : (
        <section className="carte">
          <p>Aucune note de lecture parmi ses pièces : verse des passages à l'hypothèse (« → Hypothèse » sous une note).</p>
        </section>
      )}
    </Shell>
  );
}

function SavedComparison({ id }: { id: string }) {
  const ws = useWs();
  const today = useToday();
  const c = comparisonOf(ws, id);
  const all = libraryNotes(ws);
  const [writing, setWriting] = useState(false);
  if (!c)
    return (
      <Shell title="Comparaison introuvable">
        <section className="carte">
          <p>
            Elle a peut-être été retirée (elle reste dans l'historique du dépôt). <a href="#/confronter">Tes comparaisons</a>
          </p>
        </section>
      </Shell>
    );
  const write = (patch: Partial<Omit<Comparison, "id">>) => ws.write(comparisonPath(c.id), patchComparison(c.id, ws.read(comparisonPath(c.id)), { ...patch, modifiee: today }));
  const notes = notesOf(all, c.notes);
  const columns = columnsOf(notes, labelOf);
  const fresh = c.theme.etiquette ? newInTheme(c, notesTagged(all, c.theme.etiquette)) : [];
  const gone = c.notes.length - notes.length;
  const hyp = c.theme.hypothese ? hypothesisOf(ws, c.theme.hypothese) : undefined;
  return (
    <Shell
      title={c.titre || c.id}
      subtitle={`${notes.length} passage${notes.length > 1 ? "s" : ""} de ${columns.length} article${columns.length > 1 ? "s" : ""}${c.theme.etiquette ? ` · #${c.theme.etiquette}` : ""}${hyp ? ` · ${research(ws).numbers.get(hyp.id) ?? ""}` : ""} · à citer avec [[${c.id}]]`}
      actions={
        <>
          {notes.length ? <PupitreButton columns={columns} /> : null}
          <EvidencePicker cible={c.id} />
          <button
            className="bouton petit"
            onClick={() => {
              const t = prompt("Nom de la comparaison", c.titre);
              if (t?.trim()) void write({ titre: t.trim() });
            }}
          >
            Renommer
          </button>
          <button
            className="bouton petit discret"
            onClick={() => {
              if (confirm(`Retirer « ${c.titre || c.id} » ? Les notes de lecture ne changent pas ; la comparaison reste dans l'historique du dépôt.`)) void ws.remove(comparisonPath(c.id)).then(() => go("#/confronter"));
            }}
          >
            <Icon name="poubelle" size={15} /> Retirer
          </button>
        </>
      }
    >
      {fresh.length ? (
        <p className="carte confronter-nouveaux">
          {fresh.length} passage{fresh.length > 1 ? "s" : ""} #{c.theme.etiquette} depuis :{" "}
          {fresh
            .slice(0, 3)
            .map((n) => `${labelOf(n)}, p. ${n.a.page}`)
            .join(" · ")}
          {fresh.length > 3 ? "…" : ""}{" "}
          <button className="bouton petit" onClick={() => void write({ notes: [...c.notes, ...fresh.map(keyOf)] })}>
            Ajouter
          </button>
        </p>
      ) : null}
      {gone > 0 ? (
        <p className="discret petit">
          {gone} passage{gone > 1 ? "s" : ""} retiré{gone > 1 ? "s" : ""} de tes notes depuis.
        </p>
      ) : null}
      <section className="carte confronter-retenu">
        <div className="confronter-retenu-tete">
          <h2>Ce que j'en retiens</h2>
          {!writing ? (
            <button className="bouton petit" onClick={() => setWriting(true)}>
              <Icon name="crayon" size={14} /> {c.retenu.trim() ? "Modifier" : "Écrire"}
            </button>
          ) : null}
        </div>
        {writing ? (
          <Retenu
            text={c.retenu}
            onDone={(t) => {
              setWriting(false);
              if (t !== null && t !== c.retenu) void write({ retenu: t });
            }}
          />
        ) : c.retenu.trim() ? (
          <Markdown text={c.retenu} />
        ) : (
          <p className="discret">La conclusion de la comparaison, en une ou deux phrases : elle se retrouve dans l'aperçu de [[{c.id}]] et sur l'hypothèse à laquelle tu la verses.</p>
        )}
      </section>
      {notes.length ? (
        <Columns
          columns={columns}
          onRemove={(n) => {
            if (confirm(`Retirer ce passage (${labelOf(n)}, p. ${n.a.page}) de la comparaison ? La note de lecture reste.`)) void write({ notes: c.notes.filter((k) => k !== keyOf(n)) });
          }}
        />
      ) : (
        <section className="carte">
          <p className="discret">Plus aucun passage dans cette comparaison.</p>
        </section>
      )}
    </Shell>
  );
}

function Retenu({ text, onDone }: { text: string; onDone: (text: string | null) => void }) {
  const [v, setV] = useState(text);
  return (
    <div className="formulaire">
      <textarea
        autoFocus
        rows={4}
        value={v}
        aria-label="Ce que j'en retiens"
        placeholder="Martin et Bernard ne mesurent pas la même chose : …"
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            onDone(v.trim());
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            onDone(null);
          }
        }}
      />
      <div className="paragraphe-edition-pied">
        <span className="discret petit">Ctrl+Entrée : enregistrer · Échap : annuler</span>
        <span className="espace" />
        <button className="bouton petit" onClick={() => onDone(null)}>
          Annuler
        </button>
        <button className="bouton principal petit" onClick={() => onDone(v.trim())}>
          Enregistrer
        </button>
      </div>
    </div>
  );
}

function PupitreButton({ columns }: { columns: readonly Column[] }) {
  const n = Math.min(3, columns.length);
  return (
    <button className="bouton petit" onClick={() => putOnPupitre(columns)} title="Le premier passage de chaque article côte à côte dans sa page (trois au plus) ; J et K passent aux suivants">
      <Icon name="pupitre" size={15} /> Au pupitre{n > 1 ? ` (${n} pages)` : ""}
    </button>
  );
}

/** One column per article; a passage opens in its page on the pupitre. */
function Columns({ columns, sens, onRemove }: { columns: readonly Column[]; sens?: ReadonlyMap<string, Sens>; onRemove?: (n: LibraryNote) => void }) {
  const desk = usePupitre();
  const phone = !useMedia("(min-width: 700px)");
  const sequence = columns.flatMap((c) => c.notes.map(keyOf));
  usePupitreList("confronter", sequence, "les passages confrontés");
  const shownKey = desk.open === "confronter" ? desk.p.sheets[desk.p.focus]?.key : undefined;
  // The pages drawn as wide as a passage card (measured: columns share the width of the page).
  const box = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState(0);
  useLayoutEffect(() => {
    const el = box.current?.querySelector(".confronter-ouvrir");
    if (!el) return;
    const read = () => setMeasured(Math.round(el.getBoundingClientRect().width / 20) * 20);
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, [columns.length, phone]);
  const width = Math.max(260, Math.min(phone ? 380 : 560, measured || 300));
  return (
    <div className="confronter-colonnes" ref={box} style={{ "--colonnes": columns.length } as CSSProperties} role="list" aria-label="Une colonne par article">
      {columns.map((c) => (
        <section key={c.refId} className="confronter-colonne" role="listitem" aria-label={c.label}>
          <header className="confronter-colonne-tete">
            <a href={`#/lectures/${c.refId}`} className="confronter-article">
              {c.label}
            </a>
            <span className="discret petit">
              {c.notes.length} passage{c.notes.length > 1 ? "s" : ""}
            </span>
          </header>
          {c.notes.map((n) => (
            <Passage key={n.a.id} n={n} width={width} sens={sens?.get(keyOf(n))} shown={shownKey === keyOf(n)} onRemove={onRemove} />
          ))}
        </section>
      ))}
    </div>
  );
}

function Passage({ n, width, sens, shown, onRemove }: { n: LibraryNote; width: number; sens?: Sens; shown: boolean; onRemove?: (n: LibraryNote) => void }) {
  const [drawn, setDrawn] = useState<"attente" | "oui" | "non">("attente");
  const key = keyOf(n);
  const open = (e: React.MouseEvent) => {
    if (e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    pupitre.show(key);
  };
  return (
    <article className={`confronter-passage${shown ? " au-pupitre" : ""}`} style={{ "--c": colorOf(n.a.color)[2] } as CSSProperties} data-cle={key}>
      <a className="confronter-ouvrir" href={`#/lire/${n.refId}?note=${n.a.id}&depuis=confronter`} onClick={open} title="Dans sa page au pupitre (Ctrl+clic : le lecteur)">
        <span className="confronter-numero">
          p. {n.a.page}
          {sens ? <span className="confronter-sens" data-sens={sens}>{SENS_LABEL[sens]}</span> : null}
        </span>
        <span className={`apercu-page-cadre ${drawn}`}>
          <PassageCrop n={n} width={width} onDrawn={setDrawn} />
        </span>
        {drawn !== "oui" && n.a.quote ? <span className="confronter-citation">« {n.a.quote} »</span> : null}
      </a>
      {n.a.note.trim() ? (
        <div className="confronter-note">
          <Markdown text={n.a.note} />
        </div>
      ) : null}
      {n.a.tags.length || onRemove ? (
        <footer className="confronter-pied">
          {n.a.tags.map((t) => (
            <a key={t} className="etiquette" href={`#/confronter?etiquette=${encodeURIComponent(t)}`}>
              {t}
            </a>
          ))}
          <span className="espace" />
          {onRemove ? (
            <button className="icone petit" onClick={() => onRemove(n)} aria-label="Retirer de la comparaison" title="Retirer de la comparaison (la note de lecture reste)">
              <Icon name="fermer" size={14} />
            </button>
          ) : null}
        </footer>
      ) : null}
    </article>
  );
}
