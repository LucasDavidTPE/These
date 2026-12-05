/**
 * Petit graphe SVG (courbes ou nuage de points), sans bibliothèque : axes gradués, légende,
 * lisible en clair et en sombre. Le SVG produit peut être téléchargé tel quel.
 */
import { forwardRef } from "react";

export interface Serie {
  id: string;
  /** Libellé de la légende ; les séries de même libellé partagent une entrée. */
  legende: string;
  couleur: string;
  points: [number, number][];
  /** Points seuls (nuage) au lieu d'une courbe. */
  nuage?: boolean;
  /** Courbe atténuée (essai écarté). */
  attenue?: boolean;
  /** Étiquette affichée à côté de chaque point (nom de l'essai). */
  etiquette?: string;
}

const L = 720;
const H = 400;
const M = { g: 64, d: 16, h: 14, b: 48 };

/** Graduations « rondes » (1, 2, 5 × 10ⁿ) couvrant [a, b]. */
export function graduations(a: number, b: number, n = 6): number[] {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return [];
  if (a === b) {
    a -= 1;
    b += 1;
  }
  const brut = (b - a) / n;
  const p = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 2.5, 5, 10].map((k) => k * p).find((x) => x >= brut) ?? 10 * p;
  const out: number[] = [];
  for (let v = Math.ceil(a / pas) * pas; v <= b + pas * 1e-9; v += pas) out.push(Number(v.toFixed(10)));
  return out;
}

const fmt = (v: number) => v.toLocaleString("fr-FR", { maximumFractionDigits: 3 });

export const Graphe = forwardRef<SVGSVGElement, { series: Serie[]; x: string; y: string; titre: string; vide?: string }>(function Graphe({ series, x, y, titre, vide }, ref) {
  const pts = series.flatMap((s) => s.points);
  if (!pts.length) return <p className="discret petit">{vide ?? "Rien à tracer."}</p>;
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [u, v] of pts) {
    x0 = Math.min(x0, u);
    x1 = Math.max(x1, u);
    y0 = Math.min(y0, v);
    y1 = Math.max(y1, v);
  }
  // Nuage : une marge autour des points (et pas de zéro imposé) ; courbes : l'axe des y part de 0.
  const nuage = series.every((x) => x.nuage);
  if (nuage) {
    const mx = (x1 - x0 || Math.abs(x0) || 1) * 0.08;
    const my = (y1 - y0 || Math.abs(y0) || 1) * 0.1;
    [x0, x1, y0, y1] = [x0 - mx, x1 + mx, y0 - my, y1 + my];
  }
  const gx = graduations(x0, x1);
  const gy = graduations(nuage ? y0 : Math.min(0, y0), y1);
  const [ax, bx] = nuage ? [x0, x1] : [Math.min(x0, gx[0] ?? x0), Math.max(x1, gx.at(-1) ?? x1)];
  const [ay, by] = nuage ? [y0, y1] : [Math.min(y0, 0, gy[0] ?? y0), Math.max(y1, gy.at(-1) ?? y1)];
  const sx = (u: number) => M.g + ((u - ax) / (bx - ax || 1)) * (L - M.g - M.d);
  const sy = (v: number) => H - M.b - ((v - ay) / (by - ay || 1)) * (H - M.h - M.b);
  const legendes = [...new Map(series.map((s) => [s.legende, s.couleur])).entries()];

  return (
    <figure className="graphe">
      <svg ref={ref} viewBox={`0 0 ${L} ${H}`} role="img" aria-label={titre} xmlns="http://www.w3.org/2000/svg" fontFamily="system-ui, sans-serif" fontSize="12">
        <title>{titre}</title>
        {gx.map((v) => (
          <g key={`x${v}`}>
            <line x1={sx(v)} x2={sx(v)} y1={M.h} y2={H - M.b} stroke="currentColor" strokeOpacity="0.12" />
            <text x={sx(v)} y={H - M.b + 16} textAnchor="middle" fill="currentColor">
              {fmt(v)}
            </text>
          </g>
        ))}
        {gy.map((v) => (
          <g key={`y${v}`}>
            <line x1={M.g} x2={L - M.d} y1={sy(v)} y2={sy(v)} stroke="currentColor" strokeOpacity={v === 0 ? 0.4 : 0.12} />
            <text x={M.g - 6} y={sy(v) + 4} textAnchor="end" fill="currentColor">
              {fmt(v)}
            </text>
          </g>
        ))}
        <rect x={M.g} y={M.h} width={L - M.g - M.d} height={H - M.h - M.b} fill="none" stroke="currentColor" strokeOpacity="0.5" />
        <text x={(M.g + L - M.d) / 2} y={H - 8} textAnchor="middle" fill="currentColor" fontSize="13">
          {x}
        </text>
        <text transform={`translate(16 ${(M.h + H - M.b) / 2}) rotate(-90)`} textAnchor="middle" fill="currentColor" fontSize="13">
          {y}
        </text>
        {series.map((s) =>
          s.nuage ? (
            <g key={s.id} fill={s.couleur} opacity={s.attenue ? 0.35 : 1}>
              {s.points.map(([u, v], i) => (
                <g key={i}>
                  <circle cx={sx(u)} cy={sy(v)} r="5" />
                  {s.etiquette ? (
                    <text x={sx(u) + 7} y={sy(v) - 6} fontSize="10" fill="currentColor">
                      {s.etiquette}
                    </text>
                  ) : null}
                </g>
              ))}
            </g>
          ) : (
            <polyline
              key={s.id}
              fill="none"
              stroke={s.couleur}
              strokeWidth="1.8"
              strokeOpacity={s.attenue ? 0.3 : 0.9}
              strokeDasharray={s.attenue ? "4 3" : undefined}
              points={s.points.map(([u, v]) => `${sx(u).toFixed(1)},${sy(v).toFixed(1)}`).join(" ")}
            >
              <title>{s.etiquette ?? s.legende}</title>
            </polyline>
          ),
        )}
      </svg>
      <figcaption className="graphe-legende">
        {legendes.map(([l, c]) => (
          <span key={l}>
            <span className="graphe-pastille" style={{ background: c }} aria-hidden /> {l}
          </span>
        ))}
      </figcaption>
    </figure>
  );
});
