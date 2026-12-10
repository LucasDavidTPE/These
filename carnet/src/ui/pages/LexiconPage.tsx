import { useEffect, useState } from "react";
import { citation } from "../../core/library";
import {
  IGNORED_PATH,
  KINDS,
  duplicates,
  ignoredJson,
  ignoredKeys,
  isSymbol,
  keysOf,
  kindOf,
  lexicon,
  lexiconGroups,
  nextNotationId,
  notationPath,
  patchNotation,
  type Kind,
  type Notation,
} from "../../core/lexicon";
import { lexiconUsage, usageOf, type Place, type Usage } from "../../core/lexiconUsage";
import { texPlain } from "../../core/tex";
import { normalize } from "../../core/text";
import { library } from "../../core/views";
import { downloadBytes, downloadText } from "../../platform/download";
import { useToday, useWs } from "../context";
import { Dialog } from "../components/Dialog";
import { Icon } from "../components/Icon";
import { Formula, Markdown, MathPreview } from "../components/Markdown";

const UNITS = ["MPa", "GPa", "kPa", "Pa", "°C", "K", "s", "Hz", "rad", "rad\\,s^{-1}", "°", "%", "mm", "m", "µm/m", "N", "kN", "kg\\,m^{-3}", "J", "W"];

/** The symbol as it will be printed: an equation, or the word of an acronym or a term. */
function Symbol({ n }: { n: Pick<Notation, "symbole" | "genre"> }) {
  return isSymbol(kindOf(n)) ? <Formula tex={n.symbole} plain /> : <span className="notation-mot">{n.symbole}</span>;
}

function Unit({ unit }: { unit: string }) {
  const u = unit.trim();
  if (!u) return null;
  return <span className="notation-unite">{/[\\^_{}]/.test(u) ? <Formula tex={`\\mathrm{${u}}`} plain /> : u}</span>;
}

function Places({ places, limit = 6 }: { places: readonly Place[]; limit?: number }) {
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

type Form = Omit<Notation, "id" | "references" | "variantes"> & { references: string; variantes: string };

function NotationDialog({ notation, symbol, onClose }: { notation?: Notation; symbol?: string; onClose: () => void }) {
  const ws = useWs();
  const list = lexicon(ws);
  const usage = lexiconUsage(ws);
  const { refs, byId } = library(ws);
  const [v, setV] = useState<Form>(() =>
    notation
      ? { ...notation, references: notation.references.join(", "), variantes: notation.variantes.join(", ") }
      : { symbole: symbol ?? "", nom: "", definition: "", unite: "", genre: "", references: "", variantes: "" },
  );
  const set = (m: Partial<Form>) => setV((x) => ({ ...x, ...m }));
  const split = (s: string) =>
    s
      .split(/[,;]/)
      .map((x) => x.trim())
      .filter(Boolean);
  const draft: Notation = { id: notation?.id ?? "", ...v, references: split(v.references), variantes: split(v.variantes) };
  const kind = kindOf(draft);
  const auto = kindOf({ ...draft, genre: "" });
  const symbolTyped = v.symbole.trim() !== "";
  const twin = symbolTyped ? list.find((o) => o.id !== notation?.id && keysOf(o).some((k) => keysOf(draft).includes(k))) : undefined;
  // Where it is used, to help write the definition.
  const used = symbolTyped ? usageOf(usage, draft) : { count: 0, places: [] };
  const refIds = draft.references.map((r) => refs.find((x) => x.cle === r || x.id === r)?.id ?? r);

  const save = async () => {
    if (!symbolTyped || !v.nom.trim()) return;
    const id = notation?.id ?? nextNotationId(list.map((n) => n.id));
    await ws.write(
      notationPath(id),
      patchNotation(ws.read(notationPath(id)), {
        symbole: v.symbole.trim(),
        nom: v.nom.trim(),
        definition: v.definition.trim(),
        unite: v.unite.trim(),
        genre: v.genre,
        references: refIds,
        variantes: draft.variantes,
      }),
    );
    onClose();
  };

  return (
    <Dialog
      title={notation ? "Notation" : "Nouvelle notation"}
      onClose={onClose}
      footer={
        <>
          {notation ? (
            <button
              className="bouton discret"
              onClick={() => {
                if (confirm(`Retirer « ${texPlain(notation.symbole)} » du lexique ? (Elle reste dans l'historique du dépôt.)`)) void ws.remove(notationPath(notation.id)).then(onClose);
              }}
            >
              Retirer
            </button>
          ) : null}
          <span className="espace" />
          <button className="bouton principal" onClick={() => void save()} disabled={!symbolTyped || !v.nom.trim()}>
            Enregistrer
          </button>
        </>
      }
    >
      <div className="formulaire">
        <div className="notation-saisie">
          <label>
            Symbole, sigle ou terme
            <input
              autoFocus={!symbol}
              className="mono"
              value={v.symbole}
              onChange={(e) => set({ symbole: e.target.value })}
              placeholder="E^*, \varphi, T_\mathrm{ref}, 2S2P1D…"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </label>
          <div className="notation-apercu" aria-live="polite">
            {symbolTyped ? <Symbol n={draft} /> : <span className="discret">Aperçu</span>}
          </div>
        </div>
        <label>
          Rangé dans
          <select value={v.genre} onChange={(e) => set({ genre: e.target.value as Kind | "" })}>
            <option value="">{KINDS.find((k) => k.id === auto)!.label} (trouvé tout seul)</option>
            {KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        {twin ? (
          <p className="avertissement petit">
            Déjà dans le lexique : <Symbol n={twin} /> {twin.nom}.
          </p>
        ) : null}
        <label>
          Nom
          <input autoFocus={!!symbol} value={v.nom} onChange={(e) => set({ nom: e.target.value })} placeholder={isSymbol(kind) ? "module complexe, angle de phase…" : "ce que le sigle veut dire"} />
        </label>
        <label>
          <span>
            Définition <span className="discret petit">(facultatif, Markdown et formules)</span>
          </span>
          <textarea
            rows={3}
            value={v.definition}
            onChange={(e) => set({ definition: e.target.value })}
            placeholder="Rapport de l'amplitude de contrainte $\sigma_0$ à celle de déformation $\varepsilon_0$…"
          />
          <MathPreview text={v.definition} />
        </label>
        {isSymbol(kind) ? (
          <div className="notation-saisie">
            <label>
              <span>
                Unité <span className="discret petit">(vide si sans dimension)</span>
              </span>
              <input
                className="mono"
                list="unites-lexique"
                value={v.unite}
                onChange={(e) => set({ unite: e.target.value })}
                placeholder="MPa, °C, rad\,s^{-1}"
                autoCapitalize="off"
                spellCheck={false}
              />
              <datalist id="unites-lexique">
                {UNITS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </label>
            <div className="notation-apercu">{v.unite.trim() ? <Unit unit={v.unite} /> : null}</div>
          </div>
        ) : null}
        <label>
          <span>
            Références <span className="discret petit">(clés ou numéros, séparés par des virgules)</span>
          </span>
          <input list="cles-lexique" value={v.references} onChange={(e) => set({ references: e.target.value })} placeholder="Olard2003, BIB-001" />
          <datalist id="cles-lexique">
            {refs.map((r) => (
              <option key={r.id} value={r.cle || r.id}>
                {citation(r) || r.titre}
              </option>
            ))}
          </datalist>
        </label>
        {refIds.some((id) => byId.get(id)) ? (
          <p className="petit discret">
            {refIds
              .map((id) => byId.get(id))
              .filter((r) => !!r)
              .map((r) => citation(r))
              .join(" · ")}
          </p>
        ) : null}
        {isSymbol(kind) ? (
          <label>
            <span>
              Autres écritures <span className="discret petit">(comptées comme la même notation)</span>
            </span>
            <input className="mono" value={v.variantes} onChange={(e) => set({ variantes: e.target.value })} placeholder="\phi, E^{\star}" autoCapitalize="off" spellCheck={false} />
          </label>
        ) : null}
        {used.count ? (
          <details className="notation-usages" open={!notation}>
            <summary>
              Utilisée {used.count} fois, {used.places.length} endroit{used.places.length > 1 ? "s" : ""}
            </summary>
            <Places places={used.places} limit={3} />
          </details>
        ) : null}
      </div>
    </Dialog>
  );
}

/** One line of the « to define » list: the symbol, how often, where first, and what to do. */
function ToDefine({ u, onDefine, onIgnore }: { u: Usage; onDefine: () => void; onIgnore: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="a-definir">
      <span className="notation-symbole">{u.kind === "symbole" ? <Formula tex={u.tex} plain /> : <span className="notation-mot">{u.tex}</span>}</span>
      <div className="notation-texte">
        <p className="petit">
          <strong>{u.count} fois</strong>{" "}
          <span className="discret">
            · {u.places[0]?.label}
            {u.places.length > 1 ? ` et ${u.places.length - 1} autre${u.places.length > 2 ? "s" : ""}` : ""}
          </span>
        </p>
        {open ? (
          <Places places={u.places} />
        ) : u.places[0] ? (
          <button className="notation-contexte apercu-lien" onClick={() => setOpen(true)} title="Voir tous les endroits">
            <Markdown text={u.places[0].context} />
          </button>
        ) : null}
      </div>
      <div className="a-definir-actions">
        <button className="bouton petit principal" onClick={onDefine}>
          Définir
        </button>
        <button className="bouton petit discret" onClick={onIgnore} title="Ne plus le proposer (unité imaginaire, sigle courant…)">
          Ignorer
        </button>
      </div>
    </li>
  );
}

/** Lexicon and notations of the thesis: the list of notations of the manuscript, kept as you write. */
export function LexiconPage({ focus, view: initialView, define }: { focus?: string; view?: string; define?: string }) {
  const ws = useWs();
  const today = useToday();
  const list = lexicon(ws);
  const usage = lexiconUsage(ws);
  const ignored = ignoredKeys(ws);
  const twins = duplicates(list);
  const { byId } = library(ws);
  const [view, setView] = useState<"liste" | "definir">(initialView === "definir" || define ? "definir" : "liste");
  const [query, setQuery] = useState("");
  // From a formula of the notes: « Définir » opens the dialog on its symbol.
  const [open, setOpen] = useState<Notation | { symbol: string } | "new" | null>(define ? { symbol: define } : null);
  const [places, setPlaces] = useState<string | null>(null);
  const [flash, setFlash] = useState(focus ?? null);
  const toDefine = usage.toDefine.length + usage.acronyms.length;

  useEffect(() => {
    if (!focus) return;
    document.getElementById(`notation-${focus}`)?.scrollIntoView({ block: "center" });
    const t = setTimeout(() => setFlash(null), 2400);
    return () => clearTimeout(t);
  }, [focus]);

  const q = normalize(query.trim());
  const shown = q ? list.filter((n) => normalize(`${n.symbole} ${texPlain(n.symbole)} ${n.nom} ${n.definition} ${n.variantes.join(" ")}`).includes(q)) : list;
  const ignore = (key: string) => ws.write(IGNORED_PATH, ignoredJson([...ignored, key]));
  const unignore = (key: string) => ws.write(IGNORED_PATH, ignoredJson([...ignored].filter((k) => k !== key)));
  const exportWord = async () => {
    const [{ docxFromBlocks }, { nomenclatureBlocks }] = await Promise.all([import("../../core/docx"), import("../../core/lexiconExport")]);
    downloadBytes(
      `notations-${today}.docx`,
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      docxFromBlocks(nomenclatureBlocks(list), "Liste des notations", new Date().toISOString()),
    );
  };
  const exportMarkdown = async () => {
    const { nomenclatureMarkdown } = await import("../../core/lexiconExport");
    downloadText(`notations-${today}.md`, "text/markdown", nomenclatureMarkdown(list));
  };

  return (
    <div className="page lexique">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Lexique</h1>
          <p className="discret">
            {list.length} notation{list.length > 1 ? "s" : ""}
            {toDefine ? ` · ${toDefine} à définir` : list.length ? " · tout est défini" : ""}
          </p>
        </div>
        <span className="espace" />
        {list.length ? (
          <>
            <button className="bouton petit" onClick={() => void exportWord()} title="La liste des notations du manuscrit, en tableaux, symboles et unités en équations Word">
              Word
            </button>
            <button className="bouton petit discret" onClick={() => void exportMarkdown()}>
              .md
            </button>
          </>
        ) : null}
        <button className="bouton principal petit" onClick={() => setOpen("new")}>
          + Notation
        </button>
      </header>

      <div className="segments" role="group" aria-label="Affichage du lexique">
        <button className={view === "liste" ? "actif" : ""} aria-pressed={view === "liste"} onClick={() => setView("liste")}>
          Notations ({list.length})
        </button>
        <button className={view === "definir" ? "actif" : ""} aria-pressed={view === "definir"} onClick={() => setView("definir")}>
          À définir ({toDefine})
        </button>
      </div>

      {view === "liste" ? (
        <>
          {list.length > 6 ? (
            <input
              type="search"
              className="lexique-filtre"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Chercher une notation, un mot de la définition…"
              aria-label="Filtrer le lexique"
            />
          ) : null}
          {twins.length ? (
            <div className="carte avertissement">
              {twins.map((g) => (
                <p key={g.map((n) => n.id).join()} className="petit">
                  <Icon name="alerte" size={16} /> Écrite deux fois : {g.map((n) => `${texPlain(n.symbole)} (${n.nom || "sans nom"})`).join(" et ")}.{" "}
                  <button className="lien-texte" onClick={() => setOpen(g[1]!)}>
                    Corriger
                  </button>
                </p>
              ))}
            </div>
          ) : null}
          {!list.length ? (
            <div className="carte lexique-vide">
              <h2>La liste des notations de ta thèse</h2>
              <p>
                Chaque symbole avec son nom, sa définition et son unité. Le Carnet les reconnaît dans tes formules (survole ou touche une formule pour la relire) et sort la liste toute prête pour le
                manuscrit, dans Word.
              </p>
              {usage.toDefine.length ? (
                <button className="bouton principal" onClick={() => setView("definir")}>
                  Commencer par les {usage.toDefine.length} notations déjà dans tes notes
                </button>
              ) : (
                <button className="bouton principal" onClick={() => setOpen("new")}>
                  Ajouter une première notation
                </button>
              )}
            </div>
          ) : null}
          {list.length && !shown.length ? <p className="discret">Aucune notation ne correspond.</p> : null}
          {lexiconGroups(shown).map((g) => (
            <section key={g.kind.id} className="carte lexique-groupe">
              <h2>
                {g.kind.label} <span className="discret">({g.notations.length})</span>
              </h2>
              <ul className="lexique-liste">
                {g.notations.map((n) => {
                  const u = usageOf(usage, n);
                  // A term is its own title: « courbe maîtresse », then what it means.
                  const term = kindOf(n) === "terme";
                  return (
                    <li key={n.id} id={`notation-${n.id}`} className={`notation${term ? " terme" : ""}${flash === n.id ? " vise" : ""}`}>
                      {term ? null : (
                        <span className="notation-symbole">
                          <Symbol n={n} />
                        </span>
                      )}
                      <div className="notation-texte">
                        <p className="notation-tete">
                          <button className="lien-texte notation-nom" onClick={() => setOpen(n)}>
                            {term ? n.symbole : n.nom || "Sans nom"}
                          </button>
                          <Unit unit={n.unite} />
                        </p>
                        {term && n.nom ? <p className="notation-sens">{n.nom}</p> : null}
                        {n.definition ? (
                          <div className="notation-def">
                            <Markdown text={n.definition} />
                          </div>
                        ) : null}
                        {n.references.length ? (
                          <p className="petit notation-refs">
                            {n.references.map((id) => {
                              const r = byId.get(id);
                              return r ? (
                                <a key={id} href={`#/lectures/${id}`}>
                                  {citation(r) || id}
                                </a>
                              ) : (
                                <span key={id} className="discret">
                                  {id}
                                </span>
                              );
                            })}
                          </p>
                        ) : null}
                        {places === n.id ? <Places places={u.places} /> : null}
                      </div>
                      {u.count ? (
                        <button className="notation-compte" aria-expanded={places === n.id} onClick={() => setPlaces(places === n.id ? null : n.id)} title="Où elle est écrite">
                          {u.count}×
                        </button>
                      ) : (
                        <span className="notation-compte vide" title="Pas encore dans tes notes">
                          0
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </>
      ) : (
        <>
          <section className="carte">
            <h2>Dans tes formules</h2>
            {usage.toDefine.length ? (
              <>
                <p className="discret petit">Les symboles écrits entre dollars dans tes notes, pas encore dans le lexique. Les plus utilisés d'abord.</p>
                <ul className="lexique-liste">
                  {usage.toDefine.map((u) => (
                    <ToDefine key={u.key} u={u} onDefine={() => setOpen({ symbol: u.tex })} onIgnore={() => void ignore(u.key)} />
                  ))}
                </ul>
              </>
            ) : (
              <p className="discret">Toutes les notations de tes formules sont dans le lexique.</p>
            )}
          </section>
          {usage.acronyms.length ? (
            <section className="carte">
              <h2>Sigles repérés</h2>
              <p className="discret petit">Écrits au moins deux fois dans tes notes.</p>
              <ul className="lexique-liste">
                {usage.acronyms.map((u) => (
                  <ToDefine key={u.key} u={u} onDefine={() => setOpen({ symbol: u.tex })} onIgnore={() => void ignore(u.key)} />
                ))}
              </ul>
            </section>
          ) : null}
          {ignored.size ? (
            <details className="carte lexique-ignores">
              <summary>Mis de côté ({ignored.size})</summary>
              <ul className="puces-ignorees">
                {[...ignored].sort().map((k) => (
                  <li key={k}>
                    <span>{k.startsWith("w:") ? k.slice(2) : <Formula tex={k} plain />}</span>
                    <button className="lien-texte petit" onClick={() => void unignore(k)}>
                      Reprendre
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </>
      )}

      {open ? (
        <NotationDialog notation={open === "new" || "symbol" in open ? undefined : open} symbol={open !== "new" && "symbol" in open ? open.symbol : undefined} onClose={() => setOpen(null)} />
      ) : null}
    </div>
  );
}
