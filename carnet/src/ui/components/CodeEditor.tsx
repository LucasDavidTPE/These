import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  activeParam,
  applyCompletion,
  callContext,
  completionContext,
  exampleInsertion,
  firstParagraph,
  jediItems,
  jediMore,
  jediSignature,
  lineAndColumn,
  nameAt,
  offsetAt,
  pyPosition,
  rankCompletions,
  staticCompletions,
  type CompletionContext,
  type CompletionItem,
  type SignatureView,
} from "../../core/pyComplete";
import { docUrl, formatParams, inlineCode, publicName, type CarnetDoc } from "../../core/pythonDocs";
import { errorTitle } from "../../core/python";
import { highlightLines, inStringOrComment, tokenize } from "../../core/pyTokens";
import { python, type AssistRequest } from "../../platform/python/session";
import { CARNET_DOCS, CARNET_NAMES, carnetDoc } from "./python/carnetDocs";

/** Time given to Python for a suggestion: after it, the simple ones are shown (and Python's come when they are ready). */
const TIME_BOX = 1500;
const HOVER_DELAY = 600;
const SYNTAX_DELAY = 900;

/** Replaces the selection, keeping Ctrl+Z (execCommand when the browser still has it). */
function insert(t: HTMLTextAreaElement, text: string, selectStart?: number, selectEnd?: number) {
  t.focus();
  const ok = typeof document.execCommand === "function" && document.execCommand("insertText", false, text);
  if (!ok) {
    t.setRangeText(text, t.selectionStart, t.selectionEnd, "end");
    t.dispatchEvent(new Event("input", { bubbles: true }));
  }
  if (selectStart !== undefined) t.setSelectionRange(selectStart, selectEnd ?? selectStart);
}

/** Left of a box `w` wide (CSS: min(w, 100% - 8px)) so that it stays in a frame `width` wide. */
const clampLeft = (x: number, width: number, w: number) => Math.max(4, Math.min(x, width - Math.min(w, width - 8) - 4));

/** The answer of Python, or `late` when it takes longer than `ms` (the promise still goes on). */
function timeBox<T>(p: Promise<T>, ms: number): Promise<{ value: T } | "late"> {
  return Promise.race([p.then((value) => ({ value })), new Promise<"late">((r) => window.setTimeout(() => r("late"), ms))]);
}

const KIND_LABEL: Record<CompletionItem["kind"], string> = {
  "mot-clé": "mot-clé",
  fonction: "fonction",
  classe: "classe",
  module: "module",
  variable: "variable",
  paramètre: "paramètre",
  propriété: "propriété",
  mot: "du script",
  chemin: "fichier",
};

interface Popup {
  start: number;
  ctx: CompletionContext;
  /** Everything known for this word (simple ones and Python's), filtered by the prefix typed. */
  pool: CompletionItem[];
  /** Prefix Python was asked with (null: not asked). */
  asked: string | null;
  /** Python's list was cut: asked again when the prefix changes. */
  more: boolean;
  items: CompletionItem[];
  active: number;
  loading: boolean;
  note: string;
  x: number;
  y: number;
  above: boolean;
}

export interface DocView {
  title: string;
  signatures: string[];
  text: string;
  carnet: CarnetDoc | null;
  url: string | null;
}

interface Bubble {
  view: DocView | null;
  note: string;
  x: number;
  y: number;
  /** F1: stays, can be scrolled and closed; hover: goes with the mouse. */
  pinned: boolean;
}

interface Sig {
  view: SignatureView;
  open: number;
  x: number;
  y: number;
}

/** The documentation of a carnet function, as a bubble shows it. */
const carnetView = (d: CarnetDoc): DocView => ({
  title: `carnet.${d.name}`,
  signatures: [`carnet.${d.name}(${formatParams(d.params)})${d.returns ? ` → ${d.returns}` : ""}`],
  text: [d.summary, ...d.body].join("\n\n"),
  carnet: d,
  url: null,
});

function Inline({ text }: { text: string }) {
  return (
    <>
      {inlineCode(text).map((p, i) => (p.code ? <code key={i}>{p.text}</code> : <span key={i}>{p.text}</span>))}
    </>
  );
}

/**
 * The editor for Python: a textarea in a monospace font over a coloured copy of the code (the
 * same metrics, scrolled with it), with line numbers. Tab puts 4 spaces (or indents the selected
 * lines), Maj+Tab removes them, Entrée keeps the indentation (one level more after « : »),
 * Ctrl+Entrée runs, Ctrl+S saves. Échap then Tab leaves the editor.
 *
 * Help as in an IDE: suggestions (Ctrl+Espace, and by themselves after « . »), the parameters of
 * the call being typed, the documentation of a name (hover, F1). For `carnet`, from carnet.py's
 * own docs (no Python needed); for the rest, from jedi in the Python worker once Python is loaded.
 * Syntax checked by Python after a pause in typing.
 */
export function CodeEditor({
  value,
  onChange,
  onRun,
  onSave,
  errorLine,
  goto,
  label,
  script,
  canStartPython,
  insertion,
  onOpenHelp,
}: {
  value: string;
  onChange: (v: string) => void;
  onRun: () => void;
  onSave: () => void;
  errorLine: number | null;
  /** Put the caret at this line (the counter makes the same line asked twice work). */
  goto: { line: number; n: number } | null;
  label: string;
  /** Path of the script in the repository (for Python's imports). */
  script: string;
  /** Python is stored on this device: Ctrl+Espace or F1 may start it (a few seconds, no download). */
  canStartPython: boolean;
  /** Text to insert at the caret (an example of the help); the counter makes the same one twice work. */
  insertion: { text: string; n: number } | null;
  /** « Dans l'aide » of a carnet function. */
  onOpenHelp?: (name: string) => void;
}) {
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const colours = useRef<HTMLPreElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLSpanElement>(null);
  const shown = useRef<string[]>([]);
  const escaped = useRef(false);
  const [popup, setPopupState] = useState<Popup | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const [details, setDetails] = useState<Record<string, DocView | null>>({});
  const [sig, setSigState] = useState<Sig | null>(null);
  const sigRef = useRef<Sig | null>(null);
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [syntax, setSyntax] = useState<{ line: number; message: string } | null>(null);
  const popupSeq = useRef(0);
  const sigSeq = useRef(0);
  const docSeq = useRef(0);
  const askTimer = useRef(0);
  const hover = useRef(0);
  const lines = value.split("\n").length;

  const setPopup = (p: Popup | null) => {
    popupRef.current = p;
    setPopupState(p);
    if (!p) setDetails({});
  };
  const setSig = (s: Sig | null) => {
    sigRef.current = s;
    setSigState(s);
  };

  // The coloured copy: only the lines that changed are rewritten (a 1 000-line script stays fluid).
  useLayoutEffect(() => {
    const pre = colours.current;
    if (!pre) return;
    const html = highlightLines(value, tokenize(value, CARNET_NAMES));
    const prev = shown.current;
    while (pre.childElementCount > html.length) pre.lastElementChild!.remove();
    for (let i = 0; i < html.length; i++) {
      let el = pre.children[i] as HTMLElement | undefined;
      if (!el) {
        el = document.createElement("span");
        pre.appendChild(el);
      } else if (prev[i] === html[i]) continue;
      el.innerHTML = `${html[i]}\n`;
    }
    shown.current = html;
  }, [value]);

  const sync = () => {
    const t = area.current;
    if (!t) return;
    if (gutter.current) gutter.current.scrollTop = t.scrollTop;
    if (colours.current) colours.current.style.transform = `translate(${-t.scrollLeft}px, ${-t.scrollTop}px)`;
  };
  useLayoutEffect(sync, [value]);

  useEffect(() => {
    const t = area.current;
    if (!t || !goto) return;
    const all = t.value.split("\n");
    const line = Math.min(Math.max(1, goto.line), all.length);
    const start = all.slice(0, line - 1).reduce((a, l) => a + l.length + 1, 0);
    t.focus();
    t.setSelectionRange(start, start + (all[line - 1]?.length ?? 0));
    const lh = parseFloat(getComputedStyle(t).lineHeight) || 21;
    t.scrollTop = Math.max(0, (line - 4) * lh);
  }, [goto]);

  // An example of the help, at the caret.
  useEffect(() => {
    const t = area.current;
    if (!t || !insertion) return;
    const r = exampleInsertion(t.value, t.selectionStart, insertion.text);
    t.focus();
    t.setSelectionRange(r.from, r.to);
    insert(t, r.text);
    const end = r.from + r.text.length;
    t.setSelectionRange(end, end);
    const lh = parseFloat(getComputedStyle(t).lineHeight) || 21;
    const { line } = lineAndColumn(t.value, end);
    if (line * lh < t.scrollTop || line * lh > t.scrollTop + t.clientHeight - 2 * lh) t.scrollTop = Math.max(0, (line - 4) * lh);
  }, [insertion]);

  // Syntax checked by Python (when it is loaded) after a pause in typing.
  useEffect(() => {
    if (!python.ready) return;
    const timer = window.setTimeout(() => {
      void python.assist({ op: "syntax", code: value, line: 1, column: 0, script }).then((r) => {
        const e = r as { line?: number; message?: string; type?: string } | null;
        setSyntax(e && typeof e.line === "number" ? { line: e.line, message: errorTitle({ type: e.type ?? "SyntaxError", message: e.message ?? "", line: e.line, frames: [], text: "" }) } : null);
      });
    }, SYNTAX_DELAY);
    return () => window.clearTimeout(timer);
  }, [value, script]);

  /** Position of a character of the code in the frame (its top left), and the line height. */
  const caretXY = (offset: number) => {
    const t = area.current!;
    const cs = getComputedStyle(t);
    const lh = parseFloat(cs.lineHeight) || 21;
    const cw = (measure.current?.getBoundingClientRect().width ?? 80) / 10;
    const { line, col } = lineAndColumn(t.value, offset);
    const tr = t.getBoundingClientRect();
    const fr = frame.current!.getBoundingClientRect();
    const x = tr.left - fr.left + parseFloat(cs.paddingLeft) + col * cw - t.scrollLeft;
    const y = tr.top - fr.top + parseFloat(cs.paddingTop) + line * lh - t.scrollTop;
    return { x, y, lh, height: fr.height, width: fr.width };
  };

  const request = (op: AssistRequest["op"], code: string, offset: number, boot: boolean, name?: string) => {
    const { line, column } = pyPosition(code, offset);
    return python.assist({ op, code, line, column, script, name }, boot && canStartPython);
  };

  // ---- Suggestions ----------------------------------------------------------------------

  const close = () => {
    if (popupRef.current) setPopup(null);
  };

  /** Opens or updates the suggestions for the word at the caret (`explicit`: Ctrl+Espace). */
  const suggest = (explicit: boolean) => {
    const t = area.current;
    if (!t) return;
    const code = t.value;
    const caret = t.selectionStart;
    if (caret !== t.selectionEnd) return close();
    const tokens = tokenize(code, CARNET_NAMES);
    const ctx = completionContext(code, caret, tokens);
    if (!ctx) return close();
    const prev = popupRef.current;
    const same = prev !== null && prev.start === ctx.start && prev.ctx.kind === ctx.kind && (prev.ctx.kind !== "attr" || (ctx.kind === "attr" && prev.ctx.object === ctx.object));
    const pool = same ? prev.pool : staticCompletions(ctx, code, CARNET_DOCS.functions, tokens);
    const items = rankCompletions(pool, ctx.prefix);
    const isCarnet = ctx.kind === "attr" && ctx.object === "carnet";
    const jedi = !isCarnet && (python.ready || (explicit && canStartPython));
    const ask = jedi && !(same && prev.asked !== null && ctx.prefix.startsWith(prev.asked) && (!prev.more || ctx.prefix === prev.asked));
    const loading = ask || (same && prev.loading);
    const noPython = !isCarnet && !python.ready && !canStartPython && ctx.kind === "attr";
    if (!items.length && !loading) {
      if (!explicit) return close();
    }
    const at = caretXY(ctx.start);
    const below = at.y + at.lh + 4;
    const above = below + 240 > at.height && at.y > 240;
    const note = !items.length && !loading ? (noPython ? "Python n'est pas encore chargé : « Exécuter » une fois, et les propositions de numpy, pandas… viennent." : "Rien à proposer ici.") : "";
    const keep = same && prev.items[prev.active] ? items.findIndex((i) => i.name === prev.items[prev.active]!.name) : -1;
    const next: Popup = { start: ctx.start, ctx, pool, asked: same && !ask ? prev.asked : null, more: same ? prev.more : false, items, active: Math.max(0, keep), loading, note, x: clampLeft(at.x, at.width, 440), y: above ? at.y - 4 : below, above };
    setPopup(next);
    window.clearTimeout(askTimer.current);
    if (!ask) return;
    const n = ++popupSeq.current;
    // A short pause first: « np.lin » typed fast is asked once, with its prefix.
    askTimer.current = window.setTimeout(() => askPython(ctx, n, explicit), explicit ? 0 : 120);
  };

  const askPython = (ctx: CompletionContext, n: number, explicit: boolean) => {
    const t = area.current;
    if (!t || popupSeq.current !== n) return;
    const code = t.value;
    const caret = t.selectionStart;
    const p0 = popupRef.current;
    if (!p0 || p0.start !== ctx.start) return;
    popupRef.current = { ...p0, asked: code.slice(p0.start, caret) };
    const job = request("complete", code, caret, explicit);
    void timeBox(job, explicit && !python.ready ? 12000 : TIME_BOX).then((r) => {
      const p = popupRef.current;
      if (r === "late" && p && popupSeq.current === n && p.start === ctx.start && p.loading) setPopup({ ...p, loading: false, note: p.items.length ? "" : "Python cherche encore…" });
    });
    void job.then((raw) => {
      const p = popupRef.current;
      if (!p || p.start !== ctx.start || popupSeq.current !== n) return;
      const t2 = area.current;
      const prefix = t2 ? t2.value.slice(p.start, t2.selectionStart) : p.ctx.prefix;
      const merged = [...jediItems(raw), ...p.pool];
      const more = jediMore(raw);
      if (more && prefix !== code.slice(p.start, caret)) {
        // Cut list for an older prefix: asked again with the one typed since.
        popupRef.current = { ...p, pool: merged, more, asked: null };
        return suggest(explicit);
      }
      const ranked = rankCompletions(merged, prefix);
      if (!ranked.length && !explicit) return setPopup(null);
      const activeName = p.items[p.active]?.name;
      const keep2 = activeName ? ranked.findIndex((i) => i.name === activeName) : -1;
      setPopup({ ...p, pool: merged, more, items: ranked, active: Math.max(0, keep2), loading: false, note: ranked.length ? "" : raw === null ? "Python n'a pas répondu : propositions simples seulement." : "Rien à proposer ici." });
    });
  };

  const accept = (index?: number) => {
    const p = popupRef.current;
    const t = area.current;
    if (!p || !t) return;
    const item = p.items[index ?? p.active];
    if (!item) return close();
    const r = applyCompletion(t.value, p.start, t.selectionStart, item.name);
    t.setSelectionRange(r.from, r.to);
    insert(t, item.name);
    setPopup(null);
  };

  // The documentation of the suggestion chosen (Python's: asked a moment after it is chosen).
  const activeItem = popup?.items[popup.active] ?? null;
  const activeName = activeItem && activeItem.source !== "carnet" && activeItem.source !== "script" && activeItem.kind !== "mot-clé" ? activeItem.name : null;
  useEffect(() => {
    if (!activeName || !python.ready || activeName in details) return;
    const t = area.current;
    const p = popupRef.current;
    if (!t || !p) return;
    const timer = window.setTimeout(() => {
      const offset = p.ctx.kind === "attr" ? p.start : t.selectionStart;
      void request("detail", t.value, offset, false, activeName).then((raw) => {
        const d = raw as { full?: string; signatures?: string[]; doc?: string } | null;
        setDetails((x) => ({ ...x, [activeName]: d && (d.signatures?.length || d.doc) ? { title: d.full || activeName, signatures: d.signatures ?? [], text: firstParagraph(d.doc ?? ""), carnet: null, url: null } : null }));
      });
    }, 150);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeName]);

  // ---- Parameters of the call --------------------------------------------------------------

  /** Shows or updates the parameters of the call at the caret (`force`: after « ( » or « , »). */
  const signature = (force: boolean) => {
    const t = area.current;
    if (!t) return;
    const code = t.value;
    const caret = t.selectionStart;
    const cc = callContext(code, caret, tokenize(code, CARNET_NAMES));
    if (!cc || (!force && (!sigRef.current || sigRef.current.open !== cc.open))) {
      if (!cc || sigRef.current) setSig(null);
      return;
    }
    const at = caretXY(cc.open);
    const place = (view: SignatureView) => setSig({ view, open: cc.open, x: clampLeft(at.x, at.width, 560), y: at.y - 4 });
    const d = cc.callee.startsWith("carnet.") ? carnetDoc(cc.callee.slice(7)) : null;
    if (d) {
      place({ name: `carnet.${d.name}`, params: d.params.map((p) => (p.default === null ? p.name : `${p.name}=${p.default}`)), active: activeParam(d.params, cc), doc: d.summary, variants: 0 });
      return;
    }
    if (!python.ready) return;
    const n = ++sigSeq.current;
    void timeBox(request("signature", code, caret, false), TIME_BOX).then((r) => {
      if (r === "late" || sigSeq.current !== n) return;
      const view = jediSignature(r.value);
      // Still in the same call (typing went on while Python answered)?
      const now = area.current;
      if (!now || callContext(now.value, now.selectionStart, tokenize(now.value, CARNET_NAMES))?.open !== cc.open) return;
      if (view) place(view);
      else setSig(null);
    });
  };

  // ---- Documentation of a name (hover, F1) -------------------------------------------------

  const docAt = async (code: string, offset: number, explicit: boolean): Promise<{ view: DocView | null; note: string }> => {
    const tokens = tokenize(code, CARNET_NAMES);
    if (inStringOrComment(tokens, offset) && !inStringOrComment(tokens, offset + 1)) return { view: null, note: "" };
    let n = nameAt(code, offset);
    if (!n && explicit) {
      // Between the brackets of a call: the function called.
      const cc = callContext(code, offset, tokens);
      let k = cc?.callee ? cc.open : -1;
      while (k > 0 && (code[k - 1] === " " || code[k - 1] === "\t")) k--;
      if (k > 0) n = nameAt(code, k);
    }
    if (!n) return { view: null, note: explicit ? "Place le curseur sur un nom (une fonction, un module, une variable)." : "" };
    if (n.expr === "carnet")
      return { view: { title: "carnet", signatures: [], text: `${CARNET_DOCS.summary}\n\nSes fonctions : ${CARNET_DOCS.functions.map((f) => `\`${f.name}\``).join(", ")}.`, carnet: null, url: null }, note: "" };
    const d = n.expr.startsWith("carnet.") ? carnetDoc(n.expr.slice(7)) : null;
    if (d) return { view: carnetView(d), note: "" };
    if (!python.ready && !(explicit && canStartPython))
      return { view: null, note: explicit ? "La documentation de numpy, pandas, matplotlib et du reste vient de Python : « Exécuter » une fois pour le charger." : "" };
    const raw = await timeBox(request("help", code, Math.min(Math.max(offset, n.start), n.end), explicit), explicit && !python.ready ? 12000 : explicit ? 4000 : TIME_BOX);
    if (raw === "late") return { view: null, note: explicit ? "Python met du temps à répondre : réessaie dans un instant." : "" };
    const r = raw.value as { full?: string; name?: string; signatures?: string[]; doc?: string } | null;
    if (!r) return { view: null, note: explicit ? `Pas de documentation pour « ${n.expr} ».` : "" };
    const pub = publicName(n.expr, code);
    return { view: { title: pub.includes(".") ? pub : r.full || r.name || n.expr, signatures: r.signatures ?? [], text: r.doc ?? "", carnet: null, url: docUrl(pub) ?? docUrl(r.full ?? "") }, note: "" };
  };

  const helpAtCaret = () => {
    const t = area.current;
    if (!t) return;
    const offset = t.selectionStart;
    const at = caretXY(offset);
    hover.current++;
    setSig(null);
    close();
    const n = ++docSeq.current;
    const x = clampLeft(at.x, at.width, 480);
    setBubble({ view: null, note: "…", x, y: at.y + at.lh + 4, pinned: true });
    void docAt(t.value, offset, true).then((r) => {
      if (docSeq.current === n) setBubble({ ...r, x, y: at.y + at.lh + 4, pinned: true });
    });
  };

  const onMouseMove = (e: React.MouseEvent<HTMLTextAreaElement>) => {
    if (bubble?.pinned) return;
    const n = ++hover.current;
    if (bubble) setBubble(null);
    const t = e.currentTarget;
    const cx = e.clientX;
    const cy = e.clientY;
    window.setTimeout(() => {
      if (hover.current !== n || !frame.current) return;
      const cs = getComputedStyle(t);
      const lh = parseFloat(cs.lineHeight) || 21;
      const cw = (measure.current?.getBoundingClientRect().width ?? 80) / 10;
      const tr = t.getBoundingClientRect();
      const x = cx - tr.left - parseFloat(cs.paddingLeft) + t.scrollLeft;
      const y = cy - tr.top - parseFloat(cs.paddingTop) + t.scrollTop;
      const line = Math.floor(y / lh);
      const offset = offsetAt(t.value, line, x / cw);
      if (offset === null || x < 0) return;
      // Only right on a name (not past the end of a line).
      const nm = nameAt(t.value, offset);
      if (!nm || Math.abs(lineAndColumn(t.value, offset).col - x / cw) > 1.5) return;
      void docAt(t.value, offset, false).then((r) => {
        if (hover.current !== n || !r.view || !frame.current) return;
        const fr = frame.current.getBoundingClientRect();
        setBubble({ ...r, x: clampLeft(cx - fr.left, fr.width, 480), y: cy - fr.top + 14, pinned: false });
      });
    }, HOVER_DELAY);
  };

  // ---- Keyboard ----------------------------------------------------------------------------

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const t = e.currentTarget;
    const p = popupRef.current;
    if (!e.ctrlKey && !e.metaKey && !e.altKey && (bubble || hover.current)) {
      hover.current++;
      if (bubble && e.key !== "Escape") setBubble(null);
    }
    if (p) {
      const n = p.items.length;
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "PageDown" || e.key === "PageUp") {
        e.preventDefault();
        if (!n) return;
        const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : e.key === "PageDown" ? 8 : -8;
        const next = Math.abs(step) === 1 ? (p.active + step + n) % n : Math.min(n - 1, Math.max(0, p.active + step));
        setPopup({ ...p, active: next });
        return;
      }
      if ((e.key === "Enter" || e.key === "Tab") && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && n) {
        e.preventDefault();
        accept();
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
    }
    if (e.key === "Escape" && (sigRef.current || bubble)) {
      e.preventDefault();
      setSig(null);
      setBubble(null);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && (e.code === "Space" || e.key === " ")) {
      e.preventDefault();
      suggest(true);
      return;
    }
    if (e.key === "F1" || ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "i")) {
      e.preventDefault();
      helpAtCaret();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      onRun();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      onSave();
      return;
    }
    if (e.key === "Escape") {
      escaped.current = true;
      return;
    }
    if (e.key === "Tab" && !e.ctrlKey && !e.altKey && !e.metaKey) {
      if (escaped.current) {
        escaped.current = false;
        return; // leave the editor, as the keyboard user asked
      }
      e.preventDefault();
      const { selectionStart: s, selectionEnd: end, value: v } = t;
      const first = v.lastIndexOf("\n", s - 1) + 1;
      const multi = v.slice(s, end).includes("\n");
      if (!multi && !e.shiftKey) {
        insert(t, "    ");
        return;
      }
      const lastEnd = v.indexOf("\n", end - (end > s && v[end - 1] === "\n" ? 1 : 0));
      const block = v.slice(first, lastEnd < 0 ? v.length : lastEnd);
      const changed = block
        .split("\n")
        .map((l) => (e.shiftKey ? l.replace(/^ {1,4}|^\t/, "") : l.length ? `    ${l}` : l))
        .join("\n");
      t.setSelectionRange(first, first + block.length);
      insert(t, changed, first, first + changed.length);
      return;
    }
    escaped.current = false;
    if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
      const { selectionStart: s, value: v } = t;
      const line = v.slice(v.lastIndexOf("\n", s - 1) + 1, s);
      const indent = /^[ \t]*/.exec(line)![0];
      const more = /:\s*(#.*)?$/.test(line) ? "    " : "";
      if (!indent && !more) return;
      e.preventDefault();
      insert(t, `\n${indent}${more}`);
    }
  };

  /** After a change of the text: « . » opens the suggestions, « ( » and « , » the parameters. */
  const afterInput = (data: string | null, kind: string) => {
    if (data === ".") suggest(false);
    else if (popupRef.current) {
      if ((data && /^[\p{ID_Continue}]+$/u.test(data)) || kind.startsWith("delete")) suggest(false);
      else close();
    }
    if (data === "(" || data === ",") signature(true);
    else if (sigRef.current) signature(false);
  };

  const popupId = `${id}-propositions`;
  const optionId = (i: number) => `${id}-proposition-${i}`;
  const detail: DocView | null = activeItem
    ? activeItem.source === "carnet"
      ? (() => {
          const d = carnetDoc(activeItem.name);
          return d ? carnetView(d) : null;
        })()
      : (details[activeItem.name] ?? null)
    : null;
  const markLine = errorLine ?? syntax?.line ?? null;

  return (
    <div className="code-cadre" ref={frame}>
      <div className="code-editeur">
        <div className="code-gouttiere" ref={gutter} aria-hidden>
          {Array.from({ length: lines }, (_, i) => (
            <span key={i} className={errorLine === i + 1 ? "erreur" : syntax?.line === i + 1 ? "syntaxe" : undefined}>
              {i + 1}
            </span>
          ))}
        </div>
        <div className="code-zone">
          <pre className="code-couleurs" ref={colours} aria-hidden />
          <span className="code-mesure" ref={measure} aria-hidden>
            0000000000
          </span>
          <textarea
            ref={area}
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              const ne = e.nativeEvent as InputEvent;
              afterInput(typeof ne.data === "string" ? ne.data : null, ne.inputType ?? "");
            }}
            onKeyDown={onKey}
            onScroll={() => {
              sync();
              if (popupRef.current) setPopup(null);
              if (sigRef.current) setSig(null);
              if (bubble && !bubble.pinned) setBubble(null);
            }}
            onSelect={(e) => {
              const t = e.currentTarget;
              const p = popupRef.current;
              if (p && (t.selectionStart < p.start || t.selectionStart !== t.selectionEnd)) close();
              if (sigRef.current) signature(false);
            }}
            onMouseDown={() => {
              close();
              if (bubble?.pinned) setBubble(null);
            }}
            onMouseMove={onMouseMove}
            onMouseLeave={() => {
              hover.current++;
              if (bubble && !bubble.pinned) setBubble(null);
            }}
            onBlur={() => window.setTimeout(() => document.activeElement !== area.current && close(), 150)}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            wrap="off"
            aria-label={label}
            aria-autocomplete="list"
            aria-controls={popup ? popupId : undefined}
            aria-activedescendant={popup && popup.items.length ? optionId(popup.active) : undefined}
            aria-keyshortcuts="Control+Space F1"
          />
        </div>
      </div>

      {popup ? (
        <div className={`code-propositions${popup.above ? " dessus" : ""}`} style={{ left: popup.x, top: popup.y }}>
          {popup.items.length ? (
            <ul id={popupId} role="listbox" aria-label="Propositions">
              {popup.items.map((it, i) => (
                <li
                  key={`${it.source}:${it.name}`}
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === popup.active}
                  className={i === popup.active ? "actif" : undefined}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => accept(i)}
                  ref={i === popup.active ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
                >
                  <span className="code-nom">{it.name}</span>
                  <span className="code-genre">{it.source === "carnet" ? "carnet" : KIND_LABEL[it.kind]}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {popup.loading ? <p className="code-note">Python cherche…</p> : popup.note ? <p className="code-note">{popup.note}</p> : null}
          {detail ? (
            <div className="code-detail">
              {detail.signatures[0] ? <code className="code-signature">{detail.signatures[0]}</code> : null}
              {detail.carnet ? (
                <p>
                  <Inline text={detail.carnet.summary} />
                </p>
              ) : detail.text ? (
                <p>{detail.text}</p>
              ) : null}
              {detail.carnet?.inCarnet ? (
                <p className="discret">
                  Dans le Carnet : <Inline text={detail.carnet.inCarnet} />
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {sig && !popup ? (
        <div className="code-parametres" role="tooltip" style={{ left: sig.x, top: sig.y }}>
          <code>
            {sig.view.name}(
            {sig.view.params.map((p, i) => (
              <span key={i}>
                {i ? ", " : ""}
                {i === sig.view.active ? <strong>{p}</strong> : p}
              </span>
            ))}
            )
          </code>
          {sig.view.variants ? <span className="discret petit"> (+{sig.view.variants} autres façons de l'appeler)</span> : null}
          {sig.view.doc ? (
            <p className="petit">
              <Inline text={sig.view.doc} />
            </p>
          ) : null}
        </div>
      ) : null}

      {bubble ? (
        <div
          ref={bubble.pinned && bubble.view ? (el) => el?.scrollIntoView({ block: "nearest", behavior: "smooth" }) : undefined}
          className={`code-bulle${bubble.pinned ? " fixe" : ""}`} role={bubble.pinned ? "dialog" : "tooltip"} aria-label={bubble.view ? `Documentation de ${bubble.view.title}` : "Documentation"} style={{ left: bubble.x, top: bubble.y }}>
          {bubble.view ? (
            <>
              <div className="code-bulle-tete">
                <strong>{bubble.view.title}</strong>
                {bubble.pinned ? (
                  <button className="icone petit" aria-label="Fermer la documentation" onClick={() => setBubble(null)}>
                    ×
                  </button>
                ) : null}
              </div>
              {bubble.view.signatures.map((s) => (
                <code key={s} className="code-signature">
                  {s}
                </code>
              ))}
              {bubble.view.carnet ? (
                <>
                  {[bubble.view.carnet.summary, ...bubble.view.carnet.body].map((p) => (
                    <p key={p}>
                      <Inline text={p} />
                    </p>
                  ))}
                  {bubble.view.carnet.inCarnet ? (
                    <p className="discret">
                      Dans le Carnet : <Inline text={bubble.view.carnet.inCarnet} />
                    </p>
                  ) : null}
                  {bubble.pinned && bubble.view.carnet.example ? (
                    <pre className="code-exemple" tabIndex={0} aria-label="Exemple">
                      {bubble.view.carnet.example}
                    </pre>
                  ) : null}
                </>
              ) : bubble.view.text ? (
                <div className="code-doc">{bubble.pinned ? bubble.view.text : firstParagraph(bubble.view.text) || bubble.view.text.slice(0, 400)}</div>
              ) : (
                <p className="discret">Pas de texte de documentation.</p>
              )}
              {bubble.pinned ? (
                <p className="code-bulle-liens">
                  {bubble.view.carnet && onOpenHelp ? (
                    <button className="lien-texte" onClick={() => onOpenHelp(bubble.view!.carnet!.name)}>
                      Voir dans l'aide
                    </button>
                  ) : null}
                  {bubble.view.url ? (
                    <a href={bubble.view.url} target="_blank" rel="noopener noreferrer">
                      Documentation en ligne
                    </a>
                  ) : null}
                </p>
              ) : (
                <p className="discret petit">F1 pour tout lire</p>
              )}
            </>
          ) : (
            <p className="code-note">{bubble.note}</p>
          )}
        </div>
      ) : null}

      <div className="code-outils">
        <button className="bouton petit discret" onMouseDown={(e) => e.preventDefault()} onClick={() => suggest(true)} title="Ctrl+Espace">
          Proposer
        </button>
        <button className="bouton petit discret" onMouseDown={(e) => e.preventDefault()} onClick={helpAtCaret} title="F1" aria-label="Documentation du nom sous le curseur">
          ? Doc
        </button>
        {syntax && errorLine === null ? (
          <span className="code-syntaxe petit" role="status">
            {syntax.message} <span className="discret">(vu avant d'exécuter)</span>
          </span>
        ) : null}
        {markLine === null ? <span className="discret petit code-raccourcis">Ctrl+Espace : propositions · F1 : documentation</span> : null}
      </div>
    </div>
  );
}
