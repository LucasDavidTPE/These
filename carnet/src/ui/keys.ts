/**
 * Keyboard shortcuts never fire while writing. One test for every shortcut of the Carnet.
 */

const NOT_TEXT = /^(checkbox|radio|button|submit|reset|range|color|file|image)$/;

/** The user is writing: a text field, a list, an editable zone, or an accent / IME being composed. */
export function typing(e: KeyboardEvent): boolean {
  if (e.isComposing || e.key === "Dead" || e.key === "Process" || e.key === "Unidentified") return true;
  const t = e.target;
  if (!(t instanceof HTMLElement)) return false;
  if (t.isContentEditable || t.tagName === "TEXTAREA" || t.tagName === "SELECT") return true;
  return t.tagName === "INPUT" && !NOT_TEXT.test((t as HTMLInputElement).type);
}

/** The arrow keys belong to what has the focus (colours, segments, a slider): not to the page. */
export function arrowsTaken(e: KeyboardEvent): boolean {
  const t = e.target;
  return t instanceof HTMLElement && (t.tagName === "INPUT" || !!t.closest('[role="radiogroup"], [role="tablist"], [role="listbox"], [role="slider"], [role="menu"]'));
}
