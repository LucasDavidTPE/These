/**
 * Menu latéral réduit aux icônes. Par défaut, dans le lecteur sur un petit écran (portable, ou zoom
 * Windows à 125–150 %) et tant que le pupitre est à côté de la liste ; le bouton « Réduire le menu »
 * (ou Ctrl+B) fixe le choix, sur cet appareil seulement : un choix pour le pupitre, un pour le reste.
 */
import { useCallback, useEffect, useState } from "react";
import { prefs } from "../platform/prefs";

const CLE = "carnet.menu";
const CLE_PUPITRE = "carnet.menu.pupitre";
/** Largeur de fenêtre (px CSS, zoom compris) en dessous de laquelle le lecteur réduit le menu. */
export const SEUIL_MENU_COMPACT = 1500;

type Choix = "etroite" | "large" | null;

const lire = (cle: string): Choix => {
  const v = prefs.get(cle);
  return v === "etroite" || v === "large" ? v : null;
};

export function useMenuCompact(): { choix: Choix; pupitre: Choix; petit: boolean; basculer(etroite: boolean, pupitre?: boolean): void } {
  const [choix, setChoix] = useState<Choix>(() => lire(CLE));
  const [pupitre, setPupitre] = useState<Choix>(() => lire(CLE_PUPITRE));
  const [petit, setPetit] = useState(() => window.innerWidth < SEUIL_MENU_COMPACT);
  useEffect(() => {
    const maj = () => setPetit(window.innerWidth < SEUIL_MENU_COMPACT);
    window.addEventListener("resize", maj);
    return () => window.removeEventListener("resize", maj);
  }, []);
  const basculer = useCallback((etroite: boolean, auPupitre = false) => {
    const n: Choix = etroite ? "large" : "etroite";
    (auPupitre ? setPupitre : setChoix)(n);
    prefs.set(auPupitre ? CLE_PUPITRE : CLE, n);
  }, []);
  return { choix, pupitre, petit, basculer };
}
