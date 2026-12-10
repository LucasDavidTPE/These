/**
 * Small Markdown: headings, paragraphs, lists (- or 1.), tasks (- [ ]), **bold**, *italic*,
 * `code`, [links](https://…), bare links, citations [@BIB-020], links between notes
 * `[[BIB-020]]` / `[[2026-12-08|ce jour-là]]` and formulas in TeX: `$E^*$` in a
 * line, `$$…$$` on lines of their own (a block). Produces a structure, not
 * HTML: the interface renders it as elements, never injecting markup from the text.
 */

export type Inline =
  | { type: "text"; text: string; bold?: boolean; italic?: boolean }
  | { type: "code"; text: string }
  | { type: "link"; text: string; url: string }
  | { type: "cite"; raw: string }
  /** `[[target]]` or `[[target|label]]`: a link to another note, resolved by the interface. */
  | { type: "wiki"; target: string; label?: string; raw: string }
  | { type: "math"; tex: string; display?: boolean };

/** `[[target]]`, `[[target|label]]`: no brackets, no line break inside. */
export const WIKI = /\[\[([^[\]|\n]+?)(?:\|([^[\]\n]+?))?\]\]/;

export type Block =
  | { type: "heading"; level: 1 | 2 | 3; content: Inline[] }
  | { type: "paragraph"; content: Inline[] }
  | { type: "math"; tex: string }
  | {
      type: "list";
      ordered: boolean;
      items: Inline[][];
      /** Per item: checkbox state (`- [ ]` / `- [x]`) or null. */
      tasks: (boolean | null)[];
      /** Per item: its line number in the text (to toggle in place). */
      lines: number[];
    };

/**
 * `$$…$$`, then `$…$`: the formula starts and ends on a non-space and is not followed by a digit,
 * so prices (« 5 $ et 6 $ », « $5 ») stay text; `\$` is a dollar sign.
 */
export const MATH = String.raw`(\$\$[^$\n]+?\$\$)|((?<![\\\w$])\$(?![\s$])(?:[^$\n\\]|\\.)+?(?<!\s)\$(?![\d$]))`;
const TOKEN = new RegExp(
  String.raw`(\`[^\`\n]+\`)|${MATH}|(\\\$)|` +
    /(\[@[^\]\n]+\])|(\[[^\]\n]+\]\((?:https?:\/\/|mailto:)[^)\s]+\))|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/.source +
    `|(${WIKI.source})`,
  "g",
);

export function inline(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m.index > last) out.push({ type: "text", text: text.slice(last, m.index) });
    const t = m[0];
    if (m[1]) out.push({ type: "code", text: t.slice(1, -1) });
    else if (m[2]) out.push({ type: "math", tex: t.slice(2, -2).trim(), display: true });
    else if (m[3]) out.push({ type: "math", tex: t.slice(1, -1) });
    else if (m[4]) out.push({ type: "text", text: "$" });
    else if (m[5]) out.push({ type: "cite", raw: t });
    else if (m[6]) {
      const i = t.indexOf("](");
      out.push({ type: "link", text: t.slice(1, i), url: t.slice(i + 2, -1) });
    } else if (m[7]) out.push({ type: "text", text: t.slice(2, -2), bold: true });
    else if (m[8]) out.push({ type: "text", text: t.slice(1, -1), italic: true });
    else if (m[10]) {
      const label = m[12]?.trim();
      out.push({ type: "wiki", target: m[11]!.trim(), ...(label ? { label } : {}), raw: t });
    } else out.push({ type: "link", text: t, url: t });
    last = m.index + t.length;
  }
  if (last < text.length) out.push({ type: "text", text: text.slice(last) });
  return out;
}

export function parseMarkdown(text: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: { ordered: boolean; items: string[]; tasks: (boolean | null)[]; lines: number[] } | null = null;
  const flush = () => {
    if (para.length) blocks.push({ type: "paragraph", content: inline(para.join(" ")) });
    if (list) blocks.push({ type: "list", ordered: list.ordered, items: list.items.map(inline), tasks: list.tasks, lines: list.lines });
    para = [];
    list = null;
  };
  let math: string[] | null = null;
  for (const [n, raw] of text.replace(/\r\n?/g, "\n").split("\n").entries()) {
    const l = raw.trim();
    // A formula block: `$$` alone or opening a line, up to the line that ends with `$$`.
    if (math) {
      if (l.endsWith("$$")) {
        math.push(l.slice(0, -2));
        blocks.push({ type: "math", tex: math.join("\n").trim() });
        math = null;
      } else math.push(raw);
      continue;
    }
    const close = l.startsWith("$$") ? l.indexOf("$$", 2) : -2;
    if (close === -1 || (close > 2 && close === l.length - 2)) {
      flush();
      if (close === -1) math = l.length > 2 ? [l.slice(2)] : [];
      else blocks.push({ type: "math", tex: l.slice(2, -2).trim() });
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(l);
    const bullet = /^[-*]\s+(.*)$/.exec(l);
    const num = /^\d+[.)]\s+(.*)$/.exec(l);
    if (!l) flush();
    else if (heading) {
      flush();
      blocks.push({ type: "heading", level: heading[1]!.length as 1 | 2 | 3, content: inline(heading[2]!) });
    } else if (bullet || num) {
      const ordered = !bullet;
      if (para.length || (list && list.ordered !== ordered)) flush();
      list ??= { ordered, items: [], tasks: [], lines: [] };
      const body = (bullet ?? num)![1]!;
      const box = /^\[( |x|X)\]\s+(.*)$/.exec(body);
      list.items.push(box ? box[2]! : body);
      list.tasks.push(box ? box[1] !== " " : null);
      list.lines.push(n);
    } else if (list && /^\s{2,}/.test(raw)) list.items[list.items.length - 1] += ` ${l}`;
    else {
      if (list) flush();
      para.push(l);
    }
  }
  flush();
  // An unclosed block stays as it was typed.
  if (math) blocks.push({ type: "paragraph", content: inline(["$$", ...math].join(" ").trim()) });
  return blocks;
}

/** True when the text holds a formula (the formula library is loaded only then). */
export function hasMath(text: string): boolean {
  if (!text.includes("$")) return false;
  const walk = (parts: Inline[]) => parts.some((p) => p.type === "math");
  return parseMarkdown(text).some((b) => b.type === "math" || (b.type === "list" ? b.items.some(walk) : walk(b.content)));
}

/** A text for Word or the clipboard: `[[target|label]]` → its label (or what `label` gives), `[[target]]` → the target. */
export function linksAsText(text: string, label: (target: string) => string | undefined = () => undefined): string {
  return text.replace(new RegExp(WIKI.source, "g"), (_, target: string, alias?: string) => alias?.trim() || label(target.trim()) || target.trim());
}
