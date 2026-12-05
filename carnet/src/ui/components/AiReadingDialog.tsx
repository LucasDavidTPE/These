import { useRef, useState } from "react";
import { addAiPassages, aiBrief, anchorPassages, parseAiReading, readingReference, type AiReading } from "../../core/annotations/aiReading";
import { colorNames, libraryTags } from "../../core/annotations/library";
import { annotationsJson, annotationsPath, parseAnnotations } from "../../core/annotations/model";
import { citation } from "../../core/library";
import { library } from "../../core/views";
import { copyRich } from "../../platform/clipboard";
import { downloadText } from "../../platform/download";
import { findPdf, folderSupported } from "../../platform/folder";
import { openPdf } from "../../platform/pdf";
import { useWs } from "../context";
import { Dialog } from "./Dialog";

/**
 * Notes → « Passages d'une IA »: the instructions to give an AI with the PDFs, then its answer
 * imported as highlights. Each passage is placed in its PDF now if the PDF is in a folder of this
 * PC, else the first time the PDF is opened in the reader.
 */
export function AiReadingDialog({ onClose }: { onClose(): void }) {
  const ws = useWs();
  const { refs } = library(ws);
  const names = colorNames(ws);
  const input = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const [pasted, setPasted] = useState("");
  const [read, setRead] = useState<{ readings: AiReading[]; errors: string[]; to: (string | null)[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const brief = () => aiBrief({ names, tags: libraryTags(ws), refs });
  const take = (text: string) => {
    setDone(null);
    const r = parseAiReading(text, names);
    setRead({ ...r, to: r.readings.map((x) => readingReference(x, refs)) });
  };
  const fresh = (i: number) => {
    const to = read?.to[i];
    if (!read || !to) return 0;
    return addAiPassages(parseAnnotations(to, ws.read(annotationsPath(to))), read.readings[i]!.passages, "").added;
  };
  const total = read ? read.readings.reduce((n, _, i) => n + fresh(i), 0) : 0;

  const save = async () => {
    if (!read) return;
    const now = new Date().toISOString();
    const touched = new Map<string, number>();
    const writes: { path: string; content: string }[] = [];
    // Several readings of the same reference: one file, all the passages.
    const docs = new Map<string, ReturnType<typeof parseAnnotations>>();
    read.readings.forEach((r, i) => {
      const to = read.to[i];
      if (!to) return;
      const before = docs.get(to) ?? parseAnnotations(to, ws.read(annotationsPath(to)));
      const { doc, added } = addAiPassages(before, r.passages, now);
      docs.set(to, doc);
      touched.set(to, (touched.get(to) ?? 0) + added);
    });
    for (const [to, doc] of docs) if (touched.get(to)) writes.push({ path: annotationsPath(to), content: annotationsJson(doc) });
    if (!writes.length) return;
    await ws.writeMany(writes);
    const n = [...touched.values()].reduce((a, b) => a + b, 0);
    let placed = 0;
    let missed = 0;
    let later = 0;
    // Placed now when the PDF is in a folder of this PC.
    for (const [to, doc] of docs) {
      if (!touched.get(to)) continue;
      const ref = refs.find((r) => r.id === to);
      const file = ref?.fichierPdf && folderSupported() ? await findPdf(ref.fichierPdf).catch(() => null) : null;
      if (!(file instanceof File)) {
        later += touched.get(to)!;
        continue;
      }
      setBusy(`Placement dans ${file.name}…`);
      try {
        const pdf = await openPdf(new Uint8Array(await file.arrayBuffer()));
        const out = await anchorPassages(pdf as never, doc);
        await pdf.loadingTask.destroy();
        if (out.doc !== doc) await ws.write(annotationsPath(to), annotationsJson(out.doc));
        placed += out.placed;
        missed += out.missed;
      } catch {
        later += touched.get(to)!;
      }
    }
    setBusy(null);
    setDone(
      [
        `${n} passage${n > 1 ? "s" : ""} importé${n > 1 ? "s" : ""} dans ${touched.size} référence${touched.size > 1 ? "s" : ""}.`,
        placed ? `${placed} placé${placed > 1 ? "s" : ""} dans le PDF.` : "",
        missed ? `${missed} non retrouvé${missed > 1 ? "s" : ""} dans le PDF (citation modifiée par l'IA ?) : ils restent dans la liste, sans surlignage.` : "",
        later ? `${placed || missed ? "Les autres se placeront" : later > 1 ? "Ils se placeront" : "Il se placera"} dans le PDF à sa première ouverture dans le lecteur.` : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
    setRead(null);
    setPasted("");
  };

  return (
    <Dialog
      title="Passages lus par une IA"
      onClose={onClose}
      footer={
        <>
          <button className="bouton principal" disabled={!total || !!busy} onClick={() => void save()}>
            {busy ?? (total ? `Importer ${total} passage${total > 1 ? "s" : ""}` : "Importer")}
          </button>
          <button className="bouton discret" onClick={onClose}>
            Fermer
          </button>
        </>
      }
    >
      <div className="ia-lecture">
        <section>
          <h3>1. Les consignes pour l'IA</h3>
          <p className="petit">
            Donne-les à l'IA (Claude, ChatGPT…) avec tes PDF. Elles disent le format attendu, le sens de tes couleurs, tes étiquettes et la liste de tes références avec le nom de leur PDF.
          </p>
          <div className="actions gauche">
            <button className="bouton petit" onClick={() => void copyRich(brief()).then((ok) => setCopied(ok))}>
              {copied ? "Copiées ✓" : "Copier les consignes"}
            </button>
            <button className="bouton petit discret" onClick={() => downloadText("consignes-lecture-ia.md", "text/markdown", brief())}>
              Télécharger (.md)
            </button>
          </div>
        </section>
        <section>
          <h3>2. Sa réponse</h3>
          <p className="petit">Le fichier JSON rendu par l'IA, ou sa réponse collée telle quelle.</p>
          <input ref={input} type="file" accept=".json,.txt,.md,application/json,text/plain" hidden onChange={(e) => void e.target.files?.[0]?.text().then(take)} />
          <div className="actions gauche">
            <button className="bouton petit" onClick={() => input.current?.click()}>
              Choisir le fichier…
            </button>
          </div>
          <textarea rows={4} value={pasted} placeholder="… ou colle ici la réponse de l'IA" aria-label="Réponse de l'IA" onChange={(e) => setPasted(e.target.value)} />
          {pasted.trim() ? (
            <div className="actions gauche">
              <button className="bouton petit" onClick={() => take(pasted)}>
                Lire la réponse
              </button>
            </div>
          ) : null}
        </section>
        {read ? (
          <section aria-live="polite">
            {read.readings.length ? (
              <ul className="ia-lectures">
                {read.readings.map((r, i) => (
                  <li key={i}>
                    <span className="ia-fichier">{r.fichier || r.reference}</span>
                    <select
                      value={read.to[i] ?? ""}
                      aria-label={`Référence de ${r.fichier || r.reference}`}
                      onChange={(e) => setRead({ ...read, to: read.to.map((t, j) => (j === i ? e.target.value || null : t)) })}
                    >
                      <option value="">— référence introuvable : ne pas importer —</option>
                      {refs.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.id} — {citation(x) || x.titre.slice(0, 50)}
                        </option>
                      ))}
                    </select>
                    <span className="discret petit">
                      {r.passages.length} passage{r.passages.length > 1 ? "s" : ""}
                      {read.to[i] && fresh(i) !== r.passages.length ? ` (${fresh(i)} nouveau${fresh(i) > 1 ? "x" : ""})` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {read.errors.length ? (
              <ul className="ia-erreurs petit">
                {read.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}
        {done ? <p className="succes">{done}</p> : null}
      </div>
    </Dialog>
  );
}
