import { useEffect, useState } from "react";
import { AGENDA_PATH } from "../../core/agenda";
import { PYTHON_TOOL_PATH } from "../../core/campaigns";
import { folderSupported, savedFolder } from "../../platform/folder";
import { isStandalone } from "../../platform/pwa";
import { isConfigured } from "../../platform/settings";
import { useApp, useWs } from "../context";

const HIDE_KEY = "carnet.demarrage-masque";

function hidden(): boolean {
  try {
    return localStorage.getItem(HIDE_KEY) === "1";
  } catch {
    return false;
  }
}

/** « Bien démarrer »: what is left to set up on this device, until done or hidden. */
export function GettingStarted() {
  const ws = useWs();
  const { settings, demo } = useApp();
  const [isHidden, setHidden] = useState(hidden);
  const [hasFolder, setHasFolder] = useState<boolean | null>(null);
  useEffect(() => {
    void savedFolder().then((h) => setHasFolder(!!h));
  }, []);
  if (demo || isHidden) return null;

  const steps: { done: boolean; label: string; href: string; optional?: boolean }[] = [
    { done: isConfigured(settings), label: "Relier le carnet à ton dépôt privé (pour le retrouver sur tous tes appareils)", href: "#/reglages" },
    {
      done: ["journal", "planning", "bibliotheque/references"].some((d) => ws.list(d).length > 0),
      label: "Reprendre les données de l'ancienne appli (dossier « Espace », ou le classeur Excel de bibliographie)",
      href: "#/reglages",
    },
    { done: isStandalone(), label: "Installer le carnet sur cet appareil (icône, fenêtre à part)", href: "#/reglages" },
    ...(folderSupported() ? [{ done: hasFolder === true, label: "Choisir le dossier « espace » de ce PC (PDF, Word)", href: "#/reglages" }] : []),
    { done: ws.exists(AGENDA_PATH), label: "Afficher ton agenda Outlook", href: "#/reglages", optional: true },
    { done: ws.exists(PYTHON_TOOL_PATH), label: "Installer l'outil Python dans le dépôt (une campagne → « Installer carnet.py »)", href: "#/campagnes", optional: true },
  ];
  const left = steps.filter((s) => !s.done);
  if (!left.length || hasFolder === null) return null;
  const done = steps.length - left.length;

  return (
    <section className="carte demarrage">
      <div className="carte-tete">
        <h2>
          Bien démarrer{" "}
          <span className="discret petit">
            ({done}/{steps.length})
          </span>
        </h2>
        <button
          className="bouton petit discret"
          onClick={() => {
            try {
              localStorage.setItem(HIDE_KEY, "1");
            } catch {
              // storage blocked: hidden for this session only
            }
            setHidden(true);
          }}
        >
          Masquer
        </button>
      </div>
      <ul className="etapes">
        {steps.map((s) => (
          <li key={s.label} className={s.done ? "fait" : undefined}>
            <span aria-hidden>{s.done ? "✓" : "○"}</span>{" "}
            {s.done ? (
              s.label
            ) : (
              <a href={s.href}>
                {s.label}
                {s.optional ? <span className="discret"> (facultatif)</span> : null}
              </a>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
