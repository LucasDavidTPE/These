import { useEffect } from "react";

/** Reached from a link (`?p=PIS-002`): the element `prefix-id` scrolls into view once the page is drawn. */
export function useFocus(id: string | undefined, prefix: string): void {
  useEffect(() => {
    if (!id) return;
    const t = window.setTimeout(() => document.getElementById(`${prefix}-${id}`)?.scrollIntoView({ block: "center" }), 50);
    return () => clearTimeout(t);
  }, [id, prefix]);
}
