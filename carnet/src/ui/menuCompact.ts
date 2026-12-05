/**
 * Menu latéral réduit aux icônes. Par défaut, seulement dans le lecteur et sur un petit écran
 * (portable, ou zoom Windows à 125–150 %) ; le bouton « Réduire le menu » fixe le choix pour
 * toutes les pages, sur cet appareil seulement.
 */
import { useCallback, useEffect, useState } from "react";
import { prefs } from "../platform/prefs";

const CLE = "carnet.menu";
/** Largeur de fenêtre (px CSS, zoom compris) en dessous de laquelle le lecteur réduit le menu. */
export const SEUIL_MENU_COMPACT = 1500;

type Choix = "etroite" | "large" | null;

export function useMenuCompact(): { choix: Choix; petit: boolean; basculer(etroite: boolean): void } {
  const [choix, setChoix] = useState<Choix>(() => {
    const v = prefs.get(CLE);
    return v === "etroite" || v === "large" ? v : null;
  });
  const [petit, setPetit] = useState(() => window.innerWidth < SEUIL_MENU_COMPACT);
  useEffect(() => {
    const maj = () => setPetit(window.innerWidth < SEUIL_MENU_COMPACT);
    window.addEventListener("resize", maj);
    return () => window.removeEventListener("resize", maj);
  }, []);
  const basculer = useCallback((etroite: boolean) => {
    const n: Choix = etroite ? "large" : "etroite";
    setChoix(n);
    prefs.set(CLE, n);
  }, []);
  return { choix, petit, basculer };
}
