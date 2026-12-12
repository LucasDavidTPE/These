import { useMemo, useState } from "react";
import { dayTitle, daysBetween, relativeDay, shiftDay, shortDay } from "../../core/dates";
import { focusLines, journalPath, notesSection, setNotesSection, tasks } from "../../core/journal";
import { glance, greeting, type GlanceChip } from "../../core/welcome";
import { isClosed } from "../../core/closing";
import { blockKind } from "../../core/timeblocks";
import { choosePhase, minutesText, setTopic, start } from "../../core/focus";
import { plural } from "../../core/text";
import { unlockSound } from "../../platform/alert";
import { focusAct } from "../focus";
import { deadlines, itemsOnDay, isMilestone, isTimed, type PlanningItem } from "../../core/planning";
import { AGENDA_PATH, agendaBetween } from "../../core/agenda";
import { citation, onShelf, rank } from "../../core/library";
import { libraryNotes, noteExcerpt, noteToRecall } from "../../core/annotations/library";
import { lastPage } from "../../platform/prefs";
import { isUrgent, requestAlert } from "../../core/requests";
import { captures, categoryOf, library, noteFor, planning, requests } from "../../core/views";
import { useToday, useWs } from "../context";
import { GettingStarted } from "../components/GettingStarted";
import { WhatsNew } from "../components/WhatsNew";
import { FileHistory } from "../components/FileHistory";
import { Icon } from "../components/Icon";
import { ItemDialog } from "../components/ItemDialog";
import { Markdown, MathPreview } from "../components/Markdown";
import { Backlinks } from "../components/Places";
import { EvidenceBar } from "../components/Evidence";
import { DeleteButton } from "../components/Deletion";
import { go } from "../router";
import { TaskList } from "../components/TaskList";

const CHIP_ICON: Record<GlanceChip["kind"], string> = { taches: "tache", reunions: "semaine", concentration: "minuteur", echeance: "echeances" };

/** One day: tasks, what the planning holds, notes. Today also shows deadlines and the inbox. */
/** In December and early January, Today points to the year in review (the year that ends or just ended). */
const reviewYear = (day: string) => (day.slice(5, 7) === "12" ? Number(day.slice(0, 4)) : day.slice(5, 7) === "01" && day.slice(8) <= "15" ? Number(day.slice(0, 4)) - 1 : 0);

export function DayPage({ day: wanted }: { day?: string }) {
  const ws = useWs();
  const today = useToday();
  const day = wanted ?? today;
  const isToday = day === today;
  const note = noteFor(ws, day, today);
  const focus = focusLines(note.content);
  const { items, categories } = planning(ws);
  const onDay = itemsOnDay(items, day, categories);
  const ics = ws.read(AGENDA_PATH);
  const outlook = useMemo(() => (ics ? agendaBetween(ics, day, day) : []), [ics, day]);
  const coming = isToday ? deadlines(items, today, 30).slice(0, 6) : [];
  const inbox = isToday ? captures(ws).length : 0;
  const lib = isToday ? library(ws) : null;
  const ranked = lib ? rank(lib.refs, lib.params, today) : [];
  const urgentRequests = lib ? requests(ws).filter((d) => isUrgent(requestAlert(d, lib.params, today))) : [];
  const reading = [...ranked.filter((r) => r.ref.statut === "En cours"), ...ranked.filter((r) => onShelf(r.ref, "a-lire")).slice(0, 3)];
  const recall = isToday ? noteToRecall(libraryNotes(ws), today) : null;
  const [open, setOpen] = useState<PlanningItem | "new" | null>(null);
  const [editingNotes, setEditingNotes] = useState<string | null>(null);
  const [editingAll, setEditingAll] = useState<string | null>(null);
  const [history, setHistory] = useState(false);

  const save = (md: string) => ws.write(journalPath(day), md);

  const allTasks = tasks(note.content);
  const next = coming[0];
  const chips = isToday
    ? glance({
        open: allTasks.filter((t) => !t.done).length,
        done: allTasks.filter((t) => t.done).length,
        meetings: outlook.length + onDay.filter((i) => isTimed(i)).length,
        focus: focus.reduce((n, f) => n + f.minutes, 0),
        next: next ? { title: next.item.titre, days: daysBetween(today, next.day) } : null,
      })
    : [];

  return (
    <div className="page">
      {isToday ? (
        <header className="accueil">
          <svg className="accueil-motif" viewBox="0 0 320 200" aria-hidden focusable="false">
            {[0, 1, 2, 3, 4, 5, 6].map((k) => (
              <path key={k} d={`M${-20 + k * 6} ${200 - k * 4} C ${60 + k * 10} ${120 - k * 14}, ${150 + k * 8} ${190 - k * 18}, ${340} ${40 + k * 16}`} />
            ))}
          </svg>
          <div className="accueil-texte">
            <p className="accueil-salut">{greeting(new Date().getHours())}</p>
            <h1>
              {dayTitle(day)
                .replace(/ \d{4}$/, "")
                .replace(/^./, (c) => c.toUpperCase())}
            </h1>
            {chips.length ? (
              <ul className="accueil-puces">
                {chips.map((c) => (
                  <li key={c.kind} className={`accueil-puce ${c.kind}`}>
                    <Icon name={CHIP_ICON[c.kind]} size={16} />
                    {c.text}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="accueil-vide">Une page blanche : ajoute une première tâche ci-dessous.</p>
            )}
            <div className="accueil-liens">
              {isClosed(note.content) ? (
                <a className="accueil-soir fermee" href="#/soir">
                  <Icon name="lune" size={16} /> Journée fermée
                </a>
              ) : new Date().getHours() >= 16 ? (
                <a className="accueil-soir" href="#/soir">
                  <Icon name="lune" size={16} /> Fermer la journée
                </a>
              ) : null}
              {reviewYear(day) ? (
                <a className="accueil-soir annee" href={`#/annee/${reviewYear(day)}`}>
                  <Icon name="tableau" size={16} /> Ta thèse en {reviewYear(day)}
                </a>
              ) : null}
            </div>
          </div>
          <div className="accueil-nav">
            <a className="icone" href="#/soir" aria-label="Fermer la journée" title="Fermer la journée">
              <Icon name="lune" />
            </a>
            <a className="icone" href={`#/jour/${shiftDay(day, -1)}`} aria-label="Jour précédent">
              <Icon name="gauche" />
            </a>
            <a className="icone" href={`#/jour/${shiftDay(day, 1)}`} aria-label="Jour suivant">
              <Icon name="droite" />
            </a>
          </div>
        </header>
      ) : null}
      {!isToday ? (
        <header className="page-tete">
          <a className="icone" href={`#/jour/${shiftDay(day, -1)}`} aria-label="Jour précédent">
            <Icon name="gauche" />
          </a>
          <div className="page-titre">
            <h1>{isToday ? "Aujourd'hui" : dayTitle(day).replace(/^./, (c) => c.toUpperCase())}</h1>
            <p className="discret">{isToday ? dayTitle(day) : relativeDay(day, today)}</p>
          </div>
          <a className="icone" href={`#/jour/${shiftDay(day, 1)}`} aria-label="Jour suivant">
            <Icon name="droite" />
          </a>
          {!isToday ? (
            <a className="bouton petit" href="#/">
              Aujourd'hui
            </a>
          ) : null}
        </header>
      ) : null}

      {isToday ? <WhatsNew /> : null}
      {isToday ? <GettingStarted /> : null}

      {inbox > 0 ? (
        <a className="bandeau" href="#/boite">
          <Icon name="boite" /> {inbox} capture{inbox > 1 ? "s" : ""} à trier
        </a>
      ) : null}

      <div className="colonnes grille-jour">
        <section className="carte zone-faire">
          <h2>À faire</h2>
          <TaskList
            md={note.content}
            onChange={(md) => void save(md)}
            onFocus={
              isToday
                ? (t) => {
                    unlockSound();
                    focusAct((x) => setTopic(x, t));
                    // A focus session goes on (or resumes); during a break, a new session starts.
                    focusAct((x, cfg, now) => start(x.phase === "focus" ? x : choosePhase(x, "focus", cfg), now));
                    location.hash = "#/concentration";
                  }
                : undefined
            }
          />
          {focus.length ? (
            <a className="jour-concentration petit" href="#/concentration" title="Les sessions de concentration de ce jour">
              <Icon name="minuteur" size={16} /> {plural(focus.length, "session")} de concentration · {minutesText(focus.reduce((n, f) => n + f.minutes, 0))}
            </a>
          ) : null}
        </section>

        <div className="pile zone-droite">
          <section className="carte">
            <div className="carte-tete">
              <h2>Planning</h2>
              <button className="bouton petit" onClick={() => setOpen("new")}>
                + Ajouter
              </button>
            </div>
            {onDay.length === 0 && outlook.length === 0 ? <p className="discret">Rien au planning ce jour-là.</p> : null}
            <ul className="elements">
              {outlook.map((e) => (
                <li key={`${e.uid}-${e.day}-${e.start}`}>
                  <div className="element outlook" title={e.location ? `${e.title} — ${e.location}` : e.title}>
                    <span className="element-quand">{e.start ? `${e.start}–${e.end}` : "journée"}</span>
                    <span className="element-titre">
                      {e.title}
                      {e.location ? <span className="discret petit"> · {e.location}</span> : null}
                    </span>
                    <span className="genre">Outlook</span>
                  </div>
                </li>
              ))}
              {onDay.map((i) => {
                const kind = blockKind(i);
                return (
                  <li key={i.id} className={kind ? "avec-action" : undefined}>
                    <button
                      className={`element${kind ? ` bloc ${kind}` : ""}`}
                      onClick={() => setOpen(i)}
                      style={{
                        ["--couleur" as string]: kind === "concentration" ? "var(--ton-temps)" : kind ? "var(--ton-lecture)" : (categoryOf(categories, i.categorie)?.couleur ?? "var(--accent)"),
                      }}
                    >
                      <span className="element-quand">{i.heureDebut ? `${i.heureDebut}–${i.heureFin}` : isMilestone(i) ? "◆ échéance" : "journée"}</span>
                      <span className="element-titre">{i.titre}</span>
                    </button>
                    {kind === "concentration" && isToday ? (
                      <button
                        className="icone element-lancer"
                        aria-label={`Démarrer la session : ${i.titre}`}
                        title="Démarrer la session"
                        onClick={() => {
                          unlockSound();
                          focusAct((x) => setTopic(x, i.titre.replace(/^Concentration( — )?/, "")));
                          focusAct((x, cfg, now) => start(x.phase === "focus" ? x : choosePhase(x, "focus", cfg), now));
                          location.hash = "#/concentration";
                        }}
                      >
                        <Icon name="minuteur" size={18} />
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>

          {coming.length ? (
            <section className="carte">
              <h2>Échéances</h2>
              <ul className="echeances">
                {coming.map((d) => (
                  <li key={d.item.id + d.kind}>
                    <button className="lien-texte" onClick={() => setOpen(d.item)}>
                      <span className="echeance-date">{shortDay(d.day)}</span>
                      <span className="echeance-rel discret">{relativeDay(d.day, today)}</span>
                      <span className="echeance-titre">
                        {d.kind === "fin" ? "Fin : " : "◆ "}
                        {d.item.titre}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <a href="#/echeances" className="petit">
                Toutes les échéances →
              </a>
            </section>
          ) : null}

          {reading.length || recall ? (
            <section className="carte">
              <h2>À lire</h2>
              <ul className="echeances">
                {reading.map((r) => {
                  // Started on this device: straight back to the page reached.
                  const at = r.ref.statut === "En cours" ? lastPage(r.ref.id) : 1;
                  return (
                    <li key={r.ref.id}>
                      <a className="lien-texte lecture" href={at > 1 ? `#/lire/${r.ref.id}` : `#/lectures/${r.ref.id}`} title={at > 1 ? "Reprendre la lecture là où tu t'es arrêté" : undefined}>
                        <span className="echeance-date">{r.citation}</span>
                        <span className="echeance-rel discret">
                          {r.ref.statut === "En cours" ? (at > 1 ? `reprendre p. ${at}` : "en cours") : r.state === "EN RETARD" ? "en retard" : r.hours ? `≈ ${r.hours} h` : ""}
                        </span>
                        <span className="echeance-titre deux-lignes">{r.ref.titre}</span>
                      </a>
                    </li>
                  );
                })}
              </ul>
              {recall ? (
                <a className="a-relire" href={`#/lire/${recall.refId}?note=${recall.a.id}`} title="Une de tes notes d'il y a quelque temps, pour qu'elle ne se perde pas">
                  <span className="discret petit">À relire · {recall.ref ? citation(recall.ref) || recall.refId : recall.refId}</span>
                  <span className="petit">{noteExcerpt(recall.a, 160)}</span>
                </a>
              ) : null}
              {urgentRequests.length ? (
                <a href="#/demandes" className="petit attention">
                  {urgentRequests.length} demande{urgentRequests.length > 1 ? "s" : ""} de document à envoyer ou relancer →
                </a>
              ) : null}
              <a href="#/lectures" className="petit">
                Toutes les lectures →
              </a>
            </section>
          ) : null}
        </div>

        <section className="carte zone-notes">
          <div className="carte-tete">
            <h2>Notes</h2>
            {editingNotes === null && editingAll === null ? (
              <span>
                <button className="bouton petit" onClick={() => setEditingNotes(notesSection(note.content))}>
                  <Icon name="crayon" size={16} /> Écrire
                </button>{" "}
                <button className="bouton petit discret" onClick={() => setEditingAll(note.content)} title="Modifier toute la note en Markdown">
                  Toute la note
                </button>{" "}
                <button className="bouton petit discret" onClick={() => setHistory(true)} title="Les versions envoyées de cette note, à relire ou remettre">
                  Versions
                </button>
              </span>
            ) : null}
          </div>
          {editingNotes !== null ? (
            <div className="edition">
              <textarea
                autoFocus
                rows={8}
                value={editingNotes}
                onChange={(e) => setEditingNotes(e.target.value)}
                placeholder="Ce qui s'est passé, une idée, un résultat… (Markdown ; formules : $E^*$ ; [[ pour un lien)"
              />
              <MathPreview text={editingNotes} />
              <div className="actions">
                <button className="bouton" onClick={() => setEditingNotes(null)}>
                  Annuler
                </button>
                <button
                  className="bouton principal"
                  onClick={() => {
                    void save(setNotesSection(note.content, editingNotes));
                    setEditingNotes(null);
                  }}
                >
                  Enregistrer
                </button>
              </div>
            </div>
          ) : editingAll !== null ? (
            <div className="edition">
              <textarea autoFocus rows={16} className="mono" value={editingAll} onChange={(e) => setEditingAll(e.target.value)} />
              <MathPreview text={editingAll} />
              <div className="actions">
                <button className="bouton" onClick={() => setEditingAll(null)}>
                  Annuler
                </button>
                <button
                  className="bouton principal"
                  onClick={() => {
                    void save(editingAll);
                    setEditingAll(null);
                  }}
                >
                  Enregistrer
                </button>
              </div>
            </div>
          ) : notesSection(note.content) ? (
            <Markdown text={notesSection(note.content)} />
          ) : (
            <p className="discret">Pas de note {isToday ? "pour l'instant" : "ce jour-là"}.</p>
          )}
        </section>
      </div>

      <EvidenceBar cible={day} />
      <Backlinks keys={[day]} title="Ce jour est cité dans" />
      {note.exists ? <DeleteButton bottom small target={{ kind: "jour", key: day }} label="Supprimer la note du jour…" after={() => go("#/journal")} reopen={`#/jour/${day}`} /> : null}

      {open ? <ItemDialog item={open === "new" ? undefined : open} day={day} onClose={() => setOpen(null)} /> : null}
      {history ? <FileHistory path={journalPath(day)} title={dayTitle(day)} onClose={() => setHistory(false)} /> : null}
    </div>
  );
}
