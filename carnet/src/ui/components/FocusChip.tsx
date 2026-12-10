import { PHASE_LABEL, clock, remaining, running } from "../../core/focus";
import { useFocus } from "../focus";
import { Icon } from "./Icon";

/** Menu entry of the focus timer, with the time left while a phase is under way. */
export function FocusNavLink({ active }: { active: boolean }) {
  const { state: st, now } = useFocus();
  const on = running(st);
  const label = st.entame ? `Concentration — ${PHASE_LABEL[st.phase]}, ${clock(remaining(st, now))}${on ? "" : " (en pause)"}` : "Concentration";
  return (
    <a
      href="#/concentration"
      className={`nav-lien${active ? " actif" : ""}${st.entame ? ` focus-actif phase-${st.phase}${on ? "" : " arrete"}` : ""}`}
      aria-current={active ? "page" : undefined}
      title={label}
      data-ton="temps"
    >
      <Icon name="minuteur" />
      <span className="nav-texte">Concentration</span>
      {st.entame ? <span className="focus-mini">{clock(remaining(st, now))}</span> : null}
    </a>
  );
}

/** Phone's top bar: the time left, only while a phase is under way. */
export function FocusChip() {
  const { state: st, now } = useFocus();
  if (!st.entame) return null;
  const on = running(st);
  return (
    <a className={`focus-puce phase-${st.phase}${on ? "" : " arrete"}`} href="#/concentration" aria-label={`${PHASE_LABEL[st.phase]} : ${clock(remaining(st, now))}${on ? "" : ", en pause"}`}>
      <Icon name="minuteur" size={16} />
      {clock(remaining(st, now))}
    </a>
  );
}
