import { useEffect, useRef, useState } from "react";
import { campaigns, vscodeLink, type CampaignFigure } from "../../core/campaigns";
import {
  captureOf,
  downloadSize,
  errorHint,
  errorTitle,
  figurePaths,
  figureRecord,
  figuresOfScript,
  keptProduct,
  localIso,
  newScriptPath,
  neededPackages,
  progressText,
  pythonScripts,
  pythonTemplate,
  renamedScriptPath,
  scriptOf,
  scriptRoots,
  trashPath,
  withScript,
  type PyError,
  type PyManifest,
  type PyProduct,
} from "../../core/python";
import { DEMO_SCRIPT_PATH } from "../../core/pythonDemo";
import { downloadBytes, downloadText } from "../../platform/download";
import { folderSupported, pickFolder, savedRoots } from "../../platform/folder";
import { prefs } from "../../platform/prefs";
import type { PyFigure, RunResult } from "../../platform/python/protocol";
import { python, pythonCached, pythonManifest, PYODIDE_VERSION, type Needs, type Progress } from "../../platform/python/session";
import { replaceHash } from "../router";
import { useApp } from "../context";
import { useMedia } from "../useMedia";
import { CodeEditor } from "../components/CodeEditor";
import { FigureView, svgSrc } from "../components/FigureView";
import { Icon } from "../components/Icon";
import { inTrash } from "../../core/deletion";
import { useConfirm } from "../components/Deletion";
import { PythonHelp } from "../components/python/PythonHelp";

const LAST = "carnet.python.script";
const SIDE = "carnet.python.cote";
const MAX_LINES = 4000;
type Line = { stream: "out" | "err"; text: string };
type Status = { kind: "idle" } | { kind: "running"; since: number } | { kind: "stopped"; message: string };

const mo = (n: number) => `${Math.max(1, Math.round(n / 1e6))} Mo`;

/** The scripts, by campaign (PC: a column; phone: a list to choose from). */
function ScriptPicker({ current, onPick, wide }: { current: string; onPick: (p: string) => void; wide: boolean }) {
  const { ws } = useApp();
  const scripts = pythonScripts(ws);
  const titles = new Map(campaigns(ws).campaigns.map((c) => [c.slug, c.titre]));
  const groups = new Map<string, typeof scripts>();
  for (const s of scripts) {
    const k = s.campaign ? (titles.get(s.campaign) ?? s.campaign) : "Sans campagne";
    groups.set(k, [...(groups.get(k) ?? []), s]);
  }
  if (!wide)
    return (
      <label className="python-choix">
        <span className="discret petit">Script</span>
        <select value={current} onChange={(e) => onPick(e.target.value)}>
          {[...groups].map(([g, list]) => (
            <optgroup key={g} label={g}>
              {list.map((s) => (
                <option key={s.path} value={s.path}>
                  {s.name}.py
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
    );
  return (
    <nav className="python-liste" aria-label="Scripts">
      {[...groups].map(([g, list]) => (
        <div key={g}>
          <h2 className="python-groupe">{g}</h2>
          <ul>
            {list.map((s) => (
              <li key={s.path}>
                <button className={s.path === current ? "actif" : undefined} aria-current={s.path === current ? "true" : undefined} onClick={() => onPick(s.path)} title={s.path}>
                  {s.name}.py
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function NewScript({ onCreated, campaign }: { onCreated: (p: string) => void; campaign: string | null }) {
  const { ws } = useApp();
  const cs = campaigns(ws).campaigns;
  const [name, setName] = useState("");
  const [where, setWhere] = useState(campaign ?? "");
  const create = async () => {
    const n = name.trim();
    if (!n) return;
    const c = cs.find((x) => x.slug === where) ?? null;
    const path = newScriptPath(n, c?.slug ?? null);
    if (!ws.exists(path)) await ws.write(path, pythonTemplate(n, c));
    setName("");
    onCreated(path);
  };
  return (
    <form
      className="python-nouveau"
      onSubmit={(e) => {
        e.preventDefault();
        void create();
      }}
    >
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom du script (courbe maîtresse…)" aria-label="Nom du nouveau script" />
      <select value={where} onChange={(e) => setWhere(e.target.value)} aria-label="Campagne du nouveau script">
        <option value="">Sans campagne (scripts/)</option>
        {cs.map((c) => (
          <option key={c.slug} value={c.slug}>
            {c.titre}
          </option>
        ))}
      </select>
      <button className="bouton petit" type="submit" disabled={!name.trim()}>
        Nouveau script
      </button>
    </form>
  );
}

/** Folders (PC) or files (phone) the script reads. */
function DataPanel({ code }: { code: string }) {
  const roots = scriptRoots(code);
  const [names, setNames] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState<string[]>(() => [...python.picked.keys()]);
  useEffect(() => {
    void savedRoots().then(setNames);
  }, []);
  if (folderSupported()) {
    if (!roots.length) return null;
    return (
      <div className="python-donnees">
        <span className="discret petit">Données lues dans les dossiers de ce PC (copiées dans Python à la demande, jamais envoyées) :</span>
        {roots.map((r) => (
          <span key={r} className="python-racine">
            <code>{r}</code> {names[r] ? <>→ {names[r]}</> : <span className="discret">(non choisi)</span>}
            <button className="bouton petit discret" onClick={() => void pickFolder(r, "read").then(() => savedRoots().then(setNames))}>
              {names[r] ? "Changer…" : "Choisir le dossier…"}
            </button>
          </span>
        ))}
      </div>
    );
  }
  return (
    <div className="python-donnees">
      <span className="discret petit">
        Sur cet appareil, choisis les fichiers de données du script : un fichier est pris pour <code>carnet.donnees("…/son-nom.csv")</code>.
      </span>
      <label className="bouton petit">
        Fichiers de données…
        <input
          type="file"
          multiple
          hidden
          onChange={(e) => {
            for (const f of e.target.files ?? []) python.picked.set(f.name, f);
            setPicked([...python.picked.keys()]);
            e.target.value = "";
          }}
        />
      </label>
      {picked.length ? <span className="petit">{picked.join(", ")}</span> : null}
    </div>
  );
}

function ErrorBox({ e, script, onLine }: { e: PyError; script: string; onLine: (n: number) => void }) {
  const hint = errorHint(e);
  return (
    <div className="python-erreur" role="alert">
      <strong>{errorTitle(e)}</strong>
      {hint ? <p className="petit">{hint}</p> : null}
      {e.frames.length ? (
        <ol className="python-pile">
          {e.frames.map((f, i) => (
            <li key={i}>
              {f.file === script ? (
                <button className="lien-texte" onClick={() => onLine(f.line)}>
                  ligne {f.line}
                </button>
              ) : (
                <span className="discret">
                  {f.file}, ligne {f.line}
                </span>
              )}
              {f.func && f.func !== "<module>" ? <span className="discret"> dans {f.func}</span> : null}
              {f.code ? <code className="bloc">{f.code}</code> : null}
            </li>
          ))}
        </ol>
      ) : null}
      <details>
        <summary className="petit">Traceback complet</summary>
        <pre>{e.text}</pre>
      </details>
    </div>
  );
}

function FigureCard({ f, script, result, saved, onSaved }: { f: PyFigure; script: string; result: RunResult; saved: string; onSaved: (p: string) => void }) {
  const { ws, settings } = useApp();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(f.titre || `${scriptOf(script)?.name ?? "figure"} ${f.rang}`);
  const [msg, setMsg] = useState("");
  const where = saved || f.enregistree;
  const save = async () => {
    const t = title.trim() || `Figure ${f.rang}`;
    const paths = figurePaths(script, t);
    const old = ws.read(paths.json);
    if (old && !old.includes(`"script": ${JSON.stringify(script)}`) && !window.confirm(`${paths.svg} existe déjà (une figure d'un autre script). La remplacer ?`)) return;
    try {
      const svg = await python.figureSvg(f.rang, t);
      if (svg.length > 8e6) return setMsg(`SVG de ${mo(svg.length)} : trop lourd pour le dépôt. Dans le script, ax.plot(..., rasterized=True) l'allège beaucoup.`);
      await ws.writeMany([
        { path: paths.svg, content: svg },
        {
          path: paths.json,
          content: figureRecord({
            titre: t,
            script,
            ligne: f.ligne,
            date: localIso(new Date()),
            poste: settings.device,
            python: result.python,
            donnees: result.donnees,
            empreinteScript: result.empreinte,
            capture: f.rang,
          }),
        },
      ]);
      setEditing(false);
      setMsg(svg.length > 2e6 ? `Enregistrée, mais ${mo(svg.length)} : rasterized=True allégerait le SVG.` : "");
      onSaved(paths.svg);
    } catch {
      setMsg("Python a été arrêté depuis : relance le script pour enregistrer la figure.");
    }
  };
  const png = async () => {
    try {
      const blob = await python.figurePng(f.rang, 200);
      downloadBytes(`${figurePaths(script, title).svg.split("/").pop()!.replace(/\.svg$/, "")}.png`, "image/png", new Uint8Array(await blob.arrayBuffer()));
    } catch {
      setMsg("Python a été arrêté depuis : relance le script pour le PNG.");
    }
  };
  const slug = scriptOf(script)?.campaign;
  return (
    <figure className="python-figure">
      <img src={svgSrc(f.svg)} alt={f.titre || `Figure ${f.rang}`} />
      <figcaption>
        <span className="figure-titre">{f.titre || `Figure ${f.rang}`}</span>
        {f.ligne ? <span className="discret petit"> · plt.show() ligne {f.ligne}</span> : null}
      </figcaption>
      {editing ? (
        <form
          className="ajout"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <input value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Titre de la figure" autoFocus />
          <button className="bouton petit principal" type="submit">
            Enregistrer
          </button>
          <button className="bouton petit discret" type="button" onClick={() => setEditing(false)}>
            Annuler
          </button>
        </form>
      ) : (
        <div className="actions gauche">
          {where ? (
            <span className="petit python-enregistree">
              ✓{" "}
              {slug ? (
                <a href={`#/campagnes/${slug}`} title={where}>
                  Dans la campagne
                </a>
              ) : (
                <code>{where}</code>
              )}
            </span>
          ) : (
            <button className="bouton petit principal" onClick={() => setEditing(true)}>
              Enregistrer la figure
            </button>
          )}
          <button className="bouton petit" onClick={() => downloadText(`${title || "figure"}.svg`, "image/svg+xml", f.svg)}>
            SVG
          </button>
          <button className="bouton petit" onClick={() => void png()}>
            PNG
          </button>
        </div>
      )}
      {msg ? <p className="petit discret">{msg}</p> : null}
    </figure>
  );
}

function NeedsBox({ needs, onRetry }: { needs: Needs; onRetry: () => void }) {
  if (needs.kind === "fichier")
    return (
      <div className="python-besoin" role="status">
        <p>
          Le script lit <code>{needs.ref}</code> : choisis le fichier <strong>{needs.name}</strong> sur cet appareil.
        </p>
        <label className="bouton principal petit">
          Choisir {needs.name}…
          <input
            type="file"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              python.picked.set(needs.name, f);
              onRetry();
            }}
          />
        </label>
      </div>
    );
  return (
    <div className="python-besoin" role="status">
      <p>
        Le script lit <code>{needs.ref}</code>.{" "}
        {needs.kind === "dossier" ? (
          <>
            Choisis le dossier « {needs.root} » de ce PC (une fois pour toutes, comme <code>python carnet.py racine {needs.root} …</code> dans VS Code).
          </>
        ) : (
          <>Le navigateur demande de redonner l'accès au dossier « {needs.root} ».</>
        )}
      </p>
      <button
        className="bouton principal petit"
        onClick={() => {
          if (needs.kind === "dossier") void pickFolder(needs.root, "read").then((h) => h && onRetry());
          else onRetry();
        }}
      >
        {needs.kind === "dossier" ? `Choisir le dossier « ${needs.root} »…` : "Autoriser et relancer"}
      </button>
    </div>
  );
}

/** Python in the Carnet: write, run, see the output and the figures, keep them with their script. */
/** `relancer`: a figure to run its script again for (and replace); `executer`: run the script at once (« Relancer » from a manuscript figure's source). */
export function PythonPage({ script, relancer, executer }: { script?: string; relancer?: string; executer?: boolean }) {
  const { ws, settings, notify } = useApp();
  const [confirming, ask] = useConfirm();
  const wide = useMedia("(min-width: 1280px)");
  const all = pythonScripts(ws);
  const fallback = [prefs.get(LAST), DEMO_SCRIPT_PATH].find((p) => p && ws.exists(p)) ?? all[0]?.path ?? "";
  const [path, setPath] = useState(() => (script && ws.exists(script) ? script : fallback));
  const stored = ws.read(path);
  const [code, setCode] = useState(stored ?? "");
  const dirty = useRef(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [progress, setProgress] = useState<Progress | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [needs, setNeeds] = useState<Needs | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [saved, setSaved] = useState<Record<number, string>>({});
  const [goto, setGoto] = useState<{ line: number; n: number } | null>(null);
  const [manifest, setManifest] = useState<PyManifest | null | undefined>(undefined);
  const [cached, setCached] = useState(false);
  const [shown, setShown] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [replace, setReplace] = useState(relancer ?? "");
  const [side, setSideState] = useState<"sortie" | "aide">(() => (prefs.get(SIDE) === "aide" ? "aide" : "sortie"));
  const [insertion, setInsertion] = useState<{ text: string; n: number } | null>(null);
  const [helpFocus, setHelpFocus] = useState<{ name: string; n: number } | null>(null);
  const sideRef = useRef<HTMLDivElement>(null);
  const setSide = (v: "sortie" | "aide") => {
    setSideState(v);
    prefs.set(SIDE, v);
  };
  const openHelp = (name?: string) => {
    setSide("aide");
    if (name) setHelpFocus({ name, n: Date.now() });
    if (!window.matchMedia("(min-width: 900px)").matches) window.setTimeout(() => sideRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };
  const consoleRef = useRef<HTMLPreElement>(null);
  const sortieRef = useRef<HTMLElement>(null);

  useEffect(() => {
    void pythonManifest().then(setManifest);
    void pythonCached().then(setCached);
  }, []);

  // The file changed elsewhere (sync) and nothing is typed here: show it.
  useEffect(() => {
    if (!dirty.current && stored !== null) setCode(stored);
  }, [stored]);

  // Saved 1 s after typing stops (and when leaving the script or the page).
  const save = async (p = path, c = code) => {
    if (!p || !dirty.current) return;
    dirty.current = false;
    if (ws.read(p) !== c) await ws.write(p, c);
  };
  useEffect(() => {
    if (!dirty.current) return;
    const t = window.setTimeout(() => void save(), 1000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);
  const latest = useRef({ path, code });
  useEffect(() => {
    latest.current = { path, code };
  });
  useEffect(
    () => () => {
      void save(latest.current.path, latest.current.code);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    if (path) prefs.set(LAST, path);
  }, [path]);

  useEffect(() => {
    if (status.kind !== "running") return;
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [status.kind]);

  useEffect(() => {
    const c = consoleRef.current;
    if (c) c.scrollTop = c.scrollHeight;
  }, [lines]);

  const pick = (p: string) => {
    void save();
    dirty.current = false;
    setPath(p);
    setCode(ws.read(p) ?? "");
    setLines([]);
    setResult(null);
    setFatal(null);
    setNeeds(null);
    setNotes([]);
    setSaved({});
    setReplace("");
    replaceHash(`#/python?script=${encodeURIComponent(p)}`);
  };

  const busy = useRef(false);
  const run = async () => {
    if (!path || busy.current || python.running) return;
    busy.current = true;
    try {
      await runOnce();
    } finally {
      busy.current = false;
    }
  };
  const runOnce = async () => {
    setSide("sortie");
    setStatus({ kind: "running", since: Date.now() });
    setResult(null);
    await save();
    if (ws.read(path) !== code) await ws.write(path, code);
    setLines([]);
    setResult(null);
    setFatal(null);
    setNeeds(null);
    setNotes([]);
    setSaved({});
    setProgress(null);
    setStatus({ kind: "running", since: Date.now() });
    setNow(Date.now());
    const buffer: Line[] = [];
    let flush = 0;
    python.listen({
      output: (stream, text) => {
        buffer.push({ stream, text });
        if (!flush)
          flush = window.setTimeout(() => {
            flush = 0;
            const add = buffer.splice(0);
            setLines((l) => [...l, ...add].slice(-MAX_LINES));
          }, 60);
      },
      progress: setProgress,
    });
    const repoFiles = ws
      .list("")
      .filter((r) => r.path.endsWith(".py") && !inTrash(r.path) && r.path !== "carnet.py" && !r.lazy)
      .map((r) => ({ path: r.path, content: r.path === path ? code : r.content }));
    const out = await python.run({ script: path, code, device: settings.device || "Carnet", repoFiles, repoRead: (p) => ws.read(p) });
    window.setTimeout(() => {
      const add = buffer.splice(0);
      if (add.length) setLines((l) => [...l, ...add].slice(-MAX_LINES));
    }, 80);
    setProgress(null);
    setNotes(out.notes);
    setNeeds(out.needs);
    void pythonCached().then(setCached);
    if (out.fatal) {
      setStatus({ kind: "stopped", message: out.fatal });
      return;
    }
    setStatus({ kind: "idle" });
    if (!window.matchMedia("(min-width: 900px)").matches) sortieRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    const r = out.result;
    setResult(r);
    if (!r) return;
    if (r.error?.line && r.error.frames.some((f) => f.file === path)) setGoto({ line: r.error.line, n: Date.now() });
    // What carnet.figure / note / essai wrote goes into the repository, as `carnet.envoyer()` would.
    const kept = r.products.filter(keptProduct);
    if (kept.length) await ws.writeMany(kept.map((p) => ({ path: p.path, content: p.text ?? "" })));
    const extra: string[] = kept.map((p) => `Enregistré dans le Carnet : ${p.path}`);
    // « Relancer » from a figure saved with « Enregistrer la figure »: its new version replaces it.
    if (replace && !r.error) {
      const json = replace.replace(/\.svg$/, ".json");
      const rec = ws.read(json);
      const rank = captureOf(rec);
      if (!kept.some((p) => p.path === replace) && rank) {
        const f = r.figures.find((x) => x.rang === rank);
        if (f) {
          const titre = (JSON.parse(rec!) as { titre?: string }).titre || f.titre;
          const svg = await python.figureSvg(rank, titre);
          await ws.writeMany([
            { path: replace, content: svg },
            {
              path: json,
              content: figureRecord({ titre, script: path, ligne: f.ligne, date: localIso(new Date()), poste: settings.device, python: r.python, donnees: r.donnees, empreinteScript: r.empreinte, capture: rank }),
            },
          ]);
          setSaved({ [rank]: replace });
          extra.push(`Figure remplacée : ${replace} (l'ancienne reste dans ses versions).`);
        } else extra.push(`La figure n° ${rank} n'a pas été produite cette fois : ${replace} est gardée telle quelle.`);
      } else if (kept.some((p) => p.path === replace)) extra.push(`Figure remplacée : ${replace} (l'ancienne reste dans ses versions).`);
      setReplace("");
      replaceHash(`#/python?script=${encodeURIComponent(path)}`);
    }
    setNotes([...out.notes, ...extra]);
  };

  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  });
  // « Relancer » from a figure: run at once (once).
  const autoRun = useRef(Boolean(relancer) || Boolean(executer && script && script === path));
  useEffect(() => {
    if (!autoRun.current || !path) return;
    autoRun.current = false;
    if (executer && !relancer) replaceHash(`#/python?script=${encodeURIComponent(path)}`);
    void runRef.current();
  }, [path, executer, relancer]);

  const stop = () => {
    python.stop();
  };

  const rename = async () => {
    const s = scriptOf(path);
    if (!s) return;
    const name = window.prompt("Nouveau nom du script :", s.name.replace(/_/g, " "));
    if (!name) return;
    const to = renamedScriptPath(path, name);
    if (!to || to === path) return;
    if (ws.exists(to)) return window.alert(`${to} existe déjà.`);
    await save();
    await ws.move(path, to);
    // Its figures keep pointing to it.
    const records = figuresOfScript(ws, path).flatMap((f) => {
      const json = f.path.replace(/\.svg$/, ".json");
      const text = withScript(ws.read(json) ?? "", to);
      return text ? [{ path: json, content: text }] : [];
    });
    if (records.length) await ws.writeMany(records);
    pick(to);
  };

  const remove = async () => {
    const figs = figuresOfScript(ws, path).length;
    const ok = await ask({
      title: `Supprimer ${path.slice(path.lastIndexOf("/") + 1)} ?`,
      text: `Il est rangé dans .supprimes, à côté : tu pourras le remettre depuis À régler → Supprimés récemment.${figs ? ` ${figs > 1 ? `Ses ${figs} figures restent` : "Sa figure reste"}, mais ne pourront plus être relancées.` : ""}`,
      confirm: "Supprimer le script",
    });
    if (!ok) return;
    await save();
    const to = trashPath(path, (p) => ws.exists(p));
    const from = path;
    await ws.move(from, to);
    const next = pythonScripts(ws).find((s) => s.path !== from)?.path ?? "";
    pick(next);
    notify({
      text: `Script ${from.slice(from.lastIndexOf("/") + 1)} supprimé.`,
      undo: async () => {
        await ws.move(to, from);
        pick(from);
      },
    });
  };

  const s = scriptOf(path);
  const link = path ? vscodeLink(settings.repoFolder, path) : null;
  const running = status.kind === "running";
  const elapsed = running ? Math.round((now - status.since) / 1000) : 0;
  const loading = running && progress && progress.total > 0 && progress.loaded < progress.total;
  const figures = result?.figures ?? [];
  const others: PyProduct[] = (result?.products ?? []).filter((p) => !keptProduct(p));
  const kept: CampaignFigure[] = path ? figuresOfScript(ws, path) : [];
  const firstSize = manifest ? downloadSize(manifest, neededPackages(code, manifest)) : 0;

  const intro = (
    <section className="carte encart python-intro">
      <p className="petit">
        Le même script marche ici et dans VS Code (<code>import carnet</code>, <code>carnet.figure</code>, <code>carnet.donnees</code>). Python {manifest?.python ?? "3"} dans le navigateur, avec{" "}
        {manifest ? Object.keys(manifest.packages).filter((p) => ["numpy", "pandas", "matplotlib", "scipy"].includes(p)).join(", ") || "la bibliothèque standard seulement" : "numpy, pandas, matplotlib, scipy"} :
        plus lent que sur le PC, bien pour les figures.{" "}
        {manifest === null ? (
          <strong>Python n'est pas dans cette version du site.</strong>
        ) : cached ? (
          "Python est sur cet appareil : il marche hors connexion."
        ) : (
          `Au premier « Exécuter », ≈ ${mo(firstSize)} à télécharger (une fois par appareil, puis hors connexion).`
        )}{" "}
        « Arrêter » redémarre Python (le navigateur ne sait pas l'interrompre autrement).
      </p>
    </section>
  );

  if (!path)
    return (
      <div className="page">
        <header className="page-tete">
          <div className="page-titre">
            <h1>Python</h1>
          </div>
        </header>
        {intro}
        <section className="carte">
          <h2>Premier script</h2>
          <NewScript onCreated={pick} campaign={null} />
        </section>
      </div>
    );

  return (
    <div className={`page python-page${wide ? " avec-liste" : ""}`}>
      <header className="page-tete">
        <div className="page-titre">
          <h1>Python</h1>
          <p className="discret petit">
            <code>{path}</code>
            {s?.campaign ? (
              <>
                {" "}
                · <a href={`#/campagnes/${s.campaign}`}>la campagne</a>
              </>
            ) : null}
          </p>
        </div>
        <span className="espace" />
        {!wide ? <ScriptPicker current={path} onPick={pick} wide={false} /> : null}
      </header>

      <div className="python-grille">
        {wide ? (
          <aside className="python-cote">
            <ScriptPicker current={path} onPick={pick} wide />
            <NewScript onCreated={pick} campaign={s?.campaign ?? null} />
          </aside>
        ) : null}

        <section className="carte python-code">
          <div className="python-barre">
            {running ? (
              <button className="bouton principal" onClick={stop} title="Python redémarre : quelques secondes au prochain lancement">
                Arrêter
              </button>
            ) : (
              <button className="bouton principal" onClick={() => void run()} disabled={manifest === null} title="Ctrl+Entrée">
                <Icon name="droite" size={16} /> Exécuter
              </button>
            )}
            <span className="espace" />
            <button className="icone" onClick={() => void rename()} aria-label="Renommer le script" title="Renommer le script">
              <Icon name="crayon" size={18} />
            </button>
            <button className="icone" onClick={() => void remove()} aria-label="Supprimer le script" title="Supprimer le script…">
              <Icon name="poubelle" size={18} />
            </button>
            <button className={`bouton petit${side === "aide" ? " actif" : ""}`} onClick={() => (side === "aide" ? setSide("sortie") : openHelp())} aria-pressed={side === "aide"}>
              Aide
            </button>
            {link ? (
              <a className="bouton petit" href={link}>
                VS Code
              </a>
            ) : null}
          </div>
          <span className="discret petit python-etat" aria-live="polite">
            {loading
              ? progress!.cached
                ? `Démarrage de ${progress!.what}…`
                : `Téléchargement de ${progress!.what}… ${progressText(progress!.loaded, progress!.total)} (une seule fois)`
              : running
                ? `${python.ready ? "Exécution" : "Démarrage de Python"}… ${elapsed} s${elapsed >= 60 ? " — long : « Arrêter » si ça ne bouge plus" : ""}`
                : status.kind === "stopped"
                  ? "Arrêté"
                  : stored !== code
                    ? "modifié…"
                    : result
                      ? `${result.error ? "Erreur" : "Terminé"} en ${result.seconds.toLocaleString("fr-FR")} s`
                      : "enregistré"}
          </span>
          {loading && !progress!.cached ? <progress className="python-progression" value={progress!.loaded} max={progress!.total} aria-label="Téléchargement de Python" /> : null}
          <CodeEditor
            value={code}
            onChange={(v) => {
              dirty.current = true;
              setCode(v);
            }}
            onRun={() => void run()}
            onSave={() => void save()}
            errorLine={result?.error?.line ?? null}
            goto={goto}
            label={`Code de ${path}`}
            script={path}
            canStartPython={cached}
            insertion={insertion}
            onOpenHelp={openHelp}
          />
          <DataPanel code={code} />
        </section>

        <div className="python-sortie" ref={sideRef}>
          <div className="segments python-onglets" role="tablist" aria-label="À droite du code">
            {(
              [
                ["sortie", "Sortie"],
                ["aide", "Aide"],
              ] as const
            ).map(([t, label]) => (
              <button key={t} type="button" role="tab" id={`python-onglet-${t}`} aria-controls={`python-panneau-${t}`} aria-selected={side === t} className={side === t ? "actif" : ""} onClick={() => setSide(t)}>
                {label}
              </button>
            ))}
          </div>
          {side === "aide" ? (
            <section className="carte python-aide" role="tabpanel" id="python-panneau-aide" aria-labelledby="python-onglet-aide">
              <div className="python-aide-tete">
                <h2>Aide</h2>
                <a className="petit" href="#/python/aide">
                  Ouvrir à part
                </a>
              </div>
              <PythonHelp key={helpFocus?.n ?? 0} headingLevel={3} focus={helpFocus} onInsert={(text) => setInsertion({ text, n: Date.now() })} />
            </section>
          ) : null}
          <div role="tabpanel" id="python-panneau-sortie" aria-labelledby="python-onglet-sortie" hidden={side !== "sortie"} className="python-sortie-panneau">
          {intro}
          {needs ? <NeedsBox needs={needs} onRetry={() => void run()} /> : null}
          {status.kind === "stopped" ? <p className="python-arret" role="status">{status.message}</p> : null}
          {fatal ? <p className="python-arret">{fatal}</p> : null}
          <section className="carte python-console-carte" ref={sortieRef}>
            <h2>Sortie</h2>
            {lines.length || result ? (
              <pre className="python-console" ref={consoleRef} tabIndex={0} role="region" aria-label="Sortie du script">
                {lines.map((l, i) => (
                  <span key={i} className={l.stream === "err" ? "err" : undefined}>
                    {l.text}
                    {"\n"}
                  </span>
                ))}
              </pre>
            ) : (
              <p className="discret petit">Ce que le script affiche (print) apparaît ici. Ctrl+Entrée dans le code pour l'exécuter.</p>
            )}
            {result?.error ? <ErrorBox e={result.error} script={path} onLine={(n) => setGoto({ line: n, n: Date.now() })} /> : null}
            {notes.length ? (
              <ul className="python-notes petit">
                {notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            ) : null}
            {others.length ? (
              <div className="python-fichiers petit">
                <span className="discret">Fichiers écrits par le script (pas envoyés dans le dépôt) :</span>
                {others.map((p) => (
                  <button key={p.path} className="lien-texte" onClick={() => p.text !== null && downloadText(p.path.split("/").pop()!, "text/plain", p.text)} disabled={p.text === null}>
                    {p.path}
                  </button>
                ))}
              </div>
            ) : null}
          </section>

          {figures.length ? (
            <section className="carte">
              <h2>Figures ({figures.length})</h2>
              <div className="python-figures">
                {figures.map((f) => (
                  <FigureCard key={f.rang} f={f} script={path} result={result!} saved={saved[f.rang] ?? ""} onSaved={(p) => setSaved((x) => ({ ...x, [f.rang]: p }))} />
                ))}
              </div>
            </section>
          ) : null}

          {kept.length ? (
            <section className="carte">
              <h2>Figures enregistrées de ce script</h2>
              <div className="figures">
                {kept.map((f, i) => (
                  <button key={f.path} className="figure" onClick={() => setShown(i)}>
                    <img src={svgSrc(ws.read(f.path) ?? "")} alt="" />
                    <span className="figure-titre">{f.info?.titre || f.name}</span>
                    <span className="discret petit">{f.info?.date.replace("T", " à ").slice(0, 18)}</span>
                  </button>
                ))}
              </div>
            </section>
          ) : null}
          </div>
        </div>
      </div>
      {!wide ? (
        <section className="carte">
          <h2>Nouveau script</h2>
          <NewScript onCreated={pick} campaign={s?.campaign ?? null} />
        </section>
      ) : null}
      {shown !== null && kept.length ? <FigureView figures={kept} start={shown} onClose={() => setShown(null)} fromScript={path} /> : null}
      <p className="discret petit python-version">Pyodide {PYODIDE_VERSION}</p>
      {confirming}
    </div>
  );
}
