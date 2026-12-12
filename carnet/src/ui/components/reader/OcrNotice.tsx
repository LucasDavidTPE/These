import { useEffect, useRef, useState } from "react";
import { copyName, guessLanguage, OCR_LANGS, pagesToRead, pagesWord, scanKind, textlessPages, type OcrLang } from "../../../core/annotations/ocr";
import { downloadBytes } from "../../../platform/download";
import { nativeTexts, type PdfDocument } from "../../../platform/pdf";
import { forgetOcr } from "../../../platform/ocrStore";
import type { OcrProgress } from "../../../platform/ocr";
import { prefs } from "../../../platform/prefs";
import { Icon } from "../Icon";
import { useOcr } from "./useOcr";

const LANG_PREF = "carnet.ocr.langue";

/**
 * A PDF without text (a scan): said at the top of the reader, with « Reconnaître le texte (OCR) »;
 * the reading page by page (cancellable); then the copy of the PDF with its text. The text read
 * goes into the pages at once (see `PdfPageView`); `onRead` tells the reader its search must read
 * the pages again.
 */
export function OcrNotice({ doc, name, title, onRead }: { doc: PdfDocument; name: string; title: string; onRead(): void }) {
  const fingerprint = doc.fingerprints[0] ?? "";
  const ocr = useOcr(fingerprint);
  const [textless, setTextless] = useState<{ doc: PdfDocument; pages: number[] } | null>(null);
  const [lang, setLang] = useState<OcrLang>(() => (OCR_LANGS.some(([l]) => l === prefs.get(LANG_PREF)) ? (prefs.get(LANG_PREF) as OcrLang) : guessLanguage(title)));
  const [run, setRun] = useState<OcrProgress | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [hidden, setHidden] = useState(false);
  const [saving, setSaving] = useState(false);
  const stop = useRef<AbortController | null>(null);

  useEffect(() => {
    let off = false;
    void nativeTexts(doc)
      .then((t) => !off && setTextless({ doc, pages: textlessPages(t) }))
      .catch(() => undefined);
    return () => {
      off = true;
    };
  }, [doc]);
  // Leaving the reader stops the reading and lets the engine go.
  useEffect(
    () => () => {
      stop.current?.abort();
      void import("../../../platform/ocr").then((m) => m.releaseOcr());
    },
    [],
  );

  const pages = textless?.doc === doc ? textless.pages : null;
  if (!pages?.length || ocr === undefined || hidden) return null;
  const kind = scanKind(pages, doc.numPages);
  const todo = pagesToRead(pages, ocr);
  const readCount = pages.length - todo.length;

  const start = async () => {
    const ctrl = new AbortController();
    stop.current = ctrl;
    setMessage(null);
    prefs.set(LANG_PREF, lang);
    const m = await import("../../../platform/ocr");
    try {
      const { doc: done } = await m.recognise(doc, todo, lang, setRun, ctrl.signal);
      const n = Object.keys(done?.pages ?? {}).length;
      setMessage({ text: `Texte reconnu sur ${pagesWord(n)} : tu peux chercher (Ctrl+F), sélectionner, surligner et citer.` });
    } catch (e) {
      if (e instanceof m.OcrCancelled) setMessage({ text: "Reconnaissance arrêtée : les pages déjà lues gardent leur texte." });
      else setMessage({ text: "La reconnaissance n'a pas pu se faire (moteur pas téléchargé ? hors connexion la première fois ?). Réessaie.", error: true });
    } finally {
      stop.current = null;
      setRun(null);
      onRead();
    }
  };

  const save = async () => {
    if (!ocr) return;
    setSaving(true);
    setMessage(null);
    try {
      const { pdfWithText, ProtectedPdf } = await import("../../../platform/pdf-copy");
      const views = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const v = (await doc.getPage(i)).getViewport({ scale: 1 });
        views.push({ width: v.width, height: v.height, transform: v.transform });
      }
      try {
        const out = await pdfWithText(await doc.getData(), ocr, views);
        downloadBytes(copyName(name), "application/pdf", out);
        setMessage({ text: `« ${copyName(name)} » téléchargé : mets-le à la place du scan dans ton dossier (OneDrive, kDrive). Mêmes pages, avec le texte : tes surlignages restent à leur place.` });
      } catch (e) {
        setMessage({ text: e instanceof ProtectedPdf ? "Ce PDF est protégé : impossible d'y ajouter le texte." : "La copie avec le texte n'a pas pu être faite.", error: true });
      }
    } finally {
      setSaving(false);
    }
  };

  const forget = () => {
    void forgetOcr(fingerprint).then(onRead);
    setMessage(null);
  };

  if (run) {
    const label =
      run.step === "moteur" ? "Préparation du moteur de reconnaissance…" : `Reconnaissance du texte : page ${Math.min(run.done + 1, run.total)} / ${run.total}`;
    return (
      <div className="carte lecteur-ocr en-cours" role="status">
        <span className="lecteur-ocr-texte" aria-live="polite">
          {label}
        </span>
        <progress max={run.total} value={run.step === "moteur" ? 0 : run.done + run.part} aria-label="Avancement de la reconnaissance du texte" />
        <button className="bouton petit" onClick={() => stop.current?.abort()}>
          Arrêter
        </button>
      </div>
    );
  }

  const close = (
    <button className="bouton petit discret lecteur-ocr-fermer" aria-label="Masquer" title="Masquer" onClick={() => setHidden(true)}>
      <Icon name="fermer" size={16} />
    </button>
  );

  if (!todo.length)
    return (
      <div className="carte lecteur-ocr fait" role="status">
        <span className="lecteur-ocr-texte">
          {message && !message.error ? message.text : `Texte reconnu par OCR sur ${pagesWord(readCount)}, gardé sur cet appareil.`}{" "}
          <button className="lien-texte" onClick={forget} title="Effacer le texte reconnu, pour le reconnaître à nouveau (dans une autre langue)">
            l'oublier
          </button>
        </span>
        <button className="bouton petit principal" disabled={saving} onClick={() => void save()} title="Une copie du PDF avec le texte invisible sous l'image : Edge, Zotero et le téléphone pourront y chercher">
          {saving ? "Copie en cours…" : "Enregistrer le PDF avec son texte"}
        </button>
        {close}
        {message?.error ? <p className="erreur petit">{message.text}</p> : null}
      </div>
    );

  return (
    <div className="carte lecteur-ocr" role="status">
      <span className="lecteur-ocr-texte">
        {kind === "scan" ? (
          <>
            <strong>Ce PDF est une image</strong> (un scan) : on ne peut ni y chercher, ni y sélectionner du texte.
          </>
        ) : (
          <>
            <strong>
              {todo.length === 1 ? `La page ${todo[0]} n'a` : `${todo.length} pages n'ont`} pas de texte
            </strong>{" "}
            (scannée{todo.length > 1 ? "s" : ""} ?).
          </>
        )}{" "}
        {readCount ? `Déjà reconnu : ${pagesWord(readCount)}.` : null}
      </span>
      <label className="lecteur-ocr-langue petit">
        Langue{" "}
        <select value={lang} onChange={(e) => setLang(e.target.value as OcrLang)}>
          {OCR_LANGS.map(([l, label]) => (
            <option key={l} value={l}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <button className="bouton petit principal" onClick={() => void start()}>
        Reconnaître le texte (OCR)
      </button>
      {close}
      <p className="discret petit lecteur-ocr-aide">
        Sur cet appareil, sans rien envoyer. La première fois, le moteur (4 à 7 Mo selon la langue) est téléchargé depuis le Carnet puis gardé : ensuite, même hors connexion.
      </p>
      {message ? <p className={message.error ? "erreur petit" : "petit"}>{message.text}</p> : null}
    </div>
  );
}
