import { useEffect, useEffectEvent, useRef, useState } from "react";
import { notReadable, pdfOlderThanDocx } from "../../core/manuscriptFigures";
import { fileName, parseSource, parseState, statePath } from "../../core/manuscripts";
import type { Manuscrit } from "../../core/word/plan";
import { folderAccess, folderSupported, readFile } from "../../platform/folder";
import { demoCopy, fileCopy, folderPdf, forgetCopy, keepCopy, keptCopy, type CopyKind, type ManuscriptCopy } from "../../platform/manuscriptCopies";
import { prefs } from "../../platform/prefs";
import { useApp, useWs } from "../context";
import { ManuscriptFigures } from "./ManuscriptFigures";
import { ManuscriptPdf } from "./ManuscriptPdf";

type Origin = "dossier" | "appareil" | "demo";
type Got =
  | { s: "loading" }
  | { s: "ready"; copy: ManuscriptCopy; origin: Origin; keptAt?: number }
  /** prompt: the browser asks again for the folder; absent: no such file in the folder; choose: no folder here. */
  | { s: "missing"; why: "prompt" | "absent" | "choose" }
  | { s: "error"; message: string };

const frDay = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()} à ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const same = (a: ManuscriptCopy, b: File) => a.name === b.name && a.lastModified === b.lastModified && a.size === b.size;

/** What a chosen file must look like before it is kept. */
function checkChosen(kind: CopyKind, c: ManuscriptCopy): string | null {
  if (kind === "pdf") return c.bytes.length > 4 && String.fromCharCode(...c.bytes.subarray(0, 5)) === "%PDF-" ? null : "Ce fichier n'est pas un PDF.";
  return notReadable(c.bytes);
}

/**
 * The PDF or the Word file of the manuscript: from its folder on this PC, else the copy kept on
 * this device (chosen once), or the demonstration's. Read again when the Carnet comes back to
 * the front (after exporting again from Word).
 */
function useCopy(kind: CopyKind, projet: string, m: Manuscrit, active: boolean) {
  const { demo } = useApp();
  const src = m.fichier ? parseSource(m.fichier) : null;
  const pc = folderSupported();
  const [got, setGot] = useState<Got>({ s: "loading" });
  const [docxDate, setDocxDate] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const current = useRef<ManuscriptCopy | null>(null);

  const ready = (copy: ManuscriptCopy, origin: Origin, keptAt?: number) => {
    current.current = copy;
    setGot({ s: "ready", copy, origin, keptAt });
  };

  const fromDevice = async (why: "absent" | "choose" = "choose") => {
    const k = await keptCopy(projet, kind);
    if (k) ready(k, "appareil", k.keptAt);
    else setGot({ s: "missing", why });
  };

  /** `ask`: after a click, the browser may ask again for the folder. */
  const load = async (ask: boolean) => {
    if (demo) {
      const d = await demoCopy(kind);
      if (d) return ready(d, "demo");
      return fromDevice();
    }
    if (!pc || !src) return fromDevice();
    const access = await folderAccess(src.root);
    if (access === "none") return fromDevice();
    if (access === "prompt" && !ask) {
      const k = await keptCopy(projet, kind);
      return k ? ready(k, "appareil", k.keptAt) : setGot({ s: "missing", why: "prompt" });
    }
    const word = await readFile(src.root, src.path);
    if (word === "refuse") return setGot({ s: "missing", why: "prompt" });
    if (word && typeof word !== "string") setDocxDate(word.lastModified);
    const f = kind === "pdf" ? await folderPdf(src.root, fileName(src.path)) : word;
    if (f === "refuse") return setGot({ s: "missing", why: "prompt" });
    if (f === "pas-de-dossier") return fromDevice();
    if (!f) return fromDevice("absent");
    if (current.current && same(current.current, f)) return; // unchanged: nothing to reload
    try {
      ready(await fileCopy(f), "dossier");
    } catch {
      setGot({ s: "error", message: `« ${f.name} » n'a pas pu être lu (encore en cours de synchronisation ?). Réessaie dans un instant.` });
    }
  };

  const check = useEffectEvent(() => {
    load(false).catch(() => setGot({ s: "error", message: "Le fichier n'a pas pu être lu." }));
  });
  useEffect(() => {
    if (!active) return;
    const first = setTimeout(check, 0);
    const again = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", again);
    window.addEventListener("focus", again);
    return () => {
      clearTimeout(first);
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener("focus", again);
    };
  }, [active, m.fichier]);

  const choose = async (file: File | undefined) => {
    setNote(null);
    if (!file) return;
    let c: ManuscriptCopy;
    try {
      c = await fileCopy(file);
    } catch {
      return setNote("Ce fichier n'a pas pu être lu.");
    }
    const why = checkChosen(kind, c);
    if (why) return setNote(why);
    const kept = await keepCopy(projet, kind, c);
    if (!kept) setNote("Affiché, mais pas gardé sur cet appareil (stockage plein ou refusé) : il faudra le choisir à nouveau.");
    ready(c, "appareil", kept ? Date.now() : undefined);
  };

  const forget = async () => {
    await forgetCopy(projet, kind);
    current.current = null;
    setNote(null);
    setGot({ s: "loading" });
    await load(false);
  };

  return { got, docxDate, note, retry: () => void load(true), choose, forget, pc: pc && !!src };
}

function ChooseButton({ kind, label, onFile }: { kind: CopyKind; label: string; onFile: (f: File | undefined) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button className="bouton petit" onClick={() => input.current?.click()}>
        {label}
      </button>
      <input
        ref={input}
        type="file"
        hidden
        accept={kind === "pdf" ? "application/pdf,.pdf" : ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"}
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </>
  );
}

/** Where the file shown comes from, and how to change it. */
function SourceLine({ kind, c, docxName }: { kind: CopyKind; c: ReturnType<typeof useCopy>; docxName: string }) {
  const g = c.got;
  if (g.s !== "ready") return null;
  const what = kind === "pdf" ? "le PDF" : "le Word";
  return (
    <p className="ms-media-source petit discret">
      <strong>{g.copy.name}</strong>
      {g.origin === "dossier"
        ? ` · dans le dossier du manuscrit${g.copy.lastModified ? `, du ${frDay(g.copy.lastModified)}` : ""}${kind === "pdf" && g.copy.name.replace(/\.pdf$/i, "") !== docxName.replace(/\.docx$/i, "") ? " (le PDF le plus récent du dossier)" : ""}`
        : g.origin === "demo"
          ? " · démonstration"
          : ` · gardé sur cet appareil${g.keptAt ? ` le ${frDay(g.keptAt)}` : ""}, jamais envoyé`}
      {g.origin === "appareil" ? (
        <>
          {" "}
          <ChooseButton kind={kind} label="Remplacer…" onFile={(f) => void c.choose(f)} />{" "}
          <button className="lien-texte petit discret" onClick={() => void c.forget()}>
            Oublier {what}
          </button>
        </>
      ) : null}
    </p>
  );
}

/** Nothing to show yet: why, and what to do. */
function Missing({ kind, c, docxName }: { kind: CopyKind; c: ReturnType<typeof useCopy>; docxName: string }) {
  const g = c.got;
  if (g.s === "loading") return <p className="discret petit">Recherche du fichier…</p>;
  if (g.s === "error")
    return (
      <div className="ms-media-vide">
        <p className="erreur petit">{g.message}</p>
        <button className="bouton petit" onClick={c.retry}>
          Réessayer
        </button>
      </div>
    );
  if (g.s !== "missing") return null;
  const base = docxName.replace(/\.docx$/i, "");
  return (
    <div className="ms-media-vide">
      {g.why === "prompt" ? (
        <>
          <p className="petit">Le navigateur redemande l'accès au dossier du manuscrit après une fermeture.</p>
          <div className="actions gauche">
            <button className="bouton principal petit" onClick={c.retry}>
              {kind === "pdf" ? "Afficher le PDF" : "Lire les figures"}
            </button>
          </div>
        </>
      ) : kind === "pdf" ? (
        <>
          <p className="petit">
            {g.why === "absent" ? (
              <>
                Aucun PDF dans le dossier du manuscrit. Dans Word : <strong>Fichier → Exporter → Créer un PDF</strong>, enregistré à côté du Word (<code>{base}.pdf</code>) ; il s'affiche ici dès ton
                retour sur le Carnet.
              </>
            ) : (
              <>Sur cet appareil, le Carnet n'a pas accès au dossier du manuscrit : choisis le PDF exporté de Word. Il reste sur cet appareil (jamais envoyé) et s'ouvre ensuite tout seul.</>
            )}
          </p>
          <div className="actions gauche">
            <ChooseButton kind="pdf" label="Choisir le PDF…" onFile={(f) => void c.choose(f)} />
          </div>
        </>
      ) : (
        <>
          <p className="petit">
            {g.why === "absent"
              ? `« ${docxName} » n'est plus dans le dossier choisi (renommé ou déplacé ?).`
              : "Sur cet appareil, le Carnet n'a pas accès au dossier du manuscrit : choisis le fichier Word pour en sortir les figures. Il reste sur cet appareil (jamais envoyé)."}
          </p>
          <div className="actions gauche">
            <ChooseButton kind="docx" label="Choisir le fichier Word…" onFile={(f) => void c.choose(f)} />
          </div>
        </>
      )}
      {c.note ? <p className="erreur petit">{c.note}</p> : null}
    </div>
  );
}

type Tab = "pdf" | "figures";
const tabKey = (projet: string) => `carnet.manuscrit.onglet.${projet}`;

/** The « PDF » and « Figures » tabs of a manuscript written in one Word file. */
export function ManuscriptMedia({ projet, m }: { projet: string; m: Manuscrit }) {
  const ws = useWs();
  const [tab, setTabState] = useState<Tab | null>(() => {
    const v = prefs.get(tabKey(projet));
    return v === "pdf" || v === "figures" ? v : null;
  });
  const setTab = (t: Tab | null) => {
    setTabState(t);
    prefs.set(tabKey(projet), t ?? "");
  };
  const pdf = useCopy("pdf", projet, m, tab === "pdf");
  const word = useCopy("docx", projet, m, tab === "figures");
  const src = m.fichier ? parseSource(m.fichier) : null;
  if (!src) return null;
  const docxName = fileName(src.path);
  const doc = parseState(ws.read(statePath(projet)))?.document;
  const docxDate = pdf.docxDate || doc?.dateFichier || (doc?.modifie ? Date.parse(doc.modifie) : 0) || 0;
  const g = pdf.got;
  const older = tab === "pdf" && g.s === "ready" && g.origin !== "demo" && pdfOlderThanDocx(g.copy.lastModified, docxDate);

  return (
    <section className="carte ms-media" aria-label="PDF et figures du manuscrit">
      <div className="ms-media-tete">
        <h2>Le document</h2>
        <div className="segments" role="tablist" aria-label="Afficher">
          {(
            [
              ["pdf", "PDF"],
              ["figures", "Figures"],
            ] as const
          ).map(([t, label]) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? "actif" : ""} onClick={() => setTab(tab === t ? null : t)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {!tab ? (
        <p className="discret petit">
          <strong>PDF</strong> : le manuscrit tel qu'il s'imprime (le PDF exporté de Word, à côté du fichier). <strong>Figures</strong> : chaque image du Word avec sa légende et sa résolution, à
          télécharger une à une ou toutes en .zip avec les légendes, comme le demandent les journaux, et le fichier d'où vient chacune (script Python, Excel, PowerPoint…).
        </p>
      ) : tab === "pdf" ? (
        <div role="tabpanel" aria-label="PDF">
          <SourceLine kind="pdf" c={pdf} docxName={docxName} />
          {older ? (
            <p className="attention petit ms-media-alerte" role="status">
              PDF plus ancien que le Word : réexporte-le (Fichier → Exporter → Créer un PDF).
            </p>
          ) : null}
          {g.s === "ready" ? <ManuscriptPdf key={`${g.copy.name}:${g.copy.lastModified}:${g.copy.size}`} copy={g.copy} /> : <Missing kind="pdf" c={pdf} docxName={docxName} />}
          {g.s === "ready" && pdf.note ? <p className="erreur petit">{pdf.note}</p> : null}
        </div>
      ) : (
        <div role="tabpanel" aria-label="Figures">
          <SourceLine kind="docx" c={word} docxName={docxName} />
          {word.got.s === "ready" ? (
            <ManuscriptFigures
              key={`${word.got.copy.name}:${word.got.copy.lastModified}:${word.got.copy.size}`}
              copy={word.got.copy}
              title={m.titre}
              projet={projet}
              wordDate={word.got.copy.lastModified || docxDate}
            />
          ) : (
            <Missing kind="docx" c={word} docxName={docxName} />
          )}
          {word.got.s === "ready" && word.note ? <p className="erreur petit">{word.note}</p> : null}
        </div>
      )}
    </section>
  );
}
