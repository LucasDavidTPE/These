/**
 * Small Markdown: headings, paragraphs, lists (- or 1.), tasks (- [ ]), **bold**, *italic*,
 * `code`, [links](https://…), bare links and citations [@BIB-020]. Produces a structure, not
 * HTML: the interface renders it as elements, never injecting markup from the text.
 */

export type Inline =
  | { type: "text"; text: string; bold?: boolean; italic?: boolean }
  | { type: "code"; text: string }
  | { type: "link"; text: string; url: string }
  | { type: "cite"; raw: string };

export type Block =
  | { type: "heading"; level: 1 | 2 | 3; content: Inline[] }
  | { type: "paragraph"; content: Inline[] }
  | {
      type: "list";
      ordered: boolean;
      items: Inline[][];
      /** Per item: checkbox state (`- [ ]` / `- [x]`) or null. */
      tasks: (boolean | null)[];
      /** Per item: its line number in the text (to toggle in place). */
      lines: number[];
    };

const TOKEN =
  /(`[^`\n]+`)|(\[@[^\]\n]+\])|(\[[^\]\n]+\]\((?:https?:\/\/|mailto:)[^)\s]+\))|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;

export function inline(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m.index > last) out.push({ type: "text", text: text.slice(last, m.index) });
    const t = m[0];
    if (m[1]) out.push({ type: "code", text: t.slice(1, -1) });
    else if (m[2]) out.push({ type: "cite", raw: t });
    else if (m[3]) {
      const i = t.indexOf("](");
      out.push({ type: "link", text: t.slice(1, i), url: t.slice(i + 2, -1) });
    } else if (m[4]) out.push({ type: "text", text: t.slice(2, -2), bold: true });
    else if (m[5]) out.push({ type: "text", text: t.slice(1, -1), italic: true });
    else out.push({ type: "link", text: t, url: t });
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
  for (const [n, raw] of text.replace(/\r\n?/g, "\n").split("\n").entries()) {
    const l = raw.trim();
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
  return blocks;
}
