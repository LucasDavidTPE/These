import { deletionOfTarget } from "../../core/deletion";
import { usePutBack, whenDeleted } from "./Deletion";
import { useState, type CSSProperties, type DragEvent } from "react";
import { campaignFigures } from "../../core/campaigns";
import { mediumDay } from "../../core/dates";
import { hypothesisOf, patchResearch, research, researchPath, SENS, SENS_LABEL, statusTone, withPiece, type Hypothesis, type Piece, type Sens } from "../../core/research";
import { pieceKindLabel, resolvePiece, suggestEvidence, type Candidate } from "../../core/researchEvidence";
import { useToday, useWs } from "../context";
import { Dialog } from "./Dialog";
import { FigureView, svgSrc } from "./FigureView";
import { Icon } from "./Icon";
import { MathPreview, RichText } from "./Markdown";
import { pupitre } from "./pupitre/store";

/** Writes the pieces of a hypothesis. */
export function usePieces() {
  const ws = useWs();
  return (id: string, pieces: Piece[]) => {
    const path = researchPath(id);
    return ws.write(path, patchResearch<Hypothesis>(id, ws.read(path), { pieces }));
  };
}

/** The state of a hypothesis, coloured: open, for, nuanced, against, set aside. */
export function Status({ statut, small }: { statut: string; small?: boolean }) {
  return (
    <span className={`etat-hyp${small ? " petit" : ""}`} data-etat={statusTone(statut)}>
      {statut}
    </span>
  );
}

/** For, against, to see: three small bars and the counts. */
export function BalanceBar({ h, labels }: { h: Pick<Hypothesis, "pieces">; labels?: boolean }) {
  const b = { pour: 0, contre: 0, neutre: 0 };
  for (const p of h.pieces) b[p.sens]++;
  const total = b.pour + b.contre + b.neutre;
  const title = total
    ? SENS.filter((s) => b[s])
        .map((s) => `${b[s]} ${SENS_LABEL[s].toLowerCase()}`)
        .join(" · ")
    : "Aucune pièce encore";
  return (
    <span className={`balance${labels ? " avec-textes" : ""}`} role="img" title={title} aria-label={title}>
      <span className="balance-barre" aria-hidden>
        {total ? SENS.map((s) => (b[s] ? <span key={s} data-sens={s} style={{ flexGrow: b[s] }} /> : null)) : <span className="vide" />}
      </span>
      {labels ? (
        <span className="balance-textes" aria-hidden>
          {SENS.map((s) => (
            <span key={s} data-sens={s}>
              {b[s]} {SENS_LABEL[s].toLowerCase()}
            </span>
          ))}
        </span>
      ) : total ? (
        <span className="balance-compte" aria-hidden>
          {b.pour ? <span data-sens="pour">{b.pour}</span> : null}
          {b.contre ? <span data-sens="contre">{b.contre}</span> : null}
          {b.neutre ? <span data-sens="neutre">{b.neutre}</span> : null}
        </span>
      ) : null}
    </span>
  );
}

/** One piece of evidence: what it is, the passage or the figure, why it counts. */
export function PieceCard({ piece, onSens, onNote, onRemove, draggable }: { piece: Piece; onSens?(s: Sens): void; onNote?(note: string): void; onRemove?(): void; draggable?: boolean }) {
  const ws = useWs();
  const v = resolvePiece(ws, piece);
  const kind = pieceKindLabel(v.kind);
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(piece.note);
  const [figure, setFigure] = useState(false);
  const svg = v.svg ? ws.read(v.svg) : null;
  const figures = v.svg ? campaignFigures(ws, v.svg.split("/")[1] ?? "") : [];
  const onDrag = (e: DragEvent) => {
    e.dataTransfer.setData("text/x-piece", piece.id);
    e.dataTransfer.effectAllowed = "move";
  };
  return (
    <article className={`piece${v.missing ? " manquante" : ""}`} data-sens={piece.sens} draggable={draggable} onDragStart={draggable ? onDrag : undefined}>
      <header className="piece-tete">
        <span className="lien-genre" data-ton={kind.tone}>
          {kind.label}
        </span>
        {piece.date ? <span className="discret petit">{mediumDay(piece.date)}</span> : null}
      </header>
      <p className="piece-titre">
        {v.href && v.kind === "note" && !v.missing ? (
          <a
            href={`${v.href}&depuis=questions`}
            title="Voir le passage dans sa page (le pupitre)"
            onClick={(e) => {
              if (e.ctrlKey || e.metaKey || e.shiftKey) return;
              e.preventDefault();
              pupitre.show(piece.cible);
            }}
          >
            {v.title}
          </a>
        ) : v.href ? (
          <a href={v.href}>{v.title}</a>
        ) : (
          <strong>{v.title}</strong>
        )}
        {v.missing ? <Gone cible={piece.cible} /> : null}
      </p>
      {v.detail && !v.quote && !svg && !(v.kind === "jour" && piece.note) ? (
        <p className="discret petit piece-detail">
          <RichText text={v.detail} />
        </p>
      ) : null}
      {svg ? (
        <button className="piece-figure" onClick={() => setFigure(true)} title="Agrandir la figure">
          <img src={svgSrc(svg)} alt={v.title} />
        </button>
      ) : null}
      {v.quote ? (
        <blockquote className="piece-passage" style={{ "--c": v.color } as CSSProperties}>
          {v.quote}
        </blockquote>
      ) : null}
      {v.remark ? (
        <p className="piece-remarque petit">
          <span className="discret">Ta note de lecture : </span>
          <RichText text={v.remark} />
        </p>
      ) : null}
      {editing ? (
        <div className="piece-edition">
          <textarea
            value={note}
            rows={3}
            autoFocus
            aria-label="Pourquoi cette pièce compte"
            placeholder="Pourquoi elle compte, en une phrase"
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                onNote?.(note.trim());
                setEditing(false);
              }
            }}
          />
          <MathPreview text={note} />
          <p className="piece-actions">
            <button
              className="bouton petit principal"
              onClick={() => {
                onNote?.(note.trim());
                setEditing(false);
              }}
            >
              Enregistrer
            </button>
            <button
              className="bouton petit discret"
              onClick={() => {
                setNote(piece.note);
                setEditing(false);
              }}
            >
              Annuler
            </button>
          </p>
        </div>
      ) : piece.note ? (
        <p className="piece-note">
          <RichText text={piece.note} />
        </p>
      ) : null}
      {onSens && !editing ? (
        <footer className="piece-actions">
          <span className="segments petits" role="group" aria-label="Côté de la pièce">
            {SENS.map((s) => (
              <button key={s} className={piece.sens === s ? "actif" : ""} aria-pressed={piece.sens === s} data-sens={s} onClick={() => piece.sens !== s && onSens(s)}>
                {SENS_LABEL[s]}
              </button>
            ))}
          </span>
          <span className="espace" />
          {onNote ? (
            <button className="icone petit" onClick={() => setEditing(true)} aria-label="Modifier la note de la pièce" title="Pourquoi elle compte">
              <Icon name="crayon" size={16} />
            </button>
          ) : null}
          {onRemove ? (
            <button className="icone petit" onClick={onRemove} aria-label="Retirer la pièce" title="Retirer la pièce (elle reste dans l'historique du dépôt)">
              <Icon name="poubelle" size={16} />
            </button>
          ) : null}
        </footer>
      ) : null}
      {figure && figures.length ? (
        <FigureView
          figures={figures}
          start={Math.max(
            0,
            figures.findIndex((f) => f.path === v.svg),
          )}
          onClose={() => setFigure(false)}
        />
      ) : null}
    </article>
  );
}

/**
 * « → Hypothèse » : puts a reading note, a reference, a day, a figure… in the file of a hypothesis,
 * for or against, from wherever it is shown. Shows the hypotheses it already counts for.
 */
export function EvidencePicker({ cible, small = true }: { cible: string; small?: boolean }) {
  const ws = useWs();
  const { hypotheses, numbers } = research(ws);
  const [open, setOpen] = useState(false);
  const counted = hypotheses.flatMap((h) => h.pieces.filter((p) => p.cible === cible).map((p) => ({ h, p })));
  const label = counted.length ? counted.map(({ h, p }) => `${numbers.get(h.id)} ${p.sens === "neutre" ? "?" : p.sens === "pour" ? "+" : "−"}`).join(" · ") : "→ Hypothèse";
  return (
    <>
      <button
        className={`bouton${small ? " petit" : ""}${counted.length ? " dans-hypothese" : ""}`}
        onClick={() => setOpen(true)}
        title={counted.length ? `Pièce de ${counted.map(({ h, p }) => `${numbers.get(h.id)} (${SENS_LABEL[p.sens].toLowerCase()})`).join(", ")}` : "Verser au dossier d'une hypothèse, pour ou contre"}
      >
        <Icon name="balance" size={15} /> {label}
      </button>
      {open ? <PickHypothesis cible={cible} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function PickHypothesis({ cible, onClose }: { cible: string; onClose: () => void }) {
  const ws = useWs();
  const today = useToday();
  const save = usePieces();
  const { questions, byQuestion, numbers } = research(ws);
  const v = resolvePiece(ws, { id: "", cible, sens: "neutre", note: "", date: "" });
  const [note, setNote] = useState("");
  const groups = [
    ...questions.map((q) => ({ id: q.id, title: `${numbers.get(q.id)} · ${q.titre}`, list: byQuestion.get(q.id) ?? [] })),
    { id: "", title: "Sans question", list: byQuestion.get("") ?? [] },
  ].filter((g) => g.list.length);
  const put = (h: Hypothesis, sens: Sens) => {
    const fresh = hypothesisOf(ws, h.id) ?? h;
    void save(h.id, withPiece(fresh, { cible, sens, note: note.trim(), date: today }));
  };
  const take = (h: Hypothesis) =>
    void save(
      h.id,
      h.pieces.filter((p) => p.cible !== cible),
    );
  return (
    <Dialog
      title="Pièce pour une hypothèse"
      onClose={onClose}
      footer={
        <>
          <a className="bouton discret" href="#/questions" onClick={onClose}>
            Questions de recherche
          </a>
          <span className="espace" />
          <button className="bouton principal" onClick={onClose}>
            Fermer
          </button>
        </>
      }
    >
      <div className="formulaire">
        <p className="choix-piece-cible">
          <span className="lien-genre" data-ton={pieceKindLabel(v.kind).tone}>
            {pieceKindLabel(v.kind).label}
          </span>{" "}
          <strong>{v.title}</strong>
        </p>
        {v.quote ? <blockquote className="piece-passage petit">{v.quote}</blockquote> : null}
        {groups.length ? (
          <>
            <label>
              <span>Pourquoi elle compte (facultatif)</span>
              <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ce que la pièce montre pour l'hypothèse, en une phrase" />
            </label>
            {groups.map((g) => (
              <section key={g.id} className="choix-hyp-groupe">
                <h3 className="discret petit">{g.title}</h3>
                <ul className="choix-hyp">
                  {g.list.map((h) => {
                    const here = h.pieces.find((p) => p.cible === cible);
                    return (
                      <li key={h.id} className={here ? "deja" : ""}>
                        <span className="hyp-num">{numbers.get(h.id)}</span>
                        <span className="choix-hyp-texte">
                          <RichText text={h.enonce} />
                        </span>
                        <span className="segments petits" role="group" aria-label={`Côté pour ${numbers.get(h.id)}`}>
                          {SENS.map((s) => (
                            <button key={s} data-sens={s} className={here?.sens === s ? "actif" : ""} aria-pressed={here?.sens === s} onClick={() => (here?.sens === s ? take(h) : put(h, s))}>
                              {SENS_LABEL[s]}
                            </button>
                          ))}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
            <p className="discret petit">Un second clic sur le côté choisi retire la pièce.</p>
          </>
        ) : (
          <p>
            Pas encore d'hypothèse. <a href="#/questions">Écris tes questions de recherche</a> et leurs hypothèses : chaque note de lecture, figure ou jour pourra ensuite compter pour ou contre.
          </p>
        )}
      </div>
    </Dialog>
  );
}

/** « Pièce de H1.1 (pour) · H2.2 (contre) » under a reference, a campaign, a day. */
export function EvidenceChips({ keys }: { keys: string[] }) {
  const ws = useWs();
  const { hypotheses, numbers } = research(ws);
  const seen = new Map<string, { h: Hypothesis; sens: Set<Sens> }>();
  for (const h of hypotheses)
    for (const p of h.pieces)
      if (keys.some((k) => p.cible === k || p.cible.startsWith(`${k}/`))) {
        const x = seen.get(h.id) ?? { h, sens: new Set<Sens>() };
        x.sens.add(p.sens);
        seen.set(h.id, x);
      }
  if (!seen.size) return null;
  return (
    <p className="pieces-de">
      <Icon name="balance" size={15} />
      <span className="discret petit">Pièce de</span>
      {[...seen.values()].map(({ h, sens }) => (
        <a key={h.id} className="pieces-de-lien" href={`#/questions/${h.id}`} title={h.enonce}>
          <strong>{numbers.get(h.id)}</strong> {[...sens].map((s) => SENS_LABEL[s].toLowerCase()).join(" et ")}
        </a>
      ))}
    </p>
  );
}

/**
 * Under a reference, a campaign, a day: the hypotheses it counts for, and « → Hypothèse » to add
 * it to another. Nothing while there is no hypothesis at all.
 */
export function EvidenceBar({ cible }: { cible: string }) {
  const ws = useWs();
  if (!research(ws).hypotheses.length) return null;
  return (
    <div className="barre-pieces">
      <EvidenceChips keys={[cible]} />
      <span className="espace" />
      <EvidencePicker cible={cible} />
    </div>
  );
}

/** Adding a piece from the page of a hypothesis: a note, a reference, a figure… or a free remark. */
export function AddPiece({ h, initialSens = "pour", onClose }: { h: Hypothesis; initialSens?: Sens; onClose: () => void }) {
  const ws = useWs();
  const today = useToday();
  const save = usePieces();
  const [mode, setMode] = useState<"cible" | "remarque">("cible");
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<Candidate | null>(null);
  const [sens, setSens] = useState<Sens>(initialSens);
  const [note, setNote] = useState("");
  const [title, setTitle] = useState("");
  const list = suggestEvidence(ws, query, today, 12);
  const already = new Set(h.pieces.map((p) => p.cible));
  const ready = mode === "cible" ? !!chosen : !!title.trim() || !!note.trim();
  const add = async () => {
    if (!ready) return;
    const fresh = hypothesisOf(ws, h.id) ?? h;
    const piece = mode === "cible" ? { cible: chosen!.cible, sens, note: note.trim(), date: today } : { cible: "", sens, note: note.trim(), date: today, titre: title.trim() || "Remarque" };
    await save(h.id, withPiece(fresh, piece));
    onClose();
  };
  return (
    <Dialog
      title="Ajouter une pièce"
      onClose={onClose}
      footer={
        <>
          <span className="espace" />
          <button className="bouton discret" onClick={onClose}>
            Annuler
          </button>
          <button className="bouton principal" disabled={!ready} onClick={() => void add()}>
            Ajouter {SENS_LABEL[sens].toLowerCase()}
          </button>
        </>
      }
    >
      <div className="formulaire">
        <div className="segments" role="group" aria-label="Genre de pièce">
          <button className={mode === "cible" ? "actif" : ""} aria-pressed={mode === "cible"} onClick={() => setMode("cible")}>
            Une note, une référence, une figure…
          </button>
          <button className={mode === "remarque" ? "actif" : ""} aria-pressed={mode === "remarque"} onClick={() => setMode("remarque")}>
            Une remarque
          </button>
        </div>
        {mode === "cible" ? (
          <>
            <input
              type="search"
              value={query}
              autoFocus
              onChange={(e) => {
                setQuery(e.target.value);
                setChosen(null);
              }}
              placeholder="Chercher un passage, un auteur, une figure, un jour…"
              aria-label="Chercher la pièce"
            />
            <ul className="choix-pieces" role="listbox" aria-label="Pièces possibles">
              {list.map((c) => {
                const k = pieceKindLabel(c.kind);
                return (
                  <li key={c.cible} role="option" aria-selected={chosen?.cible === c.cible}>
                    <button className={chosen?.cible === c.cible ? "choisi" : ""} onClick={() => setChosen(c)}>
                      <span className="lien-genre" data-ton={k.tone}>
                        {k.label}
                      </span>
                      <span className="choix-piece-titre">
                        {c.title}
                        {already.has(c.cible) ? <span className="badge">déjà là</span> : null}
                      </span>
                      {c.detail ? <span className="discret petit choix-piece-detail">{c.detail}</span> : null}
                    </button>
                  </li>
                );
              })}
              {!list.length ? <li className="discret petit">Rien ne correspond : essaie un autre mot, ou ajoute une remarque.</li> : null}
            </ul>
          </>
        ) : (
          <label>
            <span>D'où elle vient</span>
            <input value={title} autoFocus onChange={(e) => setTitle(e.target.value)} placeholder="Réunion avec le directeur, discussion au labo, conférence…" />
          </label>
        )}
        <div className="ajout-piece-sens">
          <span className="discret petit">Elle compte</span>
          <span className="segments" role="group" aria-label="Côté">
            {SENS.map((s) => (
              <button key={s} data-sens={s} className={sens === s ? "actif" : ""} aria-pressed={sens === s} onClick={() => setSens(s)}>
                {SENS_LABEL[s]}
              </button>
            ))}
          </span>
        </div>
        <label>
          <span>Pourquoi elle compte{mode === "cible" ? " (facultatif)" : ""}</span>
          <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ce qu'elle montre pour l'hypothèse ; formules : $\sigma(T)$" />
        </label>
        <MathPreview text={note} />
      </div>
    </Dialog>
  );
}

/** A piece whose target is gone: « supprimée » with « Remettre » when the log knows it, else « introuvable ». */
function Gone({ cible }: { cible: string }) {
  const ws = useWs();
  const putBack = usePutBack();
  const entry = deletionOfTarget(ws, cible);
  if (!entry) return <span className="badge rouge">introuvable</span>;
  return (
    <>
      <span className="badge rouge" title={`${entry.titre}, supprimé le ${whenDeleted(entry.date)}`}>
        supprimée
      </span>{" "}
      <button className="lien-texte petit" onClick={() => void putBack(entry)}>
        Remettre
      </button>
    </>
  );
}
