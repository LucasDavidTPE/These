import { useMemo, useState } from "react";
import { mediumDay } from "../../core/dates";
import { docxFromBlocks, type Block } from "../../core/docx";
import { barresDuPlanning, ganttSvg, grouper } from "../../core/gantt";
import { defaultReportStart, progressReport, reportText } from "../../core/report";
import { planning } from "../../core/views";
import { downloadBytes, downloadText } from "../../platform/download";
import { useToday, useWs } from "../context";
import { Icon } from "../components/Icon";

function Preview({ blocks }: { blocks: Block[] }) {
  const out: React.ReactNode[] = [];
  let list: React.ReactNode[] = [];
  const flush = () => {
    if (list.length) out.push(<ul key={`l${out.length}`}>{list}</ul>);
    list = [];
  };
  blocks.forEach((b, i) => {
    const runs = b.runs.map((r, k) => (r.bold ? <strong key={k}>{r.text}</strong> : r.italic ? <em key={k}>{r.text}</em> : <span key={k}>{r.text}</span>));
    if (b.kind === "li") {
      list.push(<li key={i}>{runs}</li>);
      return;
    }
    flush();
    if (b.kind === "title") out.push(<h2 key={i}>{runs}</h2>);
    else if (b.kind === "h1") out.push(<h3 key={i}>{runs}</h3>);
    else if (b.kind === "h2") out.push(<h4 key={i}>{runs}</h4>);
    else
      out.push(
        <p key={i} className={b.kind === "note" ? "discret" : undefined}>
          {runs}
        </p>,
      );
  });
  flush();
  return <div className="rapport-apercu">{out}</div>;
}

/** Progress report for the follow-up committee: the period's work, from the files, as a Word draft. */
export function ReportPage() {
  const ws = useWs();
  const today = useToday();
  const [from, setFrom] = useState(() => defaultReportStart(ws, today));
  const [to, setTo] = useState(today);
  const [author, setAuthor] = useState("");
  const [copied, setCopied] = useState(false);
  const blocks = useMemo(() => progressReport(ws, from <= to ? from : to, to, author.trim()), [ws, from, to, author]);

  const word = () =>
    downloadBytes(`rapport-avancement-${to}.docx`, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", docxFromBlocks(blocks, "Rapport d'avancement", new Date().toISOString()));
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reportText(blocks));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      downloadText(`rapport-avancement-${to}.md`, "text/markdown", reportText(blocks));
    }
  };
  const timeline = () => {
    const { items, categories } = planning(ws);
    downloadText(`planning-${to}.svg`, "image/svg+xml", ganttSvg(grouper(barresDuPlanning(items), categories), to, { titre: `Planning de thèse — ${mediumDay(to)}` }));
  };

  return (
    <div className="page">
      <a href="#/tableau" className="retour">
        <Icon name="gauche" size={16} /> Tableau de bord
      </a>
      <header className="page-tete">
        <div className="page-titre">
          <h1>Rapport d'avancement</h1>
          <p className="discret">Pour le comité de suivi ou le directeur : la période, tirée des notes, à compléter dans Word</p>
        </div>
      </header>
      <section className="carte">
        <div className="ligne">
          <label className="champ">
            Du
            <input type="date" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
          </label>
          <label className="champ">
            Au
            <input type="date" value={to} onChange={(e) => e.target.value && setTo(e.target.value)} />
          </label>
          <label className="champ">
            Nom (facultatif)
            <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Prénom Nom" />
          </label>
        </div>
        <div className="actions gauche">
          <button className="bouton principal" onClick={word}>
            Télécharger en Word
          </button>
          <button className="bouton" onClick={() => void copy()}>
            {copied ? "Copié ✓" : "Copier le texte"}
          </button>
          <button className="bouton" onClick={() => window.print()}>
            Imprimer
          </button>
          <button className="bouton" onClick={timeline} title="La frise de la thèse, à joindre au rapport">
            Frise (SVG)
          </button>
        </div>
      </section>
      <section className="carte">
        <Preview blocks={blocks} />
      </section>
    </div>
  );
}
