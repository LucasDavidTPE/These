import { useEffect, useState } from "react";
import { PHASE_LABEL, PRESETS, choosePhase, clock, minutesText, pause, progress, remaining, reset, running, skip, start, type FocusSettings, type Phase } from "../../core/focus";
import { askNotify, notifyAccess, unlockSound, chime, type NotifyAccess } from "../../platform/alert";
import { focusAct, setFocusSettings, useFocus } from "../focus";
import { typing } from "../keys";

const R = 88;
const C = 2 * Math.PI * R;

function Minutes({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  const [was, setWas] = useState(value);
  if (was !== value) {
    setWas(value);
    setText(String(value));
  }
  return (
    <label>
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={max}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value && n >= 1) onChange(Math.min(max, Math.round(n)));
        }}
        onBlur={() => setText(String(value))}
      />
    </label>
  );
}

export function FocusPage() {
  const { settings: s, state: st, now } = useFocus();
  const [access, setAccess] = useState<NotifyAccess>(notifyAccess);
  const on = running(st);
  const left = remaining(st, now);
  const done = progress(st, s, now);

  const toggle = async () => {
    if (on) return focusAct((x, _s, t) => pause(x, t));
    unlockSound();
    focusAct((x, _s, t) => start(x, t));
    if (access === "default") setAccess(await askNotify());
  };

  // Space bar: start or pause (outside text fields and buttons, which have their own use of it).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== " " || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
      const t = e.target;
      if (t instanceof HTMLElement && t.closest("button, a, [role]")) return;
      e.preventDefault();
      if (running(st)) focusAct((x, _s, t2) => pause(x, t2));
      else {
        unlockSound();
        focusAct((x, _s, t2) => start(x, t2));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [st]);

  const set = (c: Partial<FocusSettings>) => setFocusSettings(c);
  const preset = PRESETS.find((p) => p.reglages.focus === s.focus && p.reglages.pause === s.pause && p.reglages.longue === s.longue && p.reglages.cycle === s.cycle);
  const cycleDone = st.phase === "focus" ? st.faites : st.phase === "longue" ? s.cycle : st.faites;

  return (
    <div className="page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Concentration</h1>
          <p className="discret">Des sessions de travail sans interruption, puis une pause ; une grande pause toutes les {s.cycle} sessions.</p>
        </div>
      </header>

      <section className={`carte focus-cadran phase-${st.phase}${on ? " en-cours" : ""}`} aria-label="Minuteur">
        <div className="segments focus-phases" role="radiogroup" aria-label="Phase">
          {(["focus", "pause", "longue"] as Phase[]).map((p) => (
            <button type="button" key={p} role="radio" aria-checked={st.phase === p} className={st.phase === p ? "actif" : ""} onClick={() => focusAct((x, cfg) => choosePhase(x, p, cfg))}>
              {PHASE_LABEL[p]}
            </button>
          ))}
        </div>
        <div className="focus-anneau">
          <svg viewBox="0 0 200 200" aria-hidden>
            <circle cx="100" cy="100" r={R} className="focus-piste" />
            <circle cx="100" cy="100" r={R} className="focus-avance" strokeDasharray={C} strokeDashoffset={C * (1 - done)} transform="rotate(-90 100 100)" />
          </svg>
          <div className="focus-temps-grand">
            <span role="timer" aria-live="off">
              {clock(left)}
            </span>
            <span className="discret petit">{on ? PHASE_LABEL[st.phase] : st.entame ? "En pause" : "Prêt"}</span>
          </div>
        </div>
        <div className="focus-points" role="img" aria-label={`Session ${Math.min(cycleDone + (st.phase === "focus" ? 1 : 0), s.cycle)} sur ${s.cycle} avant la grande pause`}>
          {Array.from({ length: s.cycle }, (_, i) => (
            <span key={i} className={i < cycleDone ? "fait" : i === cycleDone && st.phase === "focus" ? "courant" : ""} />
          ))}
        </div>
        <div className="actions focus-boutons">
          <button className="bouton principal" onClick={() => void toggle()}>
            {on ? "Pause" : st.entame ? "Reprendre" : "Démarrer"}
          </button>
          <button
            className="bouton"
            onClick={() => focusAct((x, cfg, t) => skip(x, cfg, t))}
            title={st.phase === "focus" ? "Passer à la pause (la session ne compte pas)" : "Passer à la session suivante"}
          >
            Passer
          </button>
          <button className="bouton discret" onClick={() => focusAct((x, cfg) => reset(x, cfg))} disabled={!st.entame && st.phase === "focus" && st.faites === 0}>
            Recommencer
          </button>
        </div>
        <p className="discret petit focus-jour">
          Aujourd'hui : {st.sessions ? `${st.sessions} session${st.sessions > 1 ? "s" : ""} · ${minutesText(st.minutes)} de concentration` : "aucune session terminée"}
        </p>
      </section>

      <section className="carte formulaire" aria-label="Réglages du minuteur">
        <h2>Réglages</h2>
        <div className="segments focus-preregles" role="radiogroup" aria-label="Préréglages">
          {PRESETS.map((p) => (
            <button type="button" key={p.nom} role="radio" aria-checked={preset === p} className={preset === p ? "actif" : ""} title={p.titre} onClick={() => set(p.reglages)}>
              {p.nom}
            </button>
          ))}
        </div>
        <div className="ligne">
          <Minutes label="Concentration (min)" value={s.focus} max={240} onChange={(n) => set({ focus: n })} />
          <Minutes label="Pause (min)" value={s.pause} max={120} onChange={(n) => set({ pause: n })} />
          <Minutes label="Grande pause (min)" value={s.longue} max={180} onChange={(n) => set({ longue: n })} />
          <Minutes label="Sessions par cycle" value={s.cycle} max={12} onChange={(n) => set({ cycle: n })} />
        </div>
        <label className="case">
          <input type="checkbox" checked={s.enchainer} onChange={(e) => set({ enchainer: e.target.checked })} /> Enchaîner tout seul (la pause démarre à la fin de la session, et inversement)
        </label>
        <div className="focus-son">
          <label className="case">
            <input type="checkbox" checked={s.son} onChange={(e) => set({ son: e.target.checked })} /> Son à la fin de chaque phase
          </label>
          <button
            type="button"
            className="bouton discret petit"
            onClick={() => {
              unlockSound();
              chime(false);
            }}
          >
            Écouter
          </button>
        </div>
        <p className="discret petit">
          {access === "granted"
            ? "Une notification prévient à la fin de chaque phase, même quand le Carnet est derrière une autre fenêtre."
            : access === "denied"
              ? "Les notifications sont refusées pour le Carnet dans ce navigateur (à changer dans les réglages du site, icône à gauche de l'adresse)."
              : access === "unsupported"
                ? "Ce navigateur n'affiche pas de notifications : le son et le titre de l'onglet préviennent."
                : null}
          {access === "default" ? (
            <button type="button" className="bouton petit" onClick={() => void askNotify().then(setAccess)}>
              Autoriser les notifications
            </button>
          ) : null}
        </p>
        <p className="discret petit">
          Le minuteur reste sur cet appareil (il n'est pas synchronisé). Le temps restant s'affiche dans le titre de l'onglet et dans le menu. Sur le téléphone, écran éteint, le son ne peut pas
          retentir : le minuteur se remet à l'heure dès que tu rouvres le Carnet. Barre d'espace : démarrer ou mettre en pause.
        </p>
      </section>
    </div>
  );
}
