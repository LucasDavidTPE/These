import { useRef, useState } from "react";
import { mediumDay } from "../../core/dates";
import { choosePhase, setTopic, start as startFocus } from "../../core/focus";
import { journalPath } from "../../core/journal";
import { itemJson, itemPath, itemsOnDay, isTimed, nextId, type PlanningItem } from "../../core/planning";
import { agendaOn, type AgendaEvent } from "../../core/agenda";
import { blockItem, blockKind, hourRange, layoutDay, moveBlock, moveTask, resizeBlock, snap, tasksToPlace, toMin, toTime, type BlockKind, type TaskToPlace } from "../../core/timeblocks";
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
  const [picking, setPicking] = useState<{ day: string; start: string } | null>(null);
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
        <div className="heures-tete" aria-hidden>
          <span />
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
              onClick={(e) => {
                if (e.target !== e.currentTarget) return;
                const r = e.currentTarget.getBoundingClientRect();
                const min = range.from * 60 + (e.clientY - r.top) / PX;
                setPicking({ day, start: toTime(Math.floor(min / 30) * 30) });
              }}
              aria-label={`Bloquer un moment le ${mediumDay(day)}`}
            >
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
        <p className="discret petit">Glisser sur l'agenda, ou toucher une heure libre.</p>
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
        <BlockPicker
          day={picking.day}
          start={picking.start}
          tasks={toPlace}
          focusMinutes={focusCfg.focus}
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

const LENGTHS = [30, 45, 60, 90, 120, 180];

function BlockPicker({
  day,
  start,
  tasks,
  focusMinutes,
  onPick,
  onClose,
}: {
  day: string;
  start: string;
  tasks: TaskToPlace[];
  focusMinutes: number;
  onPick: (text: string, kind: BlockKind, minutes: number, task?: TaskToPlace) => void;
  onClose: () => void;
}) {
  const [minutes, setMinutes] = useState(60);
  const [focus, setFocus] = useState(false);
  const [text, setText] = useState("");
  const kind: BlockKind = focus ? "concentration" : "tache";
  const length = focus && minutes === 60 ? focusMinutes : minutes;
  return (
    <Dialog title={`Le ${mediumDay(day)} à ${start}`} onClose={onClose}>
      <div className="bloc-choix">
        <div className="ligne">
          <label>
            Durée
            <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
              {LENGTHS.map((m) => (
                <option key={m} value={m}>
                  {m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ""}`}
                </option>
              ))}
            </select>
          </label>
          <label className="case">
            <input type="checkbox" checked={focus} onChange={(e) => setFocus(e.target.checked)} /> En session de concentration
          </label>
        </div>
        {tasks.length ? (
          <>
            <p className="petit discret">Une tâche de la semaine :</p>
            <ul className="bloc-taches">
              {tasks.map((t) => (
                <li key={`${t.day}-${t.line}`}>
                  <button className="bouton" onClick={() => onPick(t.text, kind, length, t)}>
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
            if (text.trim() || focus) onPick(text, kind, length);
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={focus ? "Sujet (facultatif)" : "Autre chose…"} aria-label="Autre chose à bloquer" />
          <button className="bouton principal" type="submit" disabled={!text.trim() && !focus}>
            Bloquer
          </button>
        </form>
      </div>
    </Dialog>
  );
}
