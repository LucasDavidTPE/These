/**
 * Where a position of a text area is on the screen: a hidden copy of the text area, same box and
 * font, holds the text up to that position; a mark after it gives the coordinates.
 */
const COPIED = [
  "boxSizing",
  "width",
  "height",
  "overflowX",
  "overflowY",
  "borderTopWidth",
  "borderRightWidth",
  "borderBottomWidth",
  "borderLeftWidth",
  "borderStyle",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "fontStyle",
  "fontVariant",
  "fontWeight",
  "fontStretch",
  "fontSize",
  "lineHeight",
  "fontFamily",
  "textAlign",
  "textTransform",
  "textIndent",
  "letterSpacing",
  "wordSpacing",
  "tabSize",
  "direction",
] as const;

/** The caret at `pos` in window coordinates: its left, its top and the height of a line. */
export function caretRect(el: HTMLTextAreaElement, pos: number): { left: number; top: number; height: number } {
  const cs = getComputedStyle(el);
  const copy = document.createElement("div");
  for (const p of COPIED) copy.style[p] = cs[p];
  copy.style.position = "absolute";
  copy.style.visibility = "hidden";
  copy.style.top = "0";
  copy.style.left = "-9999px";
  copy.style.whiteSpace = "pre-wrap";
  copy.style.overflowWrap = "break-word";
  copy.textContent = el.value.slice(0, pos);
  const mark = document.createElement("span");
  mark.textContent = el.value.slice(pos, pos + 1) || ".";
  copy.appendChild(mark);
  document.body.appendChild(copy);
  const box = el.getBoundingClientRect();
  const left = box.left + parseFloat(cs.borderLeftWidth) + mark.offsetLeft - el.scrollLeft;
  const top = box.top + parseFloat(cs.borderTopWidth) + mark.offsetTop - el.scrollTop;
  const height = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4;
  copy.remove();
  return { left, top, height };
}

/**
 * Types `text` in place of `from`…`to` of the text area, as if typed: the page's handlers see it
 * and Ctrl+Z undoes it. Falls back to setting the value where the browser cannot.
 */
export function replaceText(el: HTMLTextAreaElement, from: number, to: number, text: string): void {
  el.focus();
  el.setSelectionRange(from, to);
  // execCommand is the only way to keep the undo history of a text area.
  if (document.execCommand("insertText", false, text)) return;
  const value = el.value.slice(0, from) + text + el.value.slice(to);
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(el, value);
  el.setSelectionRange(from + text.length, from + text.length);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
