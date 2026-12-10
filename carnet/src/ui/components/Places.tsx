import { useState } from "react";
import { linksTo } from "../../core/links";
import type { Place } from "../../core/sources";
import { useWs } from "../context";
import { Icon } from "./Icon";
import { Markdown } from "./Markdown";

/** Where something is written: each place, with the sentence around; the first `limit`, then « and n others ». */
export function Places({ places, limit = 6 }: { places: readonly Place[]; limit?: number }) {
  const [all, setAll] = useState(false);
  const shown = all ? places : places.slice(0, limit);
  return (
    <ul className="notation-lieux">
      {shown.map((p) => (
        <li key={`${p.href}|${p.label}`}>
          <a href={p.href}>{p.label}</a>
          <div className="notation-contexte">
            <Markdown text={p.context} />
          </div>
        </li>
      ))}
      {places.length > shown.length ? (
        <li>
          <button className="lien-texte petit" onClick={() => setAll(true)}>
            et {places.length - shown.length} autre{places.length - shown.length > 1 ? "s" : ""}
          </button>
        </li>
      ) : null}
    </ul>
  );
}

/** The places of the notes that link to this page (`[[key]]`, or a citation for a reference); nothing when there is none. */
export function Backlinks({ keys, title = "Cité dans", limit = 4 }: { keys: readonly string[]; title?: string; limit?: number }) {
  const ws = useWs();
  const places: Place[] = [];
  for (const k of keys) for (const p of linksTo(ws, k)) if (!places.some((q) => q.href === p.href && q.label === p.label)) places.push(p);
  if (!places.length) return null;
  return (
    <section className="carte liens-retour">
      <h2>
        <Icon name="lien" size={18} /> {title} <span className="discret">({places.length})</span>
      </h2>
      <Places places={places} limit={limit} />
    </section>
  );
}

/** « Cité 2 fois » under a lead or a request, unfolding the places. */
export function CitedIn({ id }: { id: string }) {
  const ws = useWs();
  const places = linksTo(ws, id);
  if (!places.length) return null;
  return (
    <details className="cite-dans">
      <summary className="petit">
        <Icon name="lien" size={14} /> Cité {places.length} fois
      </summary>
      <Places places={places} limit={3} />
    </details>
  );
}
