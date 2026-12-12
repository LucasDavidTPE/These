/** Line icons (24 × 24, currentColor), drawn inline: no icon font, nothing to download. */
const PATHS: Record<string, string> = {
  jour: "M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  semaine: "M4 5h16v15H4zM4 9h16M9 3v4M15 3v4M8 13h2M14 13h2M8 16h2",
  plus: "M12 5v14M5 12h14",
  boite: "M4 13l2-8h12l2 8M4 13v6h16v-6M4 13h5l1 2h4l1-2h5",
  menu: "M4 7h16M4 12h16M4 17h16",
  journal: "M6 3h11a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6zM9 3v18M12 8h3M12 12h3",
  echeances: "M6 3v18M6 4h11l-2 4 2 4H6",
  recherche: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20 20",
  reglages:
    "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19 12l2-1-1-3-2 .3-1.5-1.5L17 5l-3-1-1 2h-2L10 4 7 5l.5 2.3L6 8.8 4 8.5l-1 3 2 1v1l-2 1 1 3 2-.3 1.5 1.5L7 19l3 1 1-2h2l1 2 3-1-.5-2.3 1.5-1.5 2 .3 1-3-2-1z",
  alerte: "M12 4l9 16H3zM12 10v4M12 17v.5",
  gauche: "M15 5l-7 7 7 7",
  droite: "M9 5l7 7-7 7",
  fermer: "M6 6l12 12M18 6L6 18",
  poubelle: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
  crayon: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4",
  calendrier: "M4 5h16v15H4zM4 9h16M9 3v4M15 3v4M12 12v5M9.5 14.5h5",
  synchro: "M4 12a8 8 0 0 1 14-5.3M20 4v4h-4M20 12a8 8 0 0 1-14 5.3M4 20v-4h4",
  tache: "M9 12l2 2 4-4M5 4h14v16H5z",
  note: "M6 4h12v16H6zM9 8h6M9 12h6M9 16h4",
  sigma: "M17 5H7l6 7-6 7h10",
  boussole: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.5 8.5l-2.2 4.8-4.8 2.2 2.2-4.8z",
  balance: "M12 4v16M8 20h8M5 7h14M5 7l-2.5 6a2.5 2.5 0 0 0 5 0zM19 7l-2.5 6a2.5 2.5 0 0 0 5 0z",
  lien: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  manuscrit: "M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7zM14 3v4h4M9 13l1.5 4L12 13l1.5 4L15 13",
  livre: "M4 5a2 2 0 0 1 2-2h5v17H6a2 2 0 0 0-2 2zM20 5a2 2 0 0 0-2-2h-5v17h5a2 2 0 0 1 2 2zM4 5v17M20 5v17",
  dossier: "M3 6h6l2 2h10v11H3z",
  pupitre: "M3 7c3-1.3 6-1 9 1 3-2 6-2.3 9-1v6c-3-1.3-6-1-9 1-3-2-6-2.3-9-1zM12 8v6M12 14v6M8 21h8",
  comparer: "M3 5h8v14H3zM13 5h8v14h-8zM6 9h2M16 9h2",
  agrandir: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  reduire: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5",
  moins: "M5 12h14",
  frise: "M3 5h18M3 19h18M5 9h8v3H5zM9 14h10v3H9z",
  tableau: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  minuteur: "M10 2h4M12 2v3M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9v4l2.5 2.5M19 6l1.5-1.5",
  essai: "M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9",
  code: "M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 4l-3 16",
  lune: "M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z",
};

export function Icon({ name, size = 20, title }: { name: keyof typeof PATHS | string; size?: number; title?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
    >
      {title ? <title>{title}</title> : null}
      <path d={PATHS[name] ?? ""} />
    </svg>
  );
}
