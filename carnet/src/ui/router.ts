import { useEffect, useState } from "react";

export interface Route {
  /** First segment: "", "jour", "semaine", "journal", "echeances", "boite", "recherche", "reglages", "a-regler", "plus". */
  page: string;
  /** Remaining segments. */
  args: string[];
  query: URLSearchParams;
}

export function parseHash(hash: string): Route {
  const h = hash.replace(/^#\/?/, "");
  const [path = "", qs = ""] = h.split("?");
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  return { page: parts[0] ?? "", args: parts.slice(1), query: new URLSearchParams(qs) };
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export function go(href: string): void {
  window.location.hash = href.replace(/^#/, "");
}

/** Changes the address without a new step in the history nor a jump of the page (filters of a list). */
export function replaceHash(href: string): void {
  const hash = `#${href.replace(/^#/, "")}`;
  if (window.location.hash !== hash) window.history.replaceState(window.history.state, "", hash);
}
