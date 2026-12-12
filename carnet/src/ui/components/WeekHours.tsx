import { useRef, useState } from "react";
import { mediumDay } from "../../core/dates";
import { choosePhase, setTopic, start as startFocus } from "../../core/focus";
import { journalPath } from "../../core/journal";
import { itemJson, itemPath, itemsOnDay, isTimed, nextId, type Category, type PlanningItem } from "../../core/planning";
import { agendaOn, type AgendaEvent } from "../../core/agenda";
import { appointmentItem, blockItem, blockKind, hourRange, sweptRange, layoutDay, moveBlock, moveTask, resizeBlock, snap, tasksToPlace, toMin, toTime, type BlockKind, type TaskToPlace } from "../../core/timeblocks";
import { categoryOf, noteFor, planning } from "../../core/views";
import { unlockSound } from "../../platform/alert";
import { useToday, useWs } from "../context";
import { focusAct, useFocus } from "../focus";
import { Dialog } from "./Dialog";
import { Icon } from "./Icon";

const PX = 0.9; // pixels per minute: 54 px an hour
const DAY_NAMES = ["Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam.", "Dim."];

type Dragged = { kind: "tache"; task: TaskToPlace } | { kind: "focus" } | { kind: "item"; id: string; grab: number };
type Ev = { key: string; start: number; end: number; item?: PlanningItem; outlook?: AgendaEvent };

/** The week hour by hour: appointments, Outlook, and blocks for tasks and focus sessions. */
export function WeekHours({ days, outlook, onOpen }: { days: string[]; outlook: AgendaEvent[]; onOpen: (i: PlanningItem) => void }) {
  const ws = useWs();
  const today = useToday();
  const { settings: focusCfg } = useFocus();
  const { items, categories } = planning(ws);
  const [shown, setShown] = useState(() => (days.includes(today) ? today : days[0]!));
  const [picking, setPicking] = useState<{ day: string; start: string; minutes: number | null } | null>(null);
  /** The moment being swept with the mouse on a day (minutes from midnight). */
  const [sweep, setSweep] = useState<{ day: string; from: number; to: number } | null>(null);
  const [target, setTarget] = useState<{ day: string; min: number } | null>(null);
  const [resizing, setResizing] = useState<{ id: string; end: number } | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const dragged = useRef<Dragged | null>(null);

  const evs: Record<string, Ev[]> = {};
  for (const day of days) {
    evs[day] = [
      ...itemsOnDay(items, day, categories)
        .filter(isTimed)
        .map((i) => ({ key: i.id, start: toMin(i.heureDebut), end: toMin(resizing?.id === i.id ? toTime(resizing.end) : i.heureFin), item: i })),
      ...agendaOn(outlook, day)
        .filter((e) => e.start)
        .map((e) => ({ key: `${e.uid}-${e.start}`, start: toMin(e.start), end: Math.max(toMin(e.end), toMin(e.start) + 15), outlook: e })),
    ];
  }
  const range = hourRange(Object.values(evs).flat());
  const hours = Array.from({ length: range.to - range.from }, (_, k) => range.from + k);
  const notes: Record<string, string> = {};
  for (const d of days) if (d >= today) notes[d] = d === today ? noteFor(ws, today, today).content : (ws.read(journalPath(d)) ?? "");
  const toPlace = tasksToPlace(notes, days, today, items);

  /** Day and minute under the pointer, snapped to 15 minutes. */
  const at = (x: number, y: number): { day: string; min: number } | null => {
    for (const el of body.current?.querySelectorAll<HTMLElement>("[data-heures-jour]") ?? []) {
      const r = el.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && el.offsetParent) return { day: el.dataset.heuresJour!, min: range.from * 60 + (y - r.top) / PX };
    }
    return null;
  };

  const create = async (day: string, startMin: number, minutes: number, text: string, kind: BlockKind, task?: TaskToPlace) => {
    const id = nextId(planning(ws).items.map((i) => i.id));
    await ws.write(itemPath(id), itemJson(blockItem(id, day, toTime(snap(startMin)), minutes, text, kind)));
    // A task blocked on another day (today or later) goes to that day's note.
    if (task && task.day !== day && day >= today) {
      const from = task.day === today ? noteFor(ws, today, today).content : (ws.read(journalPath(task.day)) ?? "");
      const to = day === today ? noteFor(ws, today, today).content : noteFor(ws, day, today).content;
      const r = moveTask(from, task.line, to);
      await ws.writeMany([
        { path: journalPath(task.day), content: r.from },
        { path: journalPath(day), content: r.to },
      ]);
    }
  };

  const createAppointment = async (day: string, startMin: number, minutes: number, title: string, categorie: string, lieu: string) => {
    const id = nextId(planning(ws).items.map((i) => i.id));
    await ws.write(itemPath(id), itemJson(appointmentItem(id, day, toTime(snap(startMin)), minutes, title, categorie, lieu)));
  };

  /** Press on a free moment: a click opens it (an hour), a drag sweeps the moment (mouse). */
  const startSweep = (e: React.PointerEvent<HTMLDivElement>, day: string) => {
    if (e.target !== e.currentTarget || e.button !== 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    const minAt = (y: number) => range.from * 60 + (y - r.top) / PX;
    const y0 = e.clientY;
    const from = minAt(y0);
    let to = from;
    let moved = false;
    const mouse = e.pointerType === "mouse";
    const move = (m: PointerEvent) => {
      if (!mouse) return;
      if (Math.abs(m.clientY - y0) > 6) moved = true;
      to = minAt(m.clientY);
      if (moved) setSweep({ day, from, to });
    };
    const end = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      setSweep(null);
      if (ev.type === "pointercancel") return;
      if (moved) {
        const sw = sweptRange(from, to);
        setPicking({ day, start: toTime(sw.start), minutes: sw.minutes });
      } else setPicking({ day, start: toTime(Math.floor(from / 30) * 30), minutes: null });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setTarget(null);
    const d = dragged.current;
    dragged.current = null;
    const p = at(e.clientX, e.clientY);
    if (!d || !p) return;
    if (d.kind === "tache") void create(p.day, p.min - 15, 60, d.task.text, "tache", d.task);
    else if (d.kind === "focus") void create(p.day, p.min - 15, focusCfg.focus, "", "concentration");
    else {
      const it = items.find((i) => i.id === d.id);
      if (it) void ws.write(itemPath(it.id), itemJson(moveBlock(it, p.day, toTime(snap(p.min - d.grab)))));
    }
  };

  const startResize = (e: React.PointerEvent, i: PlanningItem) => {
    e.stopPropagation();
    e.preventDefault();
    const y0 = e.clientY;
    const end0 = toMin(i.heureFin);
    let end = end0;
    const move = (m: PointerEvent) => {
      end = Math.max(toMin(i.heureDebut) + 15, snap(end0 + (m.clientY - y0) / PX));
      setResizing({ id: i.id, end });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setResizing(null);
      if (end !== end0) void ws.write(itemPath(i.id), itemJson(resizeBlock(i, toTime(end))));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const focusOn = (i: PlanningItem) => {
    unlockSound();
    focusAct((x) => setTopic(x, i.titre.replace(/^Concentration( — )?/, "")));
    focusAct((x, cfg, now) => startFocus(x.phase === "focus" ? x : choosePhase(x, "focus", cfg), now));
    location.hash = "#/concentration";
  };

  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();

  return (
    <div className="heures-cadre">
      <div className="heures-jours-tel" role="tablist" aria-label="Jour affiché">
        {days.map((d, n) => (
          <button key={d} role="tab" aria-selected={shown === d} className={`${shown === d ? "actif" : ""}${d === today ? " aujourdhui" : ""}`} onClick={() => setShown(d)}>
            <span>{DAY_NAMES[n]}</span> <strong>{Number(d.slice(8))}</strong>
          </button>
        ))}
      </div>
      <div className="heures" style={{ ["--hauteur" as string]: `${(range.to - range.from) * 60 * PX}px` }}>
        <div className="heures-tete">
          <span aria-hidden />
          {days.map((d, n) => (
            <a key={d} href={`#/jour/${d}`} className={`${d === today ? "aujourdhui" : ""}${d === shown ? " montre" : ""}`}>
              {DAY_NAMES[n]} <strong>{Number(d.slice(8))}</strong>
            </a>
          ))}
        </div>
        <div
          className="heures-corps"
          ref={body}
          onDragOver={(e) => {
            const p = at(e.clientX, e.clientY);
            if (!p || !dragged.current) return;
            e.preventDefault();
            const lead = dragged.current.kind === "item" ? dragged.current.grab : 15;
            setTarget({ day: p.day, min: snap(p.min - lead) });
          }}
          onDragLeave={(e) => {
            if (!body.current?.contains(e.relatedTarget as Node | null)) setTarget(null);
          }}
          onDrop={onDrop}
        >
          <div className="heures-echelle" aria-hidden>
            {hours.map((h) => (
              <span key={h} style={{ top: (h - range.from) * 60 * PX }}>
                {h}:00
              </span>
            ))}
          </div>
          {days.map((day) => (
            <div
              key={day}
              className={`heures-jour${day === today ? " aujourdhui" : ""}${day === shown ? " montre" : ""}`}
              data-heures-jour={day}
              onPointerDown={(e) => startSweep(e, day)}
              role="group"
              aria-label={`Ajouter un rendez-vous ou bloquer un moment le ${mediumDay(day)}`}
            >
              {sweep?.day === day
                ? (() => {
                    const sw = sweptRange(sweep.from, sweep.to);
                    return (
                      <span className="heures-selection" style={{ top: (sw.start - range.from * 60) * PX, height: sw.minutes * PX }} aria-hidden>
                        {toTime(sw.start)}–{toTime(sw.start + sw.minutes)}
                      </span>
                    );
                  })()
                : null}
              {day === today && nowMin >= range.from * 60 && nowMin <= range.to * 60 ? <span className="heures-maintenant" style={{ top: (nowMin - range.from * 60) * PX }} aria-hidden /> : null}
              {target?.day === day ? <span className="heures-cible" style={{ top: (target.min - range.from * 60) * PX, height: 60 * PX }} aria-hidden /> : null}
              {layoutDay(evs[day]!.map((x) => ({ item: x, start: x.start, end: x.end }))).map(({ item: x, lane, lanes }) => {
                const style = {
                  top: (x.start - range.from * 60) * PX,
                  height: Math.max(18, (x.end - x.start) * PX - 2),
                  left: `calc(${(lane / lanes) * 100}% + 2px)`,
                  width: `calc(${100 / lanes}% - 4px)`,
                };
                if (x.outlook) {
                  return (
                    <div key={x.key} className="heures-ev outlook" style={style} title={`Outlook : ${x.outlook.title}${x.outlook.location ? ` — ${x.outlook.location}` : ""}`}>
                      <span className="heures-ev-heure">
                        {x.outlook.start}–{x.outlook.end}
                      </span>
                      <span className="heures-ev-titre">{x.outlook.title}</span>
                    </div>
                  );
                }
                const i = x.item!;
                const kind = blockKind(i);
                return (
                  <div
                    key={x.key}
                    className={`heures-ev${kind ? ` bloc ${kind}` : ""}${resizing?.id === i.id ? " redim" : ""}`}
                    style={{ ...style, ["--couleur" as string]: kind ? undefined : (categoryOf(categories, i.categorie)?.couleur ?? "var(--accent)") }}
                    draggable
                    onDragStart={(e) => {
                      const r = e.currentTarget.getBoundingClientRect();
                      dragged.current = { kind: "item", id: i.id, grab: (e.clientY - r.top) / PX };
                      e.dataTransfer.setData("text/plain", i.titre);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                  >
                    <button className="heures-ev-ouvrir" onClick={() => onOpen(i)} title={`${i.titre} (${i.heureDebut}–${resizing?.id === i.id ? toTime(resizing.end) : i.heureFin})`}>
                      <span className="heures-ev-heure">
                        {i.heureDebut}–{resizing?.id === i.id ? toTime(resizing.end) : i.heureFin}
                      </span>
                      <span className="heures-ev-titre">{i.titre}</span>
                    </button>
                    {kind === "concentration" && day === today ? (
                      <button className="heures-ev-lancer" onClick={() => focusOn(i)} aria-label={`Démarrer la session : ${i.titre}`} title="Démarrer la session">
                        <Icon name="minuteur" size={14} />
                      </button>
                    ) : null}
                    <span className="heures-ev-poignee" onPointerDown={(e) => startResize(e, i)} aria-hidden title="Tirer pour changer la durée" />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <aside className="a-placer carte">
        <h2>À placer</h2>
        <p className="discret petit">Glisser sur l'agenda, ou toucher une heure libre (un rendez-vous, une tâche, une session). À la souris, tirer sur une journée choisit la durée.</p>
        <ul>
          <li>
            <span
              className="a-placer-puce concentration"
              draggable
              onDragStart={(e) => {
                dragged.current = { kind: "focus" };
                e.dataTransfer.setData("text/plain", "Concentration");
              }}
            >
              <Icon name="minuteur" size={16} /> Session de concentration · {focusCfg.focus} min
            </span>
          </li>
          {toPlace.map((t) => (
            <li key={`${t.day}-${t.line}`}>
              <span
                className="a-placer-puce"
                draggable
                onDragStart={(e) => {
                  dragged.current = { kind: "tache", task: t };
                  e.dataTransfer.setData("text/plain", t.text);
                }}
                title={t.day === today ? "Tâche d'aujourd'hui" : `Tâche du ${mediumDay(t.day)}`}
              >
                <Icon name="tache" size={16} /> {t.text}
                {t.day !== today ? <span className="discret petit"> · {mediumDay(t.day)}</span> : null}
              </span>
            </li>
          ))}
        </ul>
        {!toPlace.length ? <p className="discret petit">Toutes les tâches de la semaine ont leur moment.</p> : null}
      </aside>

      {picking ? (
        <MomentPicker
          day={picking.day}
          start={picking.start}
          swept={picking.minutes}
          tasks={toPlace}
          categories={categories}
          focusMinutes={focusCfg.focus}
          onAppointment={(title, minutes, categorie, lieu) => {
            void createAppointment(picking.day, toMin(picking.start), minutes, title, categorie, lieu);
            setPicking(null);
          }}
          onPick={(text, kind, minutes, task) => {
            void create(picking.day, toMin(picking.start), minutes, text, kind, task);
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      ) : null}
    </div>
  );
}

const LENGTHS = [15, 30, 45, 60, 90, 120, 180, 240];
const lengthLabel = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ""}`);

type Mode = "rdv" | "tache" | "concentration";

/** A free moment of the week: an appointment (by default), a task or a focus session. */
function MomentPicker({
  day,
  start,
  swept,
  tasks,
  categories,
  focusMinutes,
  onAppointment,
  onPick,
  onClose,
}: {
  day: string;
  start: string;
  /** Length swept with the mouse (null: a click). */
  swept: number | null;
  tasks: TaskToPlace[];
  categories: readonly Category[];
  focusMinutes: number;
  onAppointment: (title: string, minutes: number, categorie: string, lieu: string) => void;
  onPick: (text: string, kind: BlockKind, minutes: number, task?: TaskToPlace) => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<Mode>("rdv");
  const [minutes, setMinutes] = useState(swept ?? 60);
  const [text, setText] = useState("");
  const [lieu, setLieu] = useState("");
  const active = categories.filter((c) => c.active);
  const [categorie, setCategorie] = useState(() => (active.some((c) => c.id === "reunion") ? "reunion" : (active[0]?.id ?? "")));
  const lengths = LENGTHS.includes(minutes) ? LENGTHS : [...LENGTHS, minutes].sort((a, b) => a - b);
  const length = mode === "concentration" && minutes === 60 && swept === null ? focusMinutes : minutes;
  const end = toTime(Math.min(toMin(start) + length, 23 * 60 + 59));
  return (
    <Dialog title={`Le ${mediumDay(day)}, ${start}–${end}`} onClose={onClose}>
      <div className="bloc-choix">
        <div className="segments moment-mode" role="group" aria-label="Que mettre à ce moment">
          {(
            [
              ["rdv", "Rendez-vous"],
              ["tache", "Tâche"],
              ["concentration", "Concentration"],
            ] as const
          ).map(([m, label]) => (
            <button key={m} type="button" className={mode === m ? "actif" : ""} aria-pressed={mode === m} onClick={() => setMode(m)}>
              {label}
            </button>
          ))}
        </div>
        <label>
          Durée
          <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
            {lengths.map((m) => (
              <option key={m} value={m}>
                {lengthLabel(m)}
              </option>
            ))}
          </select>
        </label>
        {mode === "rdv" ? (
          <form
            className="moment-rdv"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) onAppointment(text, minutes, categorie, lieu);
            }}
          >
            <label>
              Quoi
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Réunion avec le directeur, séminaire…" />
            </label>
            <div className="ligne">
              <label>
                <span>
                  Où <span className="discret">(facultatif)</span>
                </span>
                <input value={lieu} onChange={(e) => setLieu(e.target.value)} placeholder="Bureau, salle, visio…" />
              </label>
              {active.length ? (
                <label>
                  Catégorie
                  <select value={categorie} onChange={(e) => setCategorie(e.target.value)}>
                    {active.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nom}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
            <button className="bouton principal" type="submit" disabled={!text.trim()}>
              Ajouter le rendez-vous
            </button>
          </form>
        ) : (
          <>
            {mode === "tache" && tasks.length ? (
              <>
                <p className="petit discret">Une tâche de la semaine :</p>
                <ul className="bloc-taches">
                  {tasks.map((t) => (
                    <li key={`${t.day}-${t.line}`}>
                      <button className="bouton" onClick={() => onPick(t.text, "tache", length, t)}>
                        <Icon name="tache" size={16} /> {t.text}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <form
              className="ligne"
              onSubmit={(e) => {
                e.preventDefault();
                if (text.trim() || mode === "concentration") onPick(text, mode === "concentration" ? "concentration" : "tache", length);
              }}
            >
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder={mode === "concentration" ? "Sujet (facultatif)" : "Autre chose…"} aria-label={mode === "concentration" ? "Sujet de la session" : "Autre chose à bloquer"} />
              <button className="bouton principal" type="submit" disabled={!text.trim() && mode !== "concentration"}>
                Bloquer
              </button>
            </form>
          </>
        )}
      </div>
    </Dialog>
  );
}
