import { useState } from "react";
import { mediumDay } from "../../core/dates";
import type { ProgressPoint } from "../../core/manuscripts";

const W = 640;
const H = 150;
const PAD = { left: 48, right: 12, top: 14, bottom: 22 };
const fr = (n: number) => n.toLocaleString("fr-FR");

/** Words written over time (one point per analysis day), against the goal. */
export function WritingChart({ points, title }: { points: ProgressPoint[]; title: string }) {
  const [hover, setHover] = useState<number | null>(null);
  if (points.length < 2) return null;
  const t0 = Date.parse(points[0]!.date);
  const t1 = Date.parse(points.at(-1)!.date);
  const goal = points.at(-1)!.objectif;
  const top = Math.max(goal, ...points.map((p) => p.mots)) * 1.05 || 1;
  const x = (d: string) => PAD.left + ((Date.parse(d) - t0) / Math.max(1, t1 - t0)) * (W - PAD.left - PAD.right);
  const y = (n: number) => PAD.top + (1 - n / top) * (H - PAD.top - PAD.bottom);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)} ${y(p.mots).toFixed(1)}`).join(" ");
  const h = hover === null ? null : points[hover]!;
  return (
    <figure className="courbe-redaction">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="group"
        aria-label={`${title} : de ${fr(points[0]!.mots)} mots le ${mediumDay(points[0]!.date)} à ${fr(points.at(-1)!.mots)} le ${mediumDay(points.at(-1)!.date)}${goal ? `, objectif ${fr(goal)}` : ""}`}
        onMouseLeave={() => setHover(null)}
      >
        <line className="axe" x1={PAD.left} x2={W - PAD.right} y1={y(0)} y2={y(0)} />
        <text className="graduation" x={PAD.left - 6} y={y(0) + 4} textAnchor="end">
          0
        </text>
        {goal ? (
          <g>
            <line className="objectif" x1={PAD.left} x2={W - PAD.right} y1={y(goal)} y2={y(goal)} />
            <text className="graduation" x={PAD.left - 6} y={y(goal) + 4} textAnchor="end">
              {fr(goal)}
            </text>
            <text className="graduation" x={W - PAD.right} y={y(goal) - 5} textAnchor="end">
              objectif
            </text>
          </g>
        ) : null}
        <path className="trace" d={path} />
        <text className="graduation" x={PAD.left} y={H - 5}>
          {mediumDay(points[0]!.date)}
        </text>
        <text className="graduation" x={W - PAD.right} y={H - 5} textAnchor="end">
          {mediumDay(points.at(-1)!.date)}
        </text>
        {points.map((p, i) => (
          <g key={p.date} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} role="img" aria-label={`${mediumDay(p.date)} : ${fr(p.mots)} mots`}>
            <circle className="cible" cx={x(p.date)} cy={y(p.mots)} r={10} />
            <circle className={hover === i ? "point actif" : "point"} cx={x(p.date)} cy={y(p.mots)} r={hover === i ? 4.5 : i === points.length - 1 ? 4 : 0} />
          </g>
        ))}
        {h ? (
          <g className="info-bulle" transform={`translate(${Math.min(W - PAD.right - 150, Math.max(PAD.left, x(h.date) - 75))} ${Math.max(0, y(h.mots) - 44)})`}>
            <rect width={150} height={34} rx={6} />
            <text x={10} y={14}>
              {mediumDay(h.date)}
            </text>
            <text x={10} y={28} className="fort">
              {fr(h.mots)} mots{h.objectif ? ` (${Math.round((100 * h.mots) / h.objectif)} %)` : ""}
            </text>
          </g>
        ) : null}
      </svg>
    </figure>
  );
}
