import { useEffect, useState } from "react";
import { vscodeLink, type CampaignFigure } from "../../core/campaigns";
import { downloadText } from "../../platform/download";
import { useApp } from "../context";
import { Icon } from "./Icon";
import { Dialog } from "./Dialog";
import { DeleteButton } from "./Deletion";
import { EvidencePicker } from "./Evidence";
import { research } from "../../core/research";
import { arrowsTaken, typing } from "../keys";
import { scriptOf } from "../../core/python";
import { FileHistory } from "./FileHistory";

/** SVG of a figure as an image (scripts inside an SVG never run in an <img>). */
export function svgSrc(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** A figure, what produced it, and how to get back to its script. */
/** One figure, with the arrows (← →) or buttons to go through the others of the list. */
export function FigureView({ figures, start, onClose, fromScript, deletable }: { figures: CampaignFigure[]; start: number; onClose: () => void; fromScript?: string; deletable?: boolean }) {
  const { settings, ws } = useApp();
  const [copied, setCopied] = useState(false);
  const [versions, setVersions] = useState(false);
  const [index, setIndex] = useState(start);
  const figure = figures[index] ?? figures[0];
  const go = (d: number) => {
    setCopied(false);
    setIndex((x) => (x + d + figures.length) % figures.length);
  };
  useEffect(() => {
    if (figures.length < 2) return;
    const key = (e: KeyboardEvent) => {
      if (typing(e) || arrowsTaken(e)) return;
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [figures.length]);
  // Just deleted (the list is shorter while the sheet closes).
  if (!figure) return null;
  const svg = ws.read(figure.path) ?? "";
  const i = figure.info;
  const link = i?.script ? vscodeLink(settings.repoFolder, i.script, i.ligne) : null;
  // The script is in the repository: open it in the Carnet's Python, or run it again.
  const inCarnet = i?.script && scriptOf(i.script) && ws.exists(i.script) ? i.script : null;
  const pyHref = (more = "") => `#/python?script=${encodeURIComponent(inCarnet ?? "")}${more}`;
  const copy = async () => {
    if (!i?.commande) return;
    try {
      await navigator.clipboard.writeText(i.commande);
      setCopied(true);
    } catch {
      // Clipboard refused: the command is shown anyway.
    }
  };
  if (versions) return <FileHistory path={figure.path} title={i?.titre || figure.name} onClose={() => setVersions(false)} />;
  return (
    <Dialog
      title={i?.titre || figure.name}
      onClose={onClose}
      footer={
        <>
          {figures.length > 1 ? (
            <span className="figure-nav">
              <button className="icone" onClick={() => go(-1)} aria-label="Figure précédente">
                <Icon name="gauche" />
              </button>
              <span className="petit discret">
                {index + 1} / {figures.length}
              </span>
              <button className="icone" onClick={() => go(1)} aria-label="Figure suivante">
                <Icon name="droite" />
              </button>
            </span>
          ) : null}
          {research(ws).hypotheses.length ? <EvidencePicker cible={figure.path} small={false} /> : null}
          <button className="bouton" onClick={() => downloadText(`${figure.name}.svg`, "image/svg+xml", svg)} title="Pour l'insérer dans Word (Insertion → Images) ou une présentation">
            Télécharger (SVG)
          </button>
          {ws.history() ? (
            <button className="bouton" onClick={() => setVersions(true)} title="Les versions précédentes de la figure (chaque « Relancer » en garde une)">
              Versions
            </button>
          ) : null}
          {inCarnet ? (
            <>
              {fromScript !== inCarnet ? (
                <a className="bouton" href={pyHref()} onClick={onClose}>
                  Ouvrir le script
                </a>
              ) : null}
              <a
                className="bouton principal"
                href={pyHref(`&relancer=${encodeURIComponent(figure.path)}`)}
                onClick={onClose}
                title="Exécute le script dans le Carnet et remplace cette figure (l'ancienne reste dans ses versions)"
              >
                Relancer
              </a>
            </>
          ) : null}
          {link ? (
            <a className={inCarnet ? "bouton" : "bouton principal"} href={link}>
              {inCarnet ? "VS Code" : "Ouvrir le script dans VS Code"}
            </a>
          ) : null}
          {i?.commande ? (
            <button className="bouton" onClick={() => void copy()}>
              {copied ? "Commande copiée ✓" : "Copier la commande"}
            </button>
          ) : null}
        </>
      }
    >
      <img className="figure-grande" src={svgSrc(svg)} alt={i?.titre || figure.name} />
      {i ? (
        <dl className="meta">
          <dt>Script</dt>
          <dd>
            <code>
              {i.script}
              {i.ligne ? `:${i.ligne}` : ""}
            </code>
          </dd>
          <dt>Produite</dt>
          <dd>
            {i.date.replace("T", " à ")} {i.poste ? `sur ${i.poste}` : ""}
          </dd>
          {i.donnees.length ? (
            <>
              <dt>Données</dt>
              <dd>
                {i.donnees.map((d) => (
                  <code key={d} className="bloc">
                    {d}
                  </code>
                ))}
              </dd>
            </>
          ) : null}
          {i.commande ? (
            <>
              <dt>Dans VS Code</dt>
              <dd>
                <code>{i.commande}</code>
              </dd>
            </>
          ) : null}
        </dl>
      ) : (
        <p className="discret">Pas de fiche à côté de cette figure (elle n'a pas été produite par carnet.figure).</p>
      )}
      {!link && !inCarnet && i?.script ? <p className="discret petit">Pour ouvrir le script d'un clic, indique le dossier du dépôt sur ce PC dans Réglages → Scripts Python.</p> : null}
      {deletable ? <DeleteButton bottom small target={{ kind: "figure", key: figure.path }} label="Supprimer la figure…" after={onClose} /> : null}
    </Dialog>
  );
}
