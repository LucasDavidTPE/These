import { useEffect, useState } from "react";
import { OFFICIAL_DOCS, PYTHON_GUIDE, inlineCode, searchCarnetDocs, type CarnetDoc } from "../../../core/pythonDocs";
import { normalize } from "../../../core/text";
import { copyRich } from "../../../platform/clipboard";
import { CARNET_DOCS } from "./carnetDocs";

function Inline({ text }: { text: string }) {
  return (
    <>
      {inlineCode(text).map((p, i) => (p.code ? <code key={i}>{p.text}</code> : <span key={i}>{p.text}</span>))}
    </>
  );
}

function FunctionDoc({ d, onInsert, H }: { d: CarnetDoc; onInsert?: (example: string) => void; H: "h3" | "h4" }) {
  const [copied, setCopied] = useState(false);
  return (
    <article className="aide-fonction" id={`aide-${d.name}`} tabIndex={-1}>
      <H>
        <code>carnet.{d.signature}</code>
        {d.returns ? <span className="discret petit"> → {d.returns}</span> : null}
      </H>
      <p>
        <Inline text={d.summary} />
      </p>
      {d.body.map((p) => (
        <p key={p} className="petit">
          <Inline text={p} />
        </p>
      ))}
      <p className="petit aide-carnet">
        <strong>Dans le Carnet :</strong> {d.inCarnet ? <Inline text={d.inCarnet} /> : "pareil que dans VS Code."}
      </p>
      {d.example ? (
        <div className="aide-exemple">
          <pre tabIndex={0} aria-label={`Exemple de carnet.${d.name}`}>
            {d.example}
          </pre>
          <div className="actions gauche">
            {onInsert ? (
              <button className="bouton petit principal" onClick={() => onInsert(d.example)} aria-label={`Insérer l'exemple de carnet.${d.name} dans le script`}>
                Insérer
              </button>
            ) : null}
            <button
              className="bouton petit"
              onClick={() => void copyRich(d.example).then((ok) => setCopied(ok))}
              aria-label={`Copier l'exemple de carnet.${d.name}`}
            >
              {copied ? "Copié" : "Copier"}
            </button>
          </div>
        </div>
      ) : null}
    </article>
  );
}

/**
 * The help of the Python page: the functions of `carnet` (from carnet.py itself), « Bien
 * démarrer », and the official documentation of the other modules. Searchable; works without
 * Python. In the page, « Insérer » puts an example at the caret of the editor.
 */
export function PythonHelp({ onInsert, focus, headingLevel = 2 }: { onInsert?: (example: string) => void; focus?: { name: string; n: number } | null; headingLevel?: 2 | 3 }) {
  const [query, setQuery] = useState("");
  const q = normalize(query.trim());
  const functions = searchCarnetDocs(CARNET_DOCS.functions, query);
  const guide = q ? PYTHON_GUIDE.filter((s) => q.split(/\s+/).every((w) => normalize([s.title, ...s.paragraphs, s.code ?? ""].join(" ")).includes(w))) : PYTHON_GUIDE;
  const H = `h${headingLevel}` as "h2" | "h3";
  const H2 = `h${headingLevel + 1}` as "h3" | "h4";

  // « Voir dans l'aide » from the editor: that function, shown and focused.
  useEffect(() => {
    if (!focus) return;
    const el = document.getElementById(`aide-${focus.name}`);
    el?.scrollIntoView({ block: "start" });
    el?.focus({ preventScroll: true });
  }, [focus]);

  return (
    <div className="aide-python">
      <input
        type="search"
        className="aide-recherche"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Chercher (figure, données, racine…)"
        aria-label="Chercher dans l'aide Python"
      />
      <section aria-labelledby="aide-carnet-titre">
        <H id="aide-carnet-titre">Le module carnet</H>
        {!q ? (
          <p className="petit discret">
            <Inline text={`${CARNET_DOCS.summary} \`import carnet\` en haut du script, puis :`} />
          </p>
        ) : null}
        {functions.length ? functions.map((d) => <FunctionDoc key={d.name} d={d} onInsert={onInsert} H={H2} />) : <p className="discret petit">Aucune fonction de carnet ne parle de « {query} ».</p>}
      </section>
      {guide.length ? (
        <section aria-labelledby="aide-demarrer-titre">
          <H id="aide-demarrer-titre">Bien démarrer</H>
          {guide.map((s) => (
            <div key={s.id} className="aide-guide">
              <H2>{s.title}</H2>
              {s.paragraphs.map((p) => (
                <p key={p} className="petit">
                  <Inline text={p} />
                </p>
              ))}
              {s.code ? (
                <pre className="aide-code" tabIndex={0} aria-label={`Code : ${s.title}`}>
                  {s.code}
                </pre>
              ) : null}
            </div>
          ))}
          {CARNET_DOCS.show && !q ? (
            <p className="petit">
              <code>plt.show()</code> : <Inline text={CARNET_DOCS.show} />
            </p>
          ) : null}
        </section>
      ) : null}
      <section aria-labelledby="aide-modules-titre">
        <H id="aide-modules-titre">Les autres modules</H>
        <p className="petit discret">Dans l'éditeur, F1 sur un nom de numpy, pandas… montre sa documentation. La documentation complète, en ligne :</p>
        <ul className="aide-liens">
          {OFFICIAL_DOCS.map((l) => (
            <li key={l.name}>
              <a href={l.href} target="_blank" rel="noopener noreferrer">
                {l.name}
              </a>{" "}
              <span className="discret petit">— {l.what}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
