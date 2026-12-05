/**
 * TSRST dans une campagne : formulations, éprouvettes (date, masses, tableau de la machine
 * collé ou lu dans un fichier), résultats calculés, courbes comparées et résultats selon les
 * masses.
 */
import { useMemo, useRef, useState } from "react";
import { readXlsx } from "../../core/biblio/ancien/xlsx";
import { VALIDITIES, nextTrialName, trialName } from "../../core/campaigns";
import { dayOf, mediumDay } from "../../core/dates";
import {
  COULEURS_FORMULATIONS,
  GRANDEURS,
  champsMasse,
  essaiTsrstContent,
  essaiTsrstPath,
  essaisTsrst,
  formulationContent,
  formulationId,
  formulationPath,
  formulations,
  lireMesures,
  reduire,
  reglagesContent,
  reglagesPath,
  resultats,
  synthese,
  type EssaiTsrst,
  type Formulation,
  type Grandeur,
  type Mesures,
} from "../../core/tsrst";
import { downloadText } from "../../platform/download";
import { useWs } from "../context";
import { Dialog } from "./Dialog";
import { Graphe, type Serie } from "./Graphe";

const f1 = (x: number | null | undefined, d = 1) => (x === null || x === undefined ? "—" : x.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }));
const lireNombre = (s: string) => {
  const x = Number(s.trim().replace(/\s/g, "").replace(",", "."));
  return s.trim() === "" || !Number.isFinite(x) ? null : x;
};

// ---- Une éprouvette ------------------------------------------------------------------------

function EssaiDialog({ slug, fs, masses, essai, formulation, noms, onClose }: { slug: string; fs: Formulation[]; masses: string[]; essai?: EssaiTsrst; formulation: string; noms: (f: string) => string[]; onClose(): void }) {
  const ws = useWs();
  const [f, setF] = useState(essai?.formulation ?? formulation);
  const [nom, setNom] = useState(essai?.nom ?? nextTrialName(noms(formulation)));
  const [date, setDate] = useState(essai?.date ?? dayOf(new Date()));
  const [m, setM] = useState<Record<string, string>>(() => Object.fromEntries(masses.map((k) => [k, essai?.masses[k] === null || essai?.masses[k] === undefined ? "" : String(essai.masses[k]).replace(".", ",")])));
  const [validite, setValidite] = useState(essai?.validite ?? "");
  const [notes, setNotes] = useState(essai?.notes ?? "");
  const [colle, setColle] = useState("");
  const [lu, setLu] = useState<{ mesures: Mesures; fichier: string } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const id = essai ? essai.nom : trialName(nom);
  const pris = !essai && noms(f).includes(id);
  const apercu = useMemo(() => (lu ? resultats(lu.mesures) : null), [lu]);

  const lire = (source: Parameters<typeof lireMesures>[0], fichier: string) => {
    try {
      setLu({ mesures: lireMesures(source), fichier });
      setErreur(null);
    } catch (e) {
      setLu(null);
      setErreur(e instanceof Error ? e.message : String(e));
    }
  };

  const fichier = async (file: File) => {
    if (/\.xlsx$/i.test(file.name)) {
      try {
        const feuilles = readXlsx(new Uint8Array(await file.arrayBuffer()));
        const feuille = feuilles.find((s) => s.rows.some((r) => r.some((c) => typeof c === "string" && /contrainte/i.test(c)))) ?? feuilles[0];
        if (!feuille) throw new Error("Classeur vide.");
        lire(feuille.rows, file.name);
      } catch (e) {
        setErreur(e instanceof Error ? e.message : String(e));
      }
    } else lire(await file.text(), file.name);
  };

  const enregistrer = async () => {
    if (!id || pris) return;
    const r = apercu ?? essai?.resultats ?? null;
    const courbe = lu && apercu ? reduire(lu.mesures, apercu) : (essai?.courbe ?? { t: [], T: [], s: [] });
    const contenu = essaiTsrstContent({
      date,
      masses: Object.fromEntries(masses.map((k) => [k, lireNombre(m[k] ?? "")])),
      validite,
      notes,
      fichier: lu?.fichier ?? essai?.fichier ?? "",
      lignes: lu?.mesures.t.length ?? essai?.lignes ?? 0,
      resultats: r,
      courbe,
    });
    if (essai && essai.formulation !== f) {
      await ws.writeMany([{ path: essaiTsrstPath(slug, f, id), content: contenu }]);
      await ws.remove(essaiTsrstPath(slug, essai.formulation, essai.nom));
    } else await ws.write(essaiTsrstPath(slug, f, id), contenu);
    onClose();
  };

  const supprimer = async () => {
    if (!essai || !window.confirm(`Supprimer l'éprouvette ${essai.nom} et ses résultats ?`)) return;
    await ws.remove(essaiTsrstPath(slug, essai.formulation, essai.nom));
    onClose();
  };

  return (
    <Dialog
      title={essai ? `Éprouvette ${essai.nom}` : "Nouvelle éprouvette TSRST"}
      onClose={onClose}
      footer={
        <>
          {essai ? (
            <button className="bouton discret" onClick={() => void supprimer()}>
              Supprimer
            </button>
          ) : null}
          <button className="bouton principal" onClick={() => void enregistrer()} disabled={!id || pris || (!essai && !lu)}>
            Enregistrer
          </button>
        </>
      }
    >
      <div className="formulaire">
        <div className="ligne">
          <label>
            Formulation
            <select value={f} onChange={(e) => setF(e.target.value)}>
              {fs.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nom}
                </option>
              ))}
            </select>
          </label>
          {essai ? null : (
            <label>
              Éprouvette
              <input value={nom} onChange={(e) => setNom(e.target.value)} />
              {pris ? <span className="erreur petit">Elle existe déjà dans cette formulation.</span> : null}
            </label>
          )}
          <label>
            Date d'essai
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        <div className="ligne">
          {masses.map((k) => (
            <label key={k}>
              {k}
              <input inputMode="decimal" value={m[k] ?? ""} onChange={(e) => setM({ ...m, [k]: e.target.value })} />
            </label>
          ))}
        </div>
        <label>
          Mesures de la machine {essai ? "(pour les remplacer)" : ""}
          {/* Le tableau collé est lu tout de suite, sans être affiché : des dizaines de milliers de
              lignes dans un champ de texte figeraient la page. */}
          <textarea
            rows={3}
            value={colle}
            onPaste={(e) => {
              const texte = e.clipboardData.getData("text/plain");
              if (!texte.includes("\n")) return;
              e.preventDefault();
              setColle(`Tableau collé : ${texte.split("\n").filter((l) => l.trim()).length.toLocaleString("fr-FR")} lignes.`);
              lire(texte, "collé depuis Excel");
            }}
            onChange={(e) => setColle(e.target.value)}
            placeholder="Dans Excel : sélectionne le tableau avec sa ligne d'en-tête (Temps (h) … Contrainte (MPa)), Ctrl+C, puis clique ici et Ctrl+V."
          />
        </label>
        <label>
          …ou un fichier (.txt, .csv, .xlsx)
          <input type="file" accept=".txt,.csv,.tsv,.xlsx" onChange={(e) => e.target.files?.[0] && void fichier(e.target.files[0])} />
        </label>
        {erreur ? <p className="erreur petit">{erreur}</p> : null}
        {lu && apercu ? (
          <p className="tsrst-apercu petit">
            {lu.mesures.t.length.toLocaleString("fr-FR")} lignes lues ({lu.mesures.colonnes.temperature} ; {lu.mesures.colonnes.contrainte}
            {lu.mesures.signe < 0 ? ", traction retournée en positif" : ""}) → rupture <strong>{f1(apercu.tempRupture)} °C</strong> sous <strong>{f1(apercu.sigmaRupture, 2)} MPa</strong>
            {apercu.rompu ? "" : " (pas de chute de contrainte : essai arrêté avant la rupture ?)"}, transition {f1(apercu.tempTransition)} °C, refroidissement {f1(apercu.vitesse)} °C/h.
          </p>
        ) : null}
        <div className="champ">
          Validité
          <div className="segments" role="radiogroup" aria-label="Validité">
            {VALIDITIES.map(([v, label]) => (
              <button key={v} type="button" role="radio" aria-checked={validite === v} className={validite === v ? "actif" : ""} onClick={() => setValidite(v)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <label>
          Notes
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Collage, incident, enceinte…" />
        </label>
      </div>
    </Dialog>
  );
}

// ---- La section de la campagne -----------------------------------------------------------

type Vue = "sigmaT" | "sigmat" | "Tt" | "masses";
const VUES: [Vue, string][] = [
  ["sigmaT", "σ(T)"],
  ["sigmat", "σ(t)"],
  ["Tt", "T(t)"],
  ["masses", "Selon les masses"],
];

export function TsrstSection({ slug, titre }: { slug: string; titre: string }) {
  const ws = useWs();
  const fs = formulations(ws, slug);
  const es = essaisTsrst(ws, slug);
  const masses = champsMasse(ws, slug);
  const [cachees, setCachees] = useState<Set<string>>(new Set());
  const [vue, setVue] = useState<Vue>("sigmaT");
  const [grandeur, setGrandeur] = useState<Grandeur>("tempRupture");
  const [masse, setMasse] = useState(masses[0]!);
  const [nomF, setNomF] = useState("");
  const [nouveauChamp, setNouveauChamp] = useState("");
  const [dialogue, setDialogue] = useState<{ essai?: EssaiTsrst; formulation: string } | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  const parId = new Map(fs.map((f) => [f.id, f]));
  const visibles = es.filter((e) => parId.has(e.formulation) && !cachees.has(e.formulation));
  const masseChoisie = masses.includes(masse) ? masse : masses[0]!;
  const [g, gLabel, gUnite] = GRANDEURS.find(([x]) => x === grandeur)!;

  const ajouterFormulation = async () => {
    const nom = nomF.trim();
    if (!nom) return;
    const id = formulationId(nom, fs.map((f) => f.id));
    await ws.write(formulationPath(slug, id), formulationContent({ nom, couleur: COULEURS_FORMULATIONS[fs.length % COULEURS_FORMULATIONS.length]!, notes: "" }));
    setNomF("");
  };

  const series: Serie[] =
    vue === "masses"
      ? visibles.flatMap((e) => {
          const x = e.masses[masseChoisie];
          const y = e.resultats?.[g];
          const f = parId.get(e.formulation)!;
          return x === null || x === undefined || y === null || y === undefined ? [] : [{ id: `${e.formulation}/${e.nom}`, legende: f.nom, couleur: f.couleur, points: [[x, y]], nuage: true, attenue: e.validite === "ecarte", etiquette: e.nom }];
        })
      : visibles.map((e) => {
          const f = parId.get(e.formulation)!;
          const c = e.courbe;
          const pts: [number, number][] = c.t.map((t, i) => (vue === "sigmaT" ? [c.T[i]!, c.s[i]!] : vue === "sigmat" ? [t, c.s[i]!] : [t, c.T[i]!]));
          return { id: `${e.formulation}/${e.nom}`, legende: f.nom, couleur: f.couleur, points: pts, attenue: e.validite === "ecarte", etiquette: `${f.nom} — ${e.nom}` };
        });
  const axes: Record<Vue, [string, string]> = {
    sigmaT: ["Température (°C)", "Contrainte (MPa)"],
    sigmat: ["Temps (h)", "Contrainte (MPa)"],
    Tt: ["Temps (h)", "Température (°C)"],
    masses: [masseChoisie, `${gLabel} (${gUnite})`],
  };
  const titreGraphe = `${titre} — ${vue === "masses" ? `${gLabel} selon ${masseChoisie}` : VUES.find(([v]) => v === vue)![1]}`;

  const telecharger = () => {
    if (!svg.current) return;
    const xml = new XMLSerializer().serializeToString(svg.current).replace("<svg ", '<svg color="#222" ');
    downloadText(`${titreGraphe.replace(/[\\/:*?"<>|]/g, "-")}.svg`, "image/svg+xml", xml);
  };

  return (
    <section className="carte tsrst">
      <div className="carte-tete">
        <h2>Résultats TSRST</h2>
        {fs.length ? (
          <button className="bouton petit" onClick={() => setDialogue({ formulation: fs[0]!.id })}>
            + Éprouvette
          </button>
        ) : null}
      </div>

      <div className="tsrst-formulations">
        {fs.map((f) => {
          const n = es.filter((e) => e.formulation === f.id).length;
          return (
            <span key={f.id} className={`tsrst-formulation${cachees.has(f.id) ? " cachee" : ""}`} style={{ ["--c" as string]: f.couleur }}>
              <input
                type="color"
                value={f.couleur}
                aria-label={`Couleur de ${f.nom}`}
                onChange={(e) => void ws.write(formulationPath(slug, f.id), formulationContent({ ...f, couleur: e.target.value }))}
              />
              <button
                className="lien-texte"
                title={cachees.has(f.id) ? "Afficher sur les graphes" : "Masquer des graphes"}
                onClick={() => {
                  const s = new Set(cachees);
                  if (s.has(f.id)) s.delete(f.id);
                  else s.add(f.id);
                  setCachees(s);
                }}
              >
                {f.nom}
              </button>
              <span className="discret petit">{n}</span>
              <button className="bouton petit" onClick={() => setDialogue({ formulation: f.id })} aria-label={`Ajouter une éprouvette à ${f.nom}`} title="Ajouter une éprouvette">
                +
              </button>
            </span>
          );
        })}
        <form
          className="ajout"
          onSubmit={(e) => {
            e.preventDefault();
            void ajouterFormulation();
          }}
        >
          <input value={nomF} onChange={(e) => setNomF(e.target.value)} placeholder="Nouvelle formulation (BBSG 0/10 + 20 % AE…)" aria-label="Nom de la formulation" />
          <button className="bouton" type="submit" disabled={!nomF.trim()}>
            Ajouter
          </button>
        </form>
      </div>

      {fs.length === 0 ? (
        <p className="discret petit">Crée une formulation par mélange testé, puis ajoute ses éprouvettes : date, masses et le tableau de la machine (collé depuis Excel). Les résultats et les courbes se calculent tout seuls.</p>
      ) : null}

      {es.length ? (
        <>
          <div className="segments tsrst-vues" role="tablist" aria-label="Graphe">
            {VUES.map(([v, l]) => (
              <button key={v} type="button" role="tab" aria-selected={vue === v} className={vue === v ? "actif" : ""} onClick={() => setVue(v)}>
                {l}
              </button>
            ))}
          </div>
          {vue === "masses" ? (
            <div className="ligne tsrst-choix">
              <label className="champ">
                Résultat
                <select value={grandeur} onChange={(e) => setGrandeur(e.target.value as Grandeur)}>
                  {GRANDEURS.map(([id, l]) => (
                    <option key={id} value={id}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label className="champ">
                En fonction de
                <select value={masseChoisie} onChange={(e) => setMasse(e.target.value)}>
                  {masses.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
          <Graphe ref={svg} series={series} x={axes[vue][0]} y={axes[vue][1]} titre={titreGraphe} vide={vue === "masses" ? `Renseigne « ${masseChoisie} » sur les éprouvettes pour tracer ce graphe.` : undefined} />
          <div className="actions">
            <button className="bouton petit" onClick={telecharger} disabled={!series.length}>
              Télécharger le graphe (SVG)
            </button>
          </div>

          <h3>Synthèse par formulation</h3>
          <div className="defile-x" tabIndex={0} role="region" aria-label="Synthèse par formulation">
            <table className="tableau">
              <thead>
                <tr>
                  <th>Formulation</th>
                  {GRANDEURS.map(([id, l, u]) => (
                    <th key={id}>
                      {l} ({u})
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {fs.map((f) => {
                  const s = synthese(es, f.id);
                  return (
                    <tr key={f.id}>
                      <td>
                        <span className="graphe-pastille" style={{ background: f.couleur }} aria-hidden /> {f.nom}
                      </td>
                      {GRANDEURS.map(([id]) => (
                        <td key={id} className="nombre">
                          {s[id].moyenne === null ? "—" : `${f1(s[id].moyenne, id === "sigmaRupture" || id === "pente" ? 2 : 1)}${s[id].ecartType === null ? "" : ` ± ${f1(s[id].ecartType, id === "sigmaRupture" || id === "pente" ? 2 : 1)}`}`}
                          <span className="discret petit"> ({s[id].n})</span>
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="discret petit">Moyenne ± écart-type (nombre d'éprouvettes), sans les éprouvettes écartées.</p>

          <h3>Éprouvettes</h3>
          <div className="defile-x" tabIndex={0} role="region" aria-label="Éprouvettes">
            <table className="tableau">
              <thead>
                <tr>
                  <th>Éprouvette</th>
                  <th>Date</th>
                  {masses.map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                  <th>T rupture (°C)</th>
                  <th>σ rupture (MPa)</th>
                  <th>T transition (°C)</th>
                  <th>dσ/dT (MPa/°C)</th>
                  <th>Refroid. (°C/h)</th>
                </tr>
              </thead>
              <tbody>
                {es.map((e) => {
                  const f = parId.get(e.formulation);
                  const r = e.resultats;
                  return (
                    <tr key={`${e.formulation}/${e.nom}`} className={e.validite === "ecarte" ? "attenue" : undefined}>
                      <td>
                        <span className="graphe-pastille" style={{ background: f?.couleur ?? "#777" }} aria-hidden />{" "}
                        <button className="lien-texte" onClick={() => setDialogue({ essai: e, formulation: e.formulation })}>
                          {f?.nom ?? e.formulation} — {e.nom}
                        </button>
                        {e.validite === "ecarte" ? <span className="discret petit"> écartée</span> : null}
                        {r && !r.rompu ? <span className="discret petit"> pas de rupture</span> : null}
                      </td>
                      <td>{e.date ? mediumDay(e.date) : "—"}</td>
                      {masses.map((k) => (
                        <td key={k} className="nombre">
                          {f1(e.masses[k], 1)}
                        </td>
                      ))}
                      <td className="nombre">{f1(r?.tempRupture)}</td>
                      <td className="nombre">{f1(r?.sigmaRupture, 2)}</td>
                      <td className="nombre">{f1(r?.tempTransition)}</td>
                      <td className="nombre">{f1(r?.pente, 3)}</td>
                      <td className="nombre">{f1(r?.vitesse)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : null}

      <details className="guide">
        <summary>Masses relevées sur chaque éprouvette ({masses.join(", ")})</summary>
        <ul className="liste">
          {masses.map((k) => (
            <li key={k} className="liste-ligne horizontale">
              <span className="espace">{k}</span>
              {masses.length > 1 ? (
                <button className="bouton petit discret" onClick={() => void ws.write(reglagesPath(slug), reglagesContent(masses.filter((x) => x !== k)))}>
                  Retirer
                </button>
              ) : null}
            </li>
          ))}
        </ul>
        <form
          className="ajout"
          onSubmit={(e) => {
            e.preventDefault();
            const n = nouveauChamp.trim();
            if (n && !masses.includes(n)) void ws.write(reglagesPath(slug), reglagesContent([...masses, n]));
            setNouveauChamp("");
          }}
        >
          <input value={nouveauChamp} onChange={(e) => setNouveauChamp(e.target.value)} placeholder="Masse sèche (g), masse immergée (g)…" aria-label="Nouveau champ de masse" />
          <button className="bouton" type="submit" disabled={!nouveauChamp.trim()}>
            Ajouter
          </button>
        </form>
      </details>

      {dialogue ? (
        <EssaiDialog
          slug={slug}
          fs={fs}
          masses={masses}
          essai={dialogue.essai}
          formulation={dialogue.formulation}
          noms={(f) => es.filter((e) => e.formulation === f).map((e) => e.nom)}
          onClose={() => setDialogue(null)}
        />
      ) : null}
    </section>
  );
}
