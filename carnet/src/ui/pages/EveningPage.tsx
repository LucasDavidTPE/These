import { useState } from "react";
import { closeDay, closingOf, nextWorkday, type Fate } from "../../core/closing";
import { dayTitle, shiftDay, shortDay } from "../../core/dates";
import { addTask, focusLines, journalPath, openTasks, tasks } from "../../core/journal";
import { minutesText } from "../../core/focus";
import { capturePath } from "../../core/inbox";
import { deadlines, itemsOnDay, isMilestone } from "../../core/planning";
import { AGENDA_PATH, agendaBetween } from "../../core/agenda";
import { plural } from "../../core/text";
import { noteFor, planning } from "../../core/views";
import { useToday, useWs } from "../context";
import { Icon } from "../components/Icon";

const capital = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

/** The evening ritual: what was done, what becomes of the rest, a sentence, a look at tomorrow. */
export function EveningPage() {
  const ws = useWs();
  const today = useToday();
  const note = noteFor(ws, today, today).content;
  const all = tasks(note);
  const done = all.filter((t) => t.done);
  const open = all.filter((t) => !t.done);
  const focus = focusLines(note).reduce((n, f) => n + f.minutes, 0);
  const closing = closingOf(note);
  const next = nextWorkday(today);
  const nextName = next === shiftDay(today, 1) ? "Demain" : capital(dayTitle(next).split(" ")[0]!);
  const { items, categories } = planning(ws);
  const ics = ws.read(AGENDA_PATH);
  const outlook = ics ? agendaBetween(ics, next, next) : [];
  const onNext = itemsOnDay(items, next, categories);
  const soon = deadlines(items, next, 3);
  const nextNote = ws.read(journalPath(next));
  const planned = nextNote ? openTasks(nextNote).map((t) => t.text) : [];

  const [fates, setFates] = useState<Record<number, Fate>>({});
  const [sentence, setSentence] = useState("");
  const [first, setFirst] = useState("");
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState<{ tomorrow: number; later: number; dropped: number } | null>(null);

  const fateOf = (line: number): Fate => fates[line] ?? "demain";
  const going = open.filter((t) => fateOf(t.line) === "demain").map((t) => t.text);

  const close = async () => {
    setBusy(true);
    try {
      const r = closeDay(note, fates, sentence);
      await ws.write(journalPath(today), r.today);
      // Tomorrow's note now (with its recurring tasks), plus what was carried and the first thing.
      let md = noteFor(ws, next, next).content;
      const has = new Set(openTasks(md).map((t) => t.text.toLowerCase()));
      const adds = [...r.tomorrow, first].map((t) => t.trim()).filter((t) => t && !has.has(t.toLowerCase()));
      for (const t of adds) md = addTask(md, t);
      if (adds.length) await ws.write(journalPath(next), md);
      for (const t of r.later)
        await ws.write(
          capturePath(new Date(), (p) => ws.exists(p)),
          `${t}\n`,
        );
      setFinished({ tomorrow: r.tomorrow.length, later: r.later.length, dropped: open.filter((t) => fateOf(t.line) === "abandon").length });
      setSentence("");
      setFirst("");
      setFates({});
    } finally {
      setBusy(false);
    }
  };

  if (finished) {
    return (
      <div className="page">
        <section className="accueil soir soir-fini">
          <Icon name="lune" size={40} />
          <div className="accueil-texte">
            <p className="accueil-salut">Journée fermée</p>
            <h1>Bonne soirée</h1>
            <ul className="accueil-puces">
              <li className="accueil-puce">
                <Icon name="tache" size={16} /> {plural(done.length, "tâche faite", "tâches faites")}
              </li>
              {focus ? (
                <li className="accueil-puce">
                  <Icon name="minuteur" size={16} /> {minutesText(focus)} de concentration
                </li>
              ) : null}
              {finished.tomorrow ? (
                <li className="accueil-puce">
                  <Icon name="droite" size={16} /> {plural(finished.tomorrow, "tâche")} pour {nextName.toLowerCase()}
                </li>
              ) : null}
              {finished.later ? (
                <li className="accueil-puce">
                  <Icon name="boite" size={16} /> {finished.later} dans la boîte
                </li>
              ) : null}
            </ul>
          </div>
        </section>
        <div className="actions gauche">
          <a className="bouton principal" href={`#/jour/${next}`}>
            Voir {nextName.toLowerCase()}
          </a>
          <a className="bouton" href="#/">
            Retour à aujourd'hui
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="page soir-page">
      <header className="accueil soir">
        <svg className="accueil-motif" viewBox="0 0 320 200" aria-hidden focusable="false">
          {[
            [40, 40],
            [120, 22],
            [200, 60],
            [270, 30],
            [160, 120],
            [250, 140],
            [90, 150],
          ].map(([x, y], k) => (
            <circle key={k} cx={x} cy={y} r={k % 3 ? 1.4 : 2.2} />
          ))}
        </svg>
        <div className="accueil-texte">
          <p className="accueil-salut">Fermer la journée</p>
          <h1>{capital(dayTitle(today).replace(/ \d{4}$/, ""))}</h1>
          <p className="accueil-vide">Deux minutes pour poser la journée : demain commence propre.</p>
        </div>
        <a className="icone" href="#/" aria-label="Retour à aujourd'hui">
          <Icon name="fermer" />
        </a>
      </header>

      {closing ? (
        <p className="bandeau soir-deja">
          <Icon name="lune" /> Journée déjà fermée
          {closing.reported.length ? ` · ${plural(closing.reported.length, "tâche reportée", "tâches reportées")}` : ""}
          {closing.later.length ? ` · ${closing.later.length} dans la boîte` : ""}. {open.length ? "Ce qui a été ajouté depuis peut l'être aussi." : ""}
        </p>
      ) : null}

      <section className="carte soir-etape">
        <h2>
          <span className="soir-numero">1</span> Ce que tu as fait
        </h2>
        {done.length ? (
          <ul className="soir-faites">
            {done.map((t) => (
              <li key={t.line}>
                <Icon name="tache" size={18} /> {t.text}
              </li>
            ))}
          </ul>
        ) : (
          <p className="discret">Aucune tâche cochée aujourd'hui. Ça arrive : lire, réfléchir, attendre un essai, c'est aussi avancer.</p>
        )}
        {focus ? (
          <p className="soir-focus">
            <Icon name="minuteur" size={18} /> {minutesText(focus)} de concentration
          </p>
        ) : null}
      </section>

      <section className="carte soir-etape">
        <h2>
          <span className="soir-numero">2</span> Ce qui reste
        </h2>
        {open.length ? (
          <ul className="soir-reste">
            {open.map((t) => (
              <li key={t.line}>
                <span className={`soir-tache ${fateOf(t.line)}`}>{t.text}</span>
                <div className="segments petits" role="group" aria-label={`Que faire de : ${t.text}`}>
                  {(
                    [
                      ["demain", nextName],
                      ["plus-tard", "Plus tard"],
                      ["abandon", "Abandon"],
                      ["fait", "Fait"],
                    ] as [Fate, string][]
                  ).map(([f, label]) => (
                    <button key={f} type="button" className={fateOf(t.line) === f ? "actif" : ""} aria-pressed={fateOf(t.line) === f} onClick={() => setFates((x) => ({ ...x, [t.line]: f }))}>
                      {label}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="discret">Rien ne reste : tout est fait.</p>
        )}
        {open.length ? <p className="petit discret">« Plus tard » range la tâche dans la Boîte ; « Abandon » la retire (la trace reste dans la note du jour).</p> : null}
      </section>

      <section className="carte soir-etape">
        <h2>
          <span className="soir-numero">3</span> Un mot sur la journée
        </h2>
        <textarea rows={2} value={sentence} onChange={(e) => setSentence(e.target.value)} placeholder="Ce qui a marché, ce qui a bloqué, une idée pour demain…" aria-label="Un mot sur la journée" />
      </section>

      <section className="carte soir-etape">
        <h2>
          <span className="soir-numero">4</span> {nextName === "Demain" ? "Demain" : nextName},{" "}
          {dayTitle(next)
            .replace(/^\S+ /, "")
            .replace(/ \d{4}$/, "")}
        </h2>
        <ul className="soir-demain">
          {outlook.map((e) => (
            <li key={`${e.uid}-${e.start}`}>
              <span className="soir-heure">{e.start ? e.start : "journée"}</span> {e.title} <span className="discret petit">Outlook</span>
            </li>
          ))}
          {onNext.map((i) => (
            <li key={i.id}>
              <span className="soir-heure">{i.heureDebut || (isMilestone(i) ? "◆" : "journée")}</span> {i.titre}
            </li>
          ))}
          {soon
            .filter((d) => d.day !== next || !onNext.includes(d.item))
            .map((d) => (
              <li key={`${d.item.id}-${d.day}`} className="soir-echeance">
                <span className="soir-heure">{shortDay(d.day)}</span> {d.kind === "fin" ? "Fin : " : ""}
                {d.item.titre}
              </li>
            ))}
          {[...planned, ...going].map((t, k) => (
            <li key={`t${k}`}>
              <span className="soir-heure">à faire</span> {t}
            </li>
          ))}
        </ul>
        {!outlook.length && !onNext.length && !soon.length && !planned.length && !going.length ? <p className="discret">Rien de prévu pour l'instant : une journée libre.</p> : null}
        <label className="soir-premiere">
          La première chose à faire
          <input value={first} onChange={(e) => setFirst(e.target.value)} placeholder="Une seule, la plus importante" />
        </label>
      </section>

      <div className="actions soir-fermer">
        <button className="bouton principal grand" disabled={busy} onClick={() => void close()}>
          <Icon name="lune" /> Fermer la journée
        </button>
      </div>
    </div>
  );
}
