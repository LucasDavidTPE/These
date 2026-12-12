import { useState, type DragEvent, type MouseEvent } from "react";
import { daysBetween, mediumDay, relativeDay } from "../../core/dates";
import {
  HYPOTHESIS_STATUSES,
  hypothesisOf,
  leaning,
  nextResearchId,
  patchResearch,
  QUESTION_STATUSES,
  reorder,
  research,
  researchCounts,
  researchPath,
  SENS,
  SENS_LABEL,
  STATUS_HELP,
  statusTone,
  withPiece,
  withStatus,
  type Hypothesis,
  type HypothesisStatus,
  type Question,
  type Sens,
} from "../../core/research";
import { mentionsToSort, pieceFromPlace } from "../../core/researchEvidence";
import { downloadBytes, downloadText } from "../../platform/download";
import { useToday, useWs } from "../context";
import { Dialog } from "../components/Dialog";
import { AddPiece, BalanceBar, PieceCard, Status, usePieces } from "../components/Evidence";
import { Icon } from "../components/Icon";
import { Markdown, MathPreview, RichText } from "../components/Markdown";
import { useFocus } from "../components/useFocus";
import { go } from "../router";
import { pupitre, usePupitreList } from "../components/pupitre/store";
import { confrontation } from "../../core/annotations/pupitre";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Questions of research, their hypotheses, where each one stands. */
export function QuestionsPage({ focus }: { focus?: string }) {
  const ws = useWs();
  const today = useToday();
  const { questions, byQuestion, numbers } = research(ws);
  const counts = researchCounts(ws);
  const orphans = byQuestion.get("") ?? [];
  const [open, setOpen] = useState<Question | "new" | null>(null);
  const [newHyp, setNewHyp] = useState<string | null>(null);
  useFocus(focus, "question");

  const move = async (list: readonly (Question | Hypothesis)[], id: string, delta: -1 | 1) => {
    for (const [k, ordre] of reorder(list, id, delta)) await ws.write(researchPath(k), patchResearch(k, ws.read(researchPath(k)), { ordre }));
  };
  const exportWord = async () => {
    const [{ docxFromBlocks }, { researchBlocks }] = await Promise.all([import("../../core/docx"), import("../../core/researchExport")]);
    downloadBytes(`questions-de-recherche-${today}.docx`, DOCX, docxFromBlocks(researchBlocks(ws, today), "Questions de recherche et hypothèses", new Date().toISOString()));
  };
  const exportMarkdown = async () => {
    const { researchMarkdown } = await import("../../core/researchExport");
    downloadText(`questions-de-recherche-${today}.md`, "text/markdown", researchMarkdown(ws, today));
  };

  return (
    <div className="page questions">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Questions de recherche</h1>
          <p className="discret">
            {counts.questions ? (
              <>
                {counts.questions} question{counts.questions > 1 ? "s" : ""} · {counts.hypotheses} hypothèse{counts.hypotheses > 1 ? "s" : ""}
                {counts.hypotheses ? ` · ${counts.settled} tranchée${counts.settled > 1 ? "s" : ""}` : ""}
              </>
            ) : (
              "Le fil rouge de la thèse"
            )}
          </p>
        </div>
        <span className="espace" />
        {counts.hypotheses ? (
          <>
            <button className="bouton petit" onClick={() => void exportWord()} title="Questions, hypothèses, état et pièces pour et contre : pour le directeur ou le comité de suivi">
              Word
            </button>
            <button className="bouton petit discret" onClick={() => void exportMarkdown()}>
              .md
            </button>
          </>
        ) : null}
        <button className="bouton principal petit" onClick={() => setOpen("new")}>
          + Question
        </button>
      </header>

      {!questions.length && !orphans.length ? (
        <div className="carte questions-vide">
          <span className="questions-vide-icone" aria-hidden>
            <Icon name="boussole" size={30} />
          </span>
          <h2>Le fil rouge de ta thèse</h2>
          <p>
            Écris tes questions de recherche, puis pour chacune les hypothèses que tu veux tester. Chaque note de lecture, figure, essai ou jour du journal peut ensuite compter <strong>pour</strong>{" "}
            ou <strong>contre</strong> une hypothèse (bouton « → Hypothèse » sous une note, ou <code>[[HYP-001]]</code> dans tes notes) : tu vois où chacune en est, et tu sors le point complet pour
            ton directeur ou ton comité de suivi, dans Word.
          </p>
          <button className="bouton principal" onClick={() => setOpen("new")}>
            Écrire ma première question
          </button>
        </div>
      ) : null}

      {counts.hypotheses ? <Overview /> : null}

      {questions.map((q, i) => {
        const list = byQuestion.get(q.id) ?? [];
        return (
          <section key={q.id} id={`question-${q.id}`} className={`carte question${focus === q.id ? " vise" : ""}`} data-etat={statusTone(q.statut)}>
            <header className="question-tete">
              <span className="question-num">{numbers.get(q.id)}</span>
              <div className="question-texte">
                <h2>
                  <RichText text={q.titre || "Sans titre"} />
                </h2>
                {q.detail ? (
                  <div className="question-detail discret">
                    <Markdown text={q.detail} />
                  </div>
                ) : null}
              </div>
              <div className="question-outils">
                <Status statut={q.statut} small />
                <span className="question-boutons">
                  <button className="icone petit" disabled={i === 0} onClick={() => void move(questions, q.id, -1)} aria-label={`Monter ${numbers.get(q.id)}`} title="Monter">
                    ↑
                  </button>
                  <button className="icone petit" disabled={i === questions.length - 1} onClick={() => void move(questions, q.id, 1)} aria-label={`Descendre ${numbers.get(q.id)}`} title="Descendre">
                    ↓
                  </button>
                  <button className="icone petit" onClick={() => setOpen(q)} aria-label={`Modifier ${numbers.get(q.id)}`} title="Modifier la question">
                    <Icon name="crayon" size={16} />
                  </button>
                </span>
              </div>
            </header>
            {q.reponse ? (
              <div className="question-reponse">
                <strong>Réponse</strong>
                <Markdown text={q.reponse} />
              </div>
            ) : null}
            <HypothesisList list={list} onMove={(id, d) => void move(list, id, d)} />
            <button className="bouton petit discret ajout-hyp" onClick={() => setNewHyp(q.id)}>
              + Hypothèse
            </button>
          </section>
        );
      })}

      {orphans.length ? (
        <section className="carte question">
          <header className="question-tete">
            <span className="question-num">?</span>
            <div className="question-texte">
              <h2>Hypothèses sans question</h2>
              <p className="discret petit">Leur question a été retirée : rattache-les à une autre (« Modifier » sur l'hypothèse).</p>
            </div>
          </header>
          <HypothesisList list={orphans} />
        </section>
      ) : null}

      {open ? <QuestionDialog question={open === "new" ? undefined : open} onClose={() => setOpen(null)} /> : null}
      {newHyp ? <HypothesisDialog question={newHyp} onClose={() => setNewHyp(null)} /> : null}
    </div>
  );
}

/** Where the hypotheses stand: one bar, a segment per state. */
function Overview() {
  const ws = useWs();
  const { byStatus, hypotheses, pieces } = researchCounts(ws);
  const states = HYPOTHESIS_STATUSES.filter((s) => byStatus.get(s));
  return (
    <section className="carte questions-bilan" aria-label="Où en sont les hypothèses">
      <div className="bilan-etats" role="img" aria-label={states.map((s) => `${byStatus.get(s)} ${s.toLowerCase()}`).join(", ")}>
        {states.map((s) => (
          <span key={s} data-etat={statusTone(s)} style={{ flexGrow: byStatus.get(s) }} title={`${byStatus.get(s)} ${s.toLowerCase()}`} />
        ))}
      </div>
      <ul className="bilan-legende">
        {states.map((s) => (
          <li key={s} data-etat={statusTone(s)}>
            <strong>{byStatus.get(s)}</strong> {s.toLowerCase()}
          </li>
        ))}
        <li className="discret">
          {pieces} pièce{pieces > 1 ? "s" : ""} pour {hypotheses} hypothèse{hypotheses > 1 ? "s" : ""}
        </li>
      </ul>
    </section>
  );
}

function HypothesisList({ list, onMove }: { list: Hypothesis[]; onMove?(id: string, delta: -1 | 1): void }) {
  const ws = useWs();
  const { numbers } = research(ws);
  if (!list.length) return <p className="discret petit hyp-aucune">Pas encore d'hypothèse pour cette question.</p>;
  const openRow = (e: MouseEvent, id: string) => {
    // The links inside the statement keep their own target.
    if ((e.target as HTMLElement).closest("a, button")) return;
    go(`#/questions/${id}`);
  };
  return (
    <ol className="hypotheses">
      {list.map((h, j) => (
        <li key={h.id} className="hyp-ligne" data-etat={statusTone(h.statut)} onClick={(e) => openRow(e, h.id)}>
          <a className="hyp-num" href={`#/questions/${h.id}`} aria-label={`${numbers.get(h.id)} : ouvrir l'hypothèse`}>
            {numbers.get(h.id)}
          </a>
          <span className="hyp-enonce">
            <RichText text={h.enonce || "Sans énoncé"} />
          </span>
          <span className="hyp-ligne-etat">
            <Status statut={h.statut} small />
            <BalanceBar h={h} />
          </span>
          {onMove && list.length > 1 ? (
            <span className="hyp-ordre">
              <button className="icone petit" disabled={j === 0} onClick={() => onMove(h.id, -1)} aria-label={`Monter ${numbers.get(h.id)}`}>
                ↑
              </button>
              <button className="icone petit" disabled={j === list.length - 1} onClick={() => onMove(h.id, 1)} aria-label={`Descendre ${numbers.get(h.id)}`}>
                ↓
              </button>
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

// ---- One hypothesis ----------------------------------------------------------------------------

/** A hypothesis: its state and why, the pieces for and against, the notes that mention it. */
export function HypothesisPage({ id }: { id: string }) {
  const ws = useWs();
  const today = useToday();
  const savePieces = usePieces();
  const { questions, byQuestion, numbers } = research(ws);
  const h = hypothesisOf(ws, id);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState<Sens | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [why, setWhy] = useState("");
  const [over, setOver] = useState<Sens | null>(null);
  // The reading notes among the pieces: in their page on the pupitre, for set against each other
  // (over the page: its columns need the width).
  const isNote = (c: string) => /^BIB-\d{3,}\/\S+$/.test(c);
  const readings = { pour: [] as string[], contre: [] as string[], neutre: [] as string[] };
  for (const p of h?.pieces ?? []) if (isNote(p.cible)) readings[p.sens].push(p.cible);
  usePupitreList("questions", [...readings.pour, ...readings.contre, ...readings.neutre], "les pièces", false);

  if (!h) {
    return (
      <div className="page">
        <p>
          Cette hypothèse n'existe plus. <a href="#/questions">Retour aux questions</a>
        </p>
      </div>
    );
  }
  const q = questions.find((x) => x.id === h.question);
  const siblings = byQuestion.get(q?.id ?? "") ?? [];
  const k = siblings.findIndex((x) => x.id === h.id);
  const prev = siblings[k - 1];
  const after = siblings[k + 1];
  const mentions = mentionsToSort(ws, h.id);
  const hint = leaning(h);
  const path = researchPath(h.id);

  const setStatus = async (statut: string, note: string) => {
    await ws.write(path, patchResearch<Hypothesis>(h.id, ws.read(path), withStatus(h, statut, today, note)));
    setNext(null);
    setWhy("");
  };
  const pieces = (s: Sens) => h.pieces.filter((p) => p.sens === s);
  const changePiece = (pid: string, patch: { sens?: Sens; note?: string }) =>
    void savePieces(
      h.id,
      h.pieces.map((p) => (p.id === pid ? { ...p, ...patch } : p)),
    );
  const removePiece = (pid: string) => {
    if (confirm("Retirer cette pièce de l'hypothèse ? (Elle reste dans l'historique du dépôt.)"))
      void savePieces(
        h.id,
        h.pieces.filter((p) => p.id !== pid),
      );
  };
  const drop = (s: Sens) => (e: DragEvent) => {
    e.preventDefault();
    setOver(null);
    const pid = e.dataTransfer.getData("text/x-piece");
    const p = h.pieces.find((x) => x.id === pid);
    if (p && p.sens !== s) changePiece(pid, { sens: s });
  };
  const column = (s: Sens) => (
    <section
      key={s}
      className={`hyp-colonne${over === s ? " survol" : ""}`}
      data-sens={s}
      aria-label={`${SENS_LABEL[s]} (${pieces(s).length})`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("text/x-piece")) return;
        e.preventDefault();
        setOver(s);
      }}
      onDragLeave={() => setOver(null)}
      onDrop={drop(s)}
    >
      <header className="hyp-colonne-tete">
        <h2>
          {SENS_LABEL[s]} <span className="nombre-pieces">{pieces(s).length}</span>
        </h2>
        <button className="icone petit" onClick={() => setAdding(s)} aria-label={`Ajouter une pièce ${SENS_LABEL[s].toLowerCase()}`} title={`Ajouter une pièce ${SENS_LABEL[s].toLowerCase()}`}>
          <Icon name="plus" size={16} />
        </button>
      </header>
      {pieces(s).map((p) => (
        <PieceCard key={p.id} piece={p} draggable onSens={(x) => changePiece(p.id, { sens: x })} onNote={(note) => changePiece(p.id, { note })} onRemove={() => removePiece(p.id)} />
      ))}
      {!pieces(s).length ? <p className="hyp-colonne-vide discret petit">{s === "neutre" ? "Ce qui reste à éclaircir." : `Aucune pièce ${SENS_LABEL[s].toLowerCase()} pour l'instant.`}</p> : null}
    </section>
  );

  return (
    <div className="page hypothese" data-etat={statusTone(h.statut)}>
      <nav className="fil" aria-label="Chemin">
        <a href="#/questions">Questions</a>
        <span aria-hidden>›</span>
        {q ? (
          <a href={`#/questions?q=${q.id}`} className="fil-question">
            {numbers.get(q.id)} · {q.titre}
          </a>
        ) : (
          <span>Sans question</span>
        )}
      </nav>

      <header className="carte hyp-tete">
        <span className="hyp-num grand">{numbers.get(h.id)}</span>
        <div className="hyp-enonce-grand">
          <Markdown text={h.enonce || "Sans énoncé"} />
        </div>
        <div className="hyp-tete-outils">
          <button className="bouton petit" onClick={() => setEditing(true)}>
            <Icon name="crayon" size={15} /> Modifier
          </button>
          <span className="hyp-voisines">
            {prev ? (
              <a className="icone petit" href={`#/questions/${prev.id}`} aria-label={`Hypothèse précédente, ${numbers.get(prev.id)}`} title={numbers.get(prev.id)}>
                <Icon name="gauche" size={16} />
              </a>
            ) : null}
            {after ? (
              <a className="icone petit" href={`#/questions/${after.id}`} aria-label={`Hypothèse suivante, ${numbers.get(after.id)}`} title={numbers.get(after.id)}>
                <Icon name="droite" size={16} />
              </a>
            ) : null}
          </span>
        </div>
      </header>

      <section className="carte hyp-etat" aria-label="État de l'hypothèse">
        <div className="hyp-etat-ligne">
          <div className="segments etats" role="group" aria-label="État">
            {HYPOTHESIS_STATUSES.map((s) => (
              <button
                key={s}
                data-etat={statusTone(s)}
                className={h.statut === s ? "actif" : next === s ? "choisi" : ""}
                aria-pressed={h.statut === s}
                onClick={() => setNext(h.statut === s ? null : s)}
              >
                {s}
              </button>
            ))}
          </div>
          <BalanceBar h={h} labels />
        </div>
        {next ? (
          <form
            className="hyp-pourquoi"
            onSubmit={(e) => {
              e.preventDefault();
              void setStatus(next, why);
            }}
          >
            <label>
              <span>
                Passer à <strong>{next}</strong> ({STATUS_HELP[next as HypothesisStatus]}) : pourquoi ? <span className="discret">(facultatif, gardé dans l'historique)</span>
              </span>
              <input value={why} autoFocus onChange={(e) => setWhy(e.target.value)} placeholder="Deux études concordantes, essais E3 et E4…" />
            </label>
            <span className="hyp-pourquoi-boutons">
              <button className="bouton principal petit" type="submit">
                Changer l'état
              </button>
              <button className="bouton petit discret" type="button" onClick={() => setNext(null)}>
                Annuler
              </button>
            </span>
          </form>
        ) : (
          <p className="discret petit hyp-etat-aide">
            <Status statut={h.statut} small /> {STATUS_HELP[h.statut as HypothesisStatus] ?? ""}
            {h.historique.length ? ` · depuis le ${mediumDay(h.historique.at(-1)!.date)}` : ""}
          </p>
        )}
        {hint && !next ? (
          <p className="hyp-suggestion petit">
            <Icon name="balance" size={15} /> {hint.text}
            <button className="bouton petit" onClick={() => setNext(hint.statut)}>
              Passer à « {hint.statut} »
            </button>
          </p>
        ) : null}
      </section>

      {h.test ? (
        <section className="carte hyp-test">
          <h2>Comment la tester</h2>
          <Markdown text={h.test} />
        </section>
      ) : null}

      <div className="hyp-pieces-tete">
        <h2>Pièces du dossier</h2>
        <span className="espace" />
        {readings.pour.length && readings.contre.length ? (
          <button
            className="bouton petit"
            onClick={() => pupitre.put(confrontation(readings.pour, readings.contre))}
            title="Un passage pour et un passage contre, côte à côte dans leurs pages ; J et K passent aux autres pièces"
          >
            <Icon name="comparer" size={15} /> Confronter
          </button>
        ) : null}
        {readings.pour.length + readings.contre.length + readings.neutre.length > 1 ? (
          <a className="bouton petit" href={`#/confronter?hypothese=${h.id}`} title="Les passages versés, une colonne par article, dans leurs pages">
            Par article
          </a>
        ) : null}
        <button className="bouton principal petit" onClick={() => setAdding("pour")}>
          + Ajouter une pièce
        </button>
      </div>
      <p className="discret petit hyp-pieces-aide">
        Ajoute aussi une pièce depuis une note de lecture, une figure, une référence ou une campagne (bouton « → Hypothèse »), ou écris <code>[[{h.id}]]</code> dans une note. Sur PC, glisse une pièce
        d'une colonne à l'autre.
      </p>
      <div className="hyp-colonnes">{SENS.map(column)}</div>

      {mentions.length ? (
        <section className="carte hyp-mentions">
          <h2>
            <Icon name="lien" size={18} /> Mentionnée dans tes notes <span className="nombre-pieces">{mentions.length}</span>
          </h2>
          <p className="discret petit">Ces notes écrivent [[{h.id}]] mais ne comptent pas encore : classe-les.</p>
          <ul>
            {mentions.map((m) => (
              <li key={`${m.href}|${m.label}|${m.context}`}>
                <a className="lien-texte" href={m.href}>
                  {m.label}
                </a>
                <p className="hyp-mention-texte">
                  <RichText text={m.context} />
                </p>
                <span className="segments petits" role="group" aria-label={`Classer « ${m.label} »`}>
                  {SENS.map((s) => (
                    <button key={s} data-sens={s} onClick={() => void savePieces(h.id, withPiece(h, { ...pieceFromPlace(m), sens: s, date: today }))}>
                      {SENS_LABEL[s]}
                    </button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {h.historique.length ? (
        <section className="carte hyp-historique">
          <h2>Historique</h2>
          <ol>
            {[...h.historique].reverse().map((c, i) => (
              <li key={`${c.date}-${i}`} data-etat={statusTone(c.statut)}>
                <span className="hyp-historique-date">{c.date ? (daysBetween(c.date, today) <= 7 ? relativeDay(c.date, today) : mediumDay(c.date)) : ""}</span>
                <Status statut={c.statut} small />
                {c.note ? <span className="hyp-historique-note">{c.note}</span> : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {editing ? <HypothesisDialog hypothesis={h} question={h.question} onClose={() => setEditing(false)} /> : null}
      {adding ? <AddPiece h={h} initialSens={adding} onClose={() => setAdding(null)} /> : null}
    </div>
  );
}

// ---- Dialogs -------------------------------------------------------------------------------------

function QuestionDialog({ question, onClose }: { question?: Question; onClose: () => void }) {
  const ws = useWs();
  const today = useToday();
  const { questions, byQuestion } = research(ws);
  const [v, setV] = useState({ titre: question?.titre ?? "", detail: question?.detail ?? "", statut: question?.statut ?? "Ouverte", reponse: question?.reponse ?? "" });
  const set = (m: Partial<typeof v>) => setV((x) => ({ ...x, ...m }));
  const count = question ? (byQuestion.get(question.id) ?? []).length : 0;
  const save = async () => {
    if (!v.titre.trim()) return;
    const id =
      question?.id ??
      nextResearchId(
        "QUE",
        questions.map((q) => q.id),
      );
    const fields = { titre: v.titre.trim(), detail: v.detail.trim(), statut: v.statut, reponse: v.reponse.trim() };
    const extra = question ? {} : { ordre: Math.max(0, ...questions.map((q) => q.ordre).filter((o) => o < 999)) + 1, creee: today };
    await ws.write(researchPath(id), patchResearch<Question>(id, ws.read(researchPath(id)), { ...fields, ...extra }));
    onClose();
  };
  return (
    <Dialog
      title={question ? "Question de recherche" : "Nouvelle question de recherche"}
      onClose={onClose}
      footer={
        <>
          {question ? (
            <button
              className="bouton discret"
              onClick={() => {
                const msg = count
                  ? `Retirer cette question ? Ses ${count} hypothèse${count > 1 ? "s" : ""} resteront, « sans question ». (Elle reste dans l'historique du dépôt.)`
                  : "Retirer cette question ? (Elle reste dans l'historique du dépôt.)";
                if (confirm(msg)) void ws.remove(researchPath(question.id)).then(onClose);
              }}
            >
              Retirer
            </button>
          ) : null}
          <span className="espace" />
          <button className="bouton discret" onClick={onClose}>
            Annuler
          </button>
          <button className="bouton principal" disabled={!v.titre.trim()} onClick={() => void save()}>
            Enregistrer
          </button>
        </>
      }
    >
      <div className="formulaire">
        <label>
          La question
          <textarea rows={2} autoFocus value={v.titre} onChange={(e) => set({ titre: e.target.value })} placeholder="Les essais de laboratoire suffisent-ils à prédire… ?" />
        </label>
        <label>
          Contexte, périmètre (facultatif)
          <textarea rows={3} value={v.detail} onChange={(e) => set({ detail: e.target.value })} placeholder="Ce qu'elle couvre, ce qu'elle laisse de côté ; formules : $E^*$" />
        </label>
        <MathPreview text={`${v.titre}\n${v.detail}`} />
        {question ? (
          <>
            <label>
              État
              <select value={v.statut} onChange={(e) => set({ statut: e.target.value })}>
                {QUESTION_STATUSES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Réponse (quand tu en as une)
              <textarea rows={3} value={v.reponse} onChange={(e) => set({ reponse: e.target.value })} placeholder="Ce que la thèse répond, en quelques phrases" />
            </label>
          </>
        ) : null}
      </div>
    </Dialog>
  );
}

function HypothesisDialog({ hypothesis, question, onClose }: { hypothesis?: Hypothesis; question: string; onClose: () => void }) {
  const ws = useWs();
  const today = useToday();
  const { questions, hypotheses, byQuestion, numbers } = research(ws);
  const [v, setV] = useState({ enonce: hypothesis?.enonce ?? "", test: hypothesis?.test ?? "", question: hypothesis?.question || question });
  const set = (m: Partial<typeof v>) => setV((x) => ({ ...x, ...m }));
  const save = async () => {
    if (!v.enonce.trim()) return;
    const id =
      hypothesis?.id ??
      nextResearchId(
        "HYP",
        hypotheses.map((h) => h.id),
      );
    const moved = hypothesis && hypothesis.question !== v.question;
    const siblings = byQuestion.get(v.question) ?? [];
    const ordre = !hypothesis || moved ? Math.max(0, ...siblings.map((h) => h.ordre).filter((o) => o < 999)) + 1 : undefined;
    const fresh = hypothesis ? {} : { statut: "À tester", pieces: [], historique: [{ date: today, statut: "À tester", note: "" }], creee: today };
    await ws.write(
      researchPath(id),
      patchResearch<Hypothesis>(id, ws.read(researchPath(id)), { enonce: v.enonce.trim(), test: v.test.trim(), question: v.question, ...(ordre ? { ordre } : {}), ...fresh }),
    );
    onClose();
    if (!hypothesis) go(`#/questions/${id}`);
  };
  return (
    <Dialog
      title={hypothesis ? `Hypothèse ${numbers.get(hypothesis.id)}` : "Nouvelle hypothèse"}
      onClose={onClose}
      footer={
        <>
          {hypothesis ? (
            <button
              className="bouton discret"
              onClick={() => {
                if (confirm(`Retirer l'hypothèse ${numbers.get(hypothesis.id)} et ses ${hypothesis.pieces.length} pièce(s) ? (Elle reste dans l'historique du dépôt.)`))
                  void ws.remove(researchPath(hypothesis.id)).then(() => {
                    onClose();
                    go("#/questions");
                  });
              }}
            >
              Retirer
            </button>
          ) : null}
          <span className="espace" />
          <button className="bouton discret" onClick={onClose}>
            Annuler
          </button>
          <button className="bouton principal" disabled={!v.enonce.trim()} onClick={() => void save()}>
            Enregistrer
          </button>
        </>
      }
    >
      <div className="formulaire">
        <label>
          Question
          <select value={v.question} onChange={(e) => set({ question: e.target.value })}>
            {questions.map((q) => (
              <option key={q.id} value={q.id}>
                {numbers.get(q.id)} · {q.titre.length > 70 ? `${q.titre.slice(0, 70)}…` : q.titre}
              </option>
            ))}
            {!questions.some((q) => q.id === v.question) ? <option value={v.question}>Sans question</option> : null}
          </select>
        </label>
        <label>
          L'hypothèse, en une phrase qu'on peut vérifier
          <textarea rows={3} autoFocus value={v.enonce} onChange={(e) => set({ enonce: e.target.value })} placeholder="Le modèle 2S2P1D prédit $\sigma(T)$ à 10 % près…" />
        </label>
        <label>
          Comment la tester (facultatif)
          <textarea rows={3} value={v.test} onChange={(e) => set({ test: e.target.value })} placeholder="Essais, lectures, critère pour trancher ; [[ pour un lien" />
        </label>
        <MathPreview text={`${v.enonce}\n${v.test}`} />
      </div>
    </Dialog>
  );
}
