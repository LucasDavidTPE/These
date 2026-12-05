/**
 * The map of the tags: one disc per tag (its size, the number of notes), a line between two tags
 * used on the same notes (or, more faintly, on the same references). Themes that go together come
 * close; a tag far from the others is a theme read in isolation. Laid out by a small deterministic
 * force simulation, so the map is the same on every device.
 */
import type { LibraryNote } from "./library";

export interface TagNode {
  tag: string;
  count: number;
  refs: number;
  x: number;
  y: number;
}
export interface TagEdge {
  a: string;
  b: string;
  /** Notes carrying both tags, plus 0.3 per reference where both appear on different notes. */
  weight: number;
}

export function tagGraph(notes: readonly LibraryNote[], max = 30): { nodes: TagNode[]; edges: TagEdge[] } {
  const count = new Map<string, number>();
  const refsOf = new Map<string, Set<string>>();
  for (const n of notes)
    for (const t of n.a.tags) {
      count.set(t, (count.get(t) ?? 0) + 1);
      refsOf.set(t, (refsOf.get(t) ?? new Set()).add(n.refId));
    }
  const tags = [...count]
    .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], "fr"))
    .slice(0, max)
    .map(([t]) => t);
  const kept = new Set(tags);
  const w = new Map<string, number>();
  const pair = (a: string, b: string) => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`);
  for (const n of notes) {
    const ts = [...new Set(n.a.tags)].filter((t) => kept.has(t));
    for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) w.set(pair(ts[i]!, ts[j]!), (w.get(pair(ts[i]!, ts[j]!)) ?? 0) + 1);
  }
  for (let i = 0; i < tags.length; i++)
    for (let j = i + 1; j < tags.length; j++) {
      let shared = 0;
      for (const r of refsOf.get(tags[i]!)!) if (refsOf.get(tags[j]!)!.has(r)) shared++;
      if (shared) w.set(pair(tags[i]!, tags[j]!), (w.get(pair(tags[i]!, tags[j]!)) ?? 0) + 0.3 * shared);
    }
  const edges = [...w].map(([k, weight]) => {
    const [a, b] = k.split("\u0000") as [string, string];
    return { a, b, weight: Math.round(weight * 10) / 10 };
  });
  const nodes = tags.map((tag) => ({ tag, count: count.get(tag)!, refs: refsOf.get(tag)!.size, x: 0.5, y: 0.5 }));
  layout(nodes, edges);
  separate(nodes);
  return { nodes, edges };
}

/** Springs along the edges, repulsion between all discs, a light pull to the centre; positions in [0.06, 0.94]. */
function layout(nodes: TagNode[], edges: readonly TagEdge[], steps = 400): void {
  const n = nodes.length;
  if (!n) return;
  const idx = new Map(nodes.map((d, i) => [d.tag, i]));
  // On a circle, in order of size: the same start everywhere.
  nodes.forEach((d, i) => {
    const a = (2 * Math.PI * i) / n;
    d.x = 0.5 + 0.35 * Math.cos(a);
    d.y = 0.5 + 0.35 * Math.sin(a);
  });
  if (n === 1) {
    nodes[0]!.x = nodes[0]!.y = 0.5;
    return;
  }
  const k = 0.9 / Math.sqrt(n);
  for (let s = 0; s < steps; s++) {
    const t = 0.04 * (1 - s / steps) + 0.002;
    const fx = new Array<number>(n).fill(0);
    const fy = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const dx = nodes[i]!.x - nodes[j]!.x;
        const dy = nodes[i]!.y - nodes[j]!.y;
        const d2 = Math.max(1e-4, dx * dx + dy * dy);
        const f = (k * k) / d2;
        fx[i]! += dx * f;
        fy[i]! += dy * f;
        fx[j]! -= dx * f;
        fy[j]! -= dy * f;
      }
    for (const e of edges) {
      const i = idx.get(e.a)!;
      const j = idx.get(e.b)!;
      const dx = nodes[i]!.x - nodes[j]!.x;
      const dy = nodes[i]!.y - nodes[j]!.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1e-3;
      const f = (d / k) * Math.min(3, e.weight);
      fx[i]! -= dx * f;
      fy[i]! -= dy * f;
      fx[j]! += dx * f;
      fy[j]! += dy * f;
    }
    for (let i = 0; i < n; i++) {
      fx[i]! += (0.5 - nodes[i]!.x) * 0.5;
      fy[i]! += (0.5 - nodes[i]!.y) * 0.5;
      const m = Math.sqrt(fx[i]! ** 2 + fy[i]! ** 2) || 1;
      const step = Math.min(m, t);
      nodes[i]!.x = Math.min(0.94, Math.max(0.06, nodes[i]!.x + (fx[i]! / m) * step));
      nodes[i]!.y = Math.min(0.94, Math.max(0.06, nodes[i]!.y + (fy[i]! / m) * step));
    }
  }
}

/**
 * The labels pushed apart where they would cover each other, on a map about 1000 × 625 pixels
 * (a label about 7 px per letter, its size growing with its count as on the screen).
 */
function separate(nodes: TagNode[], w = 1000, h = 625): void {
  const max = Math.max(1, ...nodes.map((n) => n.count));
  const size = nodes.map((n) => {
    const t = 0.5 + Math.sqrt(n.count / max);
    return { w: ((n.tag.length + 4) * 7 * t + 16) / w, h: (22 * t + 8) / h };
  });
  for (let pass = 0; pass < 200; pass++) {
    let moved = false;
    for (let i = 0; i < nodes.length; i++)
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i]!;
        const b = nodes[j]!;
        const ox = (size[i]!.w + size[j]!.w) / 2 - Math.abs(a.x - b.x);
        const oy = (size[i]!.h + size[j]!.h) / 2 - Math.abs(a.y - b.y);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        // Apart along the axis where less is needed (vertically, most often).
        if (oy * h < ox * w) {
          const d = (oy / 2 + 0.002) * (a.y <= b.y ? -1 : 1);
          a.y = Math.min(0.94, Math.max(0.06, a.y + d));
          b.y = Math.min(0.94, Math.max(0.06, b.y - d));
        } else {
          const d = (ox / 2 + 0.002) * (a.x <= b.x ? -1 : 1);
          a.x = Math.min(0.94, Math.max(0.06, a.x + d));
          b.x = Math.min(0.94, Math.max(0.06, b.x - d));
        }
      }
    if (!moved) break;
  }
}
