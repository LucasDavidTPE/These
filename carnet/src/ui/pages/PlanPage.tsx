import { RichText } from "../components/Markdown";
import { useEffect, useState, type CSSProperties, type DragEvent } from "react";
import { filterNotes, libraryNotes, libraryTags, quoteSource, type LibraryNote } from "../../core/annotations/library";
import { colorOf } from "../../core/annotations/model";
import {
  PLAN_PATH,
  addSection,
  keyOfNote,
  moveNote,
  moveSection,
  numbering,
  parsePlan,
  placeNote,
  placements,
  planBlocks,
  readingFor,
  planFromTags,
  planFromText,
  planJson,
  planMarkdown,
  removeSection,
  unplaceNote,
  updateSection,
  type Level,
  type Plan,
  type PlanSection,
} from "../../core/annotations/plan";
import { mediumDay } from "../../core/dates";
import { referenceLabel, type Reference } from "../../core/library";
import { library } from "../../core/views";
import { copyRich } from "../../platform/clipboard";
import { LecturesNav } from "../components/LecturesNav";
import { useConfirm } from "../components/Deletion";
import { downloadBytes, downloadText } from "../../platform/download";
import { useToday, useWs } from "../context";
import { Dialog } from "../components/Dialog";
import { pupitre, usePupitre, usePupitreList } from "../components/pupitre/store";

const DRAG = "application/x-carnet-note";
type Drag = { key: string; from: string | null };

const readDrag = (e: DragEvent): Drag | null => {
  try {
    return JSON.parse(e.dataTransfer.getData(DRAG)) as Drag;
  } catch {
    return null;
  }
};

/**
 * The writing plan: the outline of a chapter, with the reading notes placed under its sections in
 * the order of the text. Notes are added from the panel (a click puts one in the chosen section, or a
 * drag on a PC), moved, reordered; the whole goes to Word as the skeleton of the draft.
 */
export function PlanPage() {
  const ws = useWs();
  const today = useToday();
  const all = libraryNotes(ws);
  const tags = libraryTags(ws);
  const plan = parsePlan(ws.read(PLAN_PATH));
  const save = (p: Plan) => void ws.write(PLAN_PATH, planJson(p));
  const byKey = new Map(all.map((n) => [keyOfNote(n), n]));
  const refs = [...library(ws).byId.values()];
  const placed = placements(plan);
  const num = numbering(plan);
  const nPlaced = [...placed.keys()].filter((k) => byKey.has(k)).length;

  const [chosen, setChosen] = useState<string | null>(null);
  const current = plan.sections.some((s) => s.id === chosen) ? chosen : (plan.sections[0]?.id ?? null);
  const [q, setQ] = useState("");
  const [onlyFree, setOnlyFree] = useState(true);
  const [tag, setTag] = useState<string | null>(null);
  const [pasted, setPasted] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newLevel, setNewLevel] = useState<Level>(1);
  const [done, setDone] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  // The notes of the plan in the order of the text, on the pupitre beside it: J goes to the next one.
  const sequence = [...new Set(plan.sections.flatMap((x) => x.notes.filter((k) => byKey.has(k))))];
  usePupitreList("plan", sequence, "les notes du plan");
  const desk = usePupitre();
  const focusedKey = desk.open === "plan" ? desk.p.sheets[desk.p.focus]?.key : undefined;
  useEffect(() => {
    if (!focusedKey) return;
    document.querySelector(`.plan-arbre [data-cle="${CSS.escape(focusedKey)}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [focusedKey]);

  const flash = (what: string) => {
    setDone(what);
    setTimeout(() => setDone(null), 2500);
  };
  const pool = filterNotes(all, { text: q, tags: tag ? [tag] : [] }).filter((n) => !onlyFree || !placed.has(keyOfNote(n)));
  const free = all.filter((n) => !placed.has(keyOfNote(n))).length;

  const drop = (e: DragEvent, section: string, before?: string) => {
    const d = readDrag(e);
    setOver(null);
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    const p = d.from && d.from !== section ? unplaceNote(plan, d.from, d.key) : plan;
    save(placeNote(p, section, d.key, before));
    setChosen(section);
  };
  const allowDrop = (e: DragEvent, id: string) => {
    if (!e.dataTransfer.types.includes(DRAG)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (over !== id) setOver(id);
  };

  const word = async () => {
    const { docxFromBlocks, referenceRuns } = await import("../../core/docx");
    const blocks = planBlocks(plan, byKey, `Brouillon du Carnet, ${mediumDay(today)} — citations à remplacer par celles de Zotero.`, referenceRuns);
    downloadBytes(`plan-${today}.docx`, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", docxFromBlocks(blocks, plan.titre || "Plan de rédaction", new Date().toISOString()));
  };
  const copy = async () => {
    const md = planMarkdown(plan, byKey);
    if (await copyRich(md)) flash("md");
    else downloadText(`plan-${today}.md`, "text/markdown", md);
  };

  // The panel of notes: beside the plan on a computer, in a sheet opened from the section on a phone.
  const reserve = () => (
    <div className="plan-reserve-corps">
      <h2 className="petit">
        Tes notes <span className="discret">— un clic les range dans la partie choisie{window.matchMedia("(pointer: fine)").matches ? ", ou glisse-les" : ""}</span>
      </h2>
      <label className="plan-cible">
        <span className="discret petit">Ranger dans</span>
        <select value={current ?? ""} onChange={(e) => setChosen(e.target.value)}>
          {plan.sections.map((s) => (
            <option key={s.id} value={s.id}>
              {"  ".repeat(s.niveau - 1)}
              {num.get(s.id)} {s.titre}
            </option>
          ))}
        </select>
      </label>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher dans les notes…" aria-label="Chercher dans les notes" />
      <div className="puces-filtre" role="group" aria-label="Étiquettes">
        <button className={`puce-filtre${onlyFree ? " actif" : ""}`} aria-pressed={onlyFree} onClick={() => setOnlyFree(!onlyFree)}>
          À ranger <span className="discret">{free}</span>
        </button>
        {tags.slice(0, 12).map((t) => (
          <button key={t} className={`puce-filtre${tag === t ? " actif" : ""}`} aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)}>
            #{t}
          </button>
        ))}
      </div>
      {pool.length ? null : <p className="discret petit">{onlyFree && !q && !tag ? "Toutes tes notes sont rangées ✓" : "Aucune note ne correspond."}</p>}
      <ul className="plan-notes">
        {pool.slice(0, 80).map((n) => {
          const k = keyOfNote(n);
          const where = (placed.get(k) ?? []).map((id) => num.get(id)).join(", ");
          return (
            <li
              key={k}
              className="plan-note"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(DRAG, JSON.stringify({ key: k, from: null } satisfies Drag));
                e.dataTransfer.effectAllowed = "move";
              }}
              style={{ "--c": colorOf(n.a.color)[2] } as CSSProperties}
            >
              <NoteText n={n} />
              <span className="plan-note-actions">
                {where ? <span className="discret petit">dans {where}</span> : null}
                <button
                  className="bouton petit"
                  disabled={!current || (placed.get(k) ?? []).includes(current)}
                  onClick={() => current && save(placeNote(plan, current, k))}
                  aria-label={`Ranger dans ${num.get(current ?? "")}`}
                >
                  → {num.get(current ?? "")}
                </button>
              </span>
            </li>
          );
        })}
      </ul>
      {pool.length > 80 ? <p className="discret petit">… et {pool.length - 80} autres : affine la recherche.</p> : null}
    </div>
  );

  if (!plan.sections.length)
    return (
      <div className="page plan-page">
        <header className="page-titre">
          <h1>Plan de rédaction</h1>
          <p className="discret">
            Le plan d'un chapitre ou de l'état de l'art, avec tes notes de lecture rangées sous chaque partie, dans l'ordre du texte. Il part dans Word comme squelette du brouillon.
          </p>
        </header>
        <LecturesNav current="plan" />
        <section className="carte">
          <h2>Coller ton plan</h2>
          <p className="discret petit">Une partie par ligne. « 1.2 », « ## » ou un retrait font les sous-parties : un plan copié de Word ou d'un mail convient.</p>
          <textarea
            rows={7}
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            aria-label="Plan, une partie par ligne"
            placeholder={"1 Comportement des enrobés\n1.1 Module complexe\n1.2 Modèle 2S2P1D\n2 Essais sur piste"}
          />
          <p>
            <button className="bouton principal" disabled={!pasted.trim()} onClick={() => save(planFromText(pasted))}>
              Créer le plan
            </button>
          </p>
        </section>
        <section className="carte">
          <h2>Ou partir de tes étiquettes</h2>
          {tags.length ? (
            <>
              <p className="discret petit">
                Une partie par étiquette (
                {tags
                  .slice(0, 8)
                  .map((t) => `#${t}`)
                  .join(", ")}
                ), avec ses notes déjà rangées. Tu réorganises ensuite.
              </p>
              <p>
                <button className="bouton" onClick={() => save(planFromTags(all, tags.slice(0, 8)))}>
                  Plan à partir des étiquettes
                </button>
              </p>
            </>
          ) : (
            <p className="discret petit">
              Pas encore d'étiquettes sur tes notes : <a href="#/notes?vue=trier">trie-les d'abord</a>, ou ajoute une partie vide.
            </p>
          )}
          <p>
            <button className="bouton discret" onClick={() => save(addSection(plan, "Introduction", 1).plan)}>
              Une partie vide
            </button>
          </p>
        </section>
      </div>
    );

  return (
    <div className="page large plan-page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Plan de rédaction</h1>
          <p className="discret">
            {plan.sections.length} partie{plan.sections.length > 1 ? "s" : ""} · {nPlaced} note{nPlaced > 1 ? "s" : ""} rangée{nPlaced > 1 ? "s" : ""} · {free} à ranger
          </p>
        </div>
        <span className="espace" />
        <button className="bouton petit" onClick={() => void copy()} title="Le plan et ses notes en Markdown, pour un mail ou un brouillon">
          {done === "md" ? "Copié ✓" : "Copier"}
        </button>
        <button
          className="bouton petit"
          onClick={() => void word()}
          title="Le squelette du texte dans Word : titres numérotés, passages en italique avec leur citation, tes remarques, puis les références"
        >
          Word
        </button>
      </header>
      <LecturesNav current="plan" />

      <div className="plan-colonnes">
        <section className="plan-arbre" aria-label="Le plan">
          <input
            key={`titre:${plan.titre}`}
            className="plan-titre"
            defaultValue={plan.titre}
            placeholder="Titre (ex. Chapitre 1 — État de l'art)"
            aria-label="Titre du plan"
            onBlur={(e) => e.target.value.trim() !== plan.titre && save({ ...plan, titre: e.target.value.trim() })}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
          {plan.sections.map((s, i) => (
            <SectionCard
              key={s.id}
              s={s}
              number={num.get(s.id)!}
              first={i === 0}
              current={current === s.id}
              over={over === s.id}
              sections={plan.sections}
              numbers={num}
              byKey={byKey}
              refs={refs}
              onChoose={() => setChosen(s.id)}
              onAddNotes={() => {
                setChosen(s.id);
                setSheet(true);
              }}
              onPlan={save}
              plan={plan}
              onDragOver={(e) => allowDrop(e, s.id)}
              onDragLeave={() => over === s.id && setOver(null)}
              onDrop={(e, before) => drop(e, s.id, before)}
              focusedKey={focusedKey}
            />
          ))}
          <form
            className="plan-ajout"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newTitle.trim()) return;
              const r = addSection(plan, newTitle, newLevel, current && newLevel > 1 ? current : undefined);
              save(r.plan);
              setChosen(r.id);
              setNewTitle("");
            }}
          >
            <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Nouvelle partie" aria-label="Titre de la nouvelle partie" />
            <select value={newLevel} onChange={(e) => setNewLevel(Number(e.target.value) as Level)} aria-label="Niveau">
              <option value={1}>Partie</option>
              <option value={2}>Sous-partie</option>
              <option value={3}>Paragraphe</option>
            </select>
            <button className="bouton petit" type="submit" disabled={!newTitle.trim()}>
              Ajouter
            </button>
          </form>
        </section>

        <aside className="carte plan-reserve cote" aria-label="Notes à ranger">
          {reserve()}
        </aside>
      </div>
      {sheet ? (
        <Dialog title={`Ranger dans ${num.get(current ?? "") ?? ""} ${plan.sections.find((x) => x.id === current)?.titre ?? ""}`} onClose={() => setSheet(false)}>
          {reserve()}
        </Dialog>
      ) : null}
    </div>
  );
}

function NoteText({ n }: { n: LibraryNote }) {
  const q = n.a.quote.length > 280 ? `${n.a.quote.slice(0, 280).replace(/\s+\S*$/, "")}…` : n.a.quote;
  const key = keyOfNote(n);
  return (
    <span className="plan-note-texte">
      {q ? <span className="plan-citation">« {q} »</span> : <span className="discret">[{n.a.kind === "zone" ? "figure" : "note"}]</span>}{" "}
      <a
        className="discret petit"
        href={`#/lire/${n.refId}?note=${n.a.id}&depuis=plan`}
        data-passage={key}
        title="Le passage dans sa page, sur le pupitre (Ctrl+clic : le lecteur)"
        onClick={(e) => {
          if (e.ctrlKey || e.metaKey || e.shiftKey) return;
          e.preventDefault();
          e.stopPropagation();
          pupitre.show(key);
        }}
      >
        ({quoteSource(n.a.page, n.ref, n.refId)})
      </a>
      {n.a.note ? (
        <span className="plan-remarque">
          {" "}
          → <RichText text={n.a.note} />
        </span>
      ) : null}
    </span>
  );
}

function SectionCard({
  s,
  number,
  first,
  current,
  over,
  sections,
  numbers,
  byKey,
  refs,
  plan,
  onChoose,
  onPlan,
  onDragOver,
  onDragLeave,
  onDrop,
  onAddNotes,
  focusedKey,
}: {
  s: PlanSection;
  number: string;
  first: boolean;
  current: boolean;
  over: boolean;
  sections: readonly PlanSection[];
  numbers: ReadonlyMap<string, string>;
  byKey: ReadonlyMap<string, LibraryNote>;
  refs: readonly Reference[];
  plan: Plan;
  onChoose(): void;
  onPlan(p: Plan): void;
  onDragOver(e: DragEvent): void;
  onDragLeave(): void;
  onDrop(e: DragEvent, before?: string): void;
  onAddNotes(): void;
  focusedKey?: string;
}) {
  const [editText, setEditText] = useState(!!s.texte);
  const [confirming, ask] = useConfirm();
  const notes = s.notes.filter((k) => byKey.has(k));
  const toRead = current ? readingFor(s, byKey, refs) : [];
  return (
    <section
      className={`plan-section niveau-${s.niveau}${current ? " courante" : ""}${over ? " survol" : ""}`}
      aria-label={`${number} ${s.titre}`}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={(e) => onDrop(e)}
      onClick={onChoose}
    >
      <header className="plan-section-tete">
        <span className="plan-numero">{number}</span>
        <input
          key={`${s.id}:${s.titre}`}
          className="plan-section-titre"
          defaultValue={s.titre}
          aria-label={`Titre de la partie ${number}`}
          onFocus={onChoose}
          onBlur={(e) => e.target.value.trim() !== s.titre && onPlan(updateSection(plan, s.id, { titre: e.target.value.trim() }))}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
        <span className="plan-section-outils">
          <button className="bouton petit discret" aria-label="Monter la partie" title="Monter (avec ses sous-parties)" disabled={first} onClick={() => onPlan(moveSection(plan, s.id, -1))}>
            ↑
          </button>
          <button className="bouton petit discret" aria-label="Descendre la partie" title="Descendre (avec ses sous-parties)" onClick={() => onPlan(moveSection(plan, s.id, 1))}>
            ↓
          </button>
          <button
            className="bouton petit discret"
            aria-label="Remonter d'un niveau"
            title="Remonter d'un niveau"
            disabled={s.niveau === 1}
            onClick={() => onPlan(updateSection(plan, s.id, { niveau: (s.niveau - 1) as Level }))}
          >
            ←
          </button>
          <button
            className="bouton petit discret"
            aria-label="Descendre d'un niveau"
            title="En faire une sous-partie"
            disabled={s.niveau === 3 || first}
            onClick={() => onPlan(updateSection(plan, s.id, { niveau: (s.niveau + 1) as Level }))}
          >
            →
          </button>
          <button
            className="bouton petit discret"
            aria-label="Supprimer la partie"
            title="Supprimer la partie (ses notes retournent à ranger)"
            onClick={() =>
              void (s.notes.length ? ask({ title: `Supprimer la partie « ${s.titre} » ?`, text: `Ses ${s.notes.length} notes retournent dans « à ranger » : aucune note n'est supprimée.`, confirm: "Supprimer la partie" }) : Promise.resolve(true)).then(
                (ok) => ok && onPlan(removeSection(plan, s.id)),
              )
            }
          >
            ✕
          </button>
          {confirming}
        </span>
      </header>
      {editText ? (
        <textarea
          key={`${s.id}:t:${s.texte}`}
          className="plan-section-texte"
          rows={2}
          defaultValue={s.texte}
          placeholder="Ce que cette partie doit dire, en une phrase"
          aria-label={`Idée de la partie ${number}`}
          onBlur={(e) => e.target.value.trim() !== s.texte && onPlan(updateSection(plan, s.id, { texte: e.target.value.trim() }))}
        />
      ) : current ? (
        <button className="lien-texte petit plan-idee" onClick={() => setEditText(true)}>
          + l'idée de la partie
        </button>
      ) : null}
      {notes.length ? (
        <ol className="plan-notes">
          {notes.map((k, i) => {
            const n = byKey.get(k)!;
            return (
              <li
                key={k}
                className={`plan-note${focusedKey === k ? " au-pupitre" : ""}`}
                data-cle={k}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(DRAG, JSON.stringify({ key: k, from: s.id } satisfies Drag));
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDrop={(e) => onDrop(e, k)}
                style={{ "--c": colorOf(n.a.color)[2] } as CSSProperties}
              >
                <NoteText n={n} />
                <span className="plan-note-actions">
                  <button className="bouton petit discret" aria-label="Monter la note" disabled={i === 0} onClick={() => onPlan(moveNote(plan, s.id, k, -1))}>
                    ↑
                  </button>
                  <button className="bouton petit discret" aria-label="Descendre la note" disabled={i === notes.length - 1} onClick={() => onPlan(moveNote(plan, s.id, k, 1))}>
                    ↓
                  </button>
                  <select className="petit" value="" aria-label="Déplacer vers une autre partie" onChange={(e) => e.target.value && onPlan(placeNote(unplaceNote(plan, s.id, k), e.target.value, k))}>
                    <option value="">Déplacer…</option>
                    {sections
                      .filter((x) => x.id !== s.id)
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {numbers.get(x.id)} {x.titre}
                        </option>
                      ))}
                  </select>
                  <button className="bouton petit discret" aria-label="Retirer du plan" title="Retirer du plan (la note reste dans tes notes)" onClick={() => onPlan(unplaceNote(plan, s.id, k))}>
                    ✕
                  </button>
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="discret petit plan-vide">{current ? "Range ici des notes depuis le panneau (clic sur « + »), ou glisse-les." : "Aucune note."}</p>
      )}
      {current ? (
        <button className="bouton petit plan-ajouter-notes" onClick={onAddNotes}>
          + Ranger des notes ici
        </button>
      ) : null}
      {current && toRead.length ? (
        <p className="petit plan-a-lire">
          <span className="discret">À lire pour cette partie : </span>
          {toRead.map((r, i) => (
            <span key={r.id}>
              {i ? " · " : ""}
              <a href={`#/lectures/${r.id}`} title={r.titre}>
                {referenceLabel(r)}
              </a>
            </span>
          ))}
        </p>
      ) : null}
    </section>
  );
}
