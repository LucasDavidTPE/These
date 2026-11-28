import { useState } from "react";
import { vscodeLink, type CampaignFigure } from "../../core/campaigns";
import { useApp } from "../context";
import { Dialog } from "./Dialog";

/** SVG of a figure as an image (scripts inside an SVG never run in an <img>). */
export function svgSrc(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** A figure, what produced it, and how to get back to its script. */
export function FigureView({ figure, svg, onClose }: { figure: CampaignFigure; svg: string; onClose: () => void }) {
  const { settings } = useApp();
  const [copied, setCopied] = useState(false);
  const i = figure.info;
  const link = i?.script ? vscodeLink(settings.repoFolder, i.script, i.ligne) : null;
  const copy = async () => {
    if (!i?.commande) return;
    try {
      await navigator.clipboard.writeText(i.commande);
      setCopied(true);
    } catch {
      // Clipboard refused: the command is shown anyway.
    }
  };
  return (
    <Dialog
      title={i?.titre || figure.name}
      onClose={onClose}
      footer={
        <>
          {link ? (
            <a className="bouton principal" href={link}>
              Ouvrir le script dans VS Code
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
              <dt>Relancer</dt>
              <dd>
                <code>{i.commande}</code>
              </dd>
            </>
          ) : null}
        </dl>
      ) : (
        <p className="discret">Pas de fiche à côté de cette figure (elle n'a pas été produite par carnet.figure).</p>
      )}
      {!link && i?.script ? (
        <p className="discret petit">Pour ouvrir le script d'un clic, indique le dossier du dépôt sur ce PC dans Réglages → Scripts Python.</p>
      ) : null}
    </Dialog>
  );
}
