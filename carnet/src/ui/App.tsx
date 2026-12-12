import { Suspense, lazy, useCallback, useEffect, useState, type ReactNode } from "react";
import { warmSearch } from "../core/search";
import { captures, issueCount, searchEntries } from "../core/views";
import { useWs } from "./context";
import { Icon } from "./components/Icon";
import { useMedia } from "./useMedia";
import { CaptureDialog } from "./components/CaptureDialog";
import { CommandPalette } from "./components/CommandPalette";
import { SyncBadge } from "./components/SyncBadge";
import { useRoute } from "./router";
import { useMenuCompact } from "./menuCompact";
import { hostOf, pupitre, usePupitre } from "./components/pupitre/store";
import { DayPage } from "./pages/DayPage";
import { DeadlinesPage } from "./pages/DeadlinesPage";
import { InboxPage } from "./pages/InboxPage";
import { JournalPage } from "./pages/JournalPage";
import { LibraryPage } from "./pages/LibraryPage";
import { MorePage } from "./pages/MorePage";
import { SearchPage } from "./pages/SearchPage";
import { WeekPage } from "./pages/WeekPage";
import { typing } from "./keys";
import { FocusChip, FocusNavLink } from "./components/FocusChip";
import { FocusRecorder } from "./components/FocusRecorder";
import { NotationBubble } from "./components/NotationBubble";
import { LinkAssist } from "./components/LinkAssist";
import { LinkPreview } from "./components/LinkPreview";

// Pages of everyday use are in the main file; the others are loaded when opened (a lighter start
// on the phone). All are downloaded at installation by the service worker, so they open offline.
// The pupitre (pdf.js, the pages): loaded the first time a note is opened on it.
const Pupitre = lazy(() => import("./components/pupitre/Pupitre").then((m) => ({ default: m.Pupitre })));
const ManuscriptPage = lazy(() => import("./pages/ManuscriptPage").then((m) => ({ default: m.ManuscriptPage })));
const CampaignPage = lazy(() => import("./pages/CampaignPage").then((m) => ({ default: m.CampaignPage })));
const CampaignsPage = lazy(() => import("./pages/CampaignsPage").then((m) => ({ default: m.CampaignsPage })));
const LexiconPage = lazy(() => import("./pages/LexiconPage").then((m) => ({ default: m.LexiconPage })));
const QuestionsPage = lazy(() => import("./pages/QuestionsPage").then((m) => ({ default: m.QuestionsPage })));
const HypothesisPage = lazy(() => import("./pages/QuestionsPage").then((m) => ({ default: m.HypothesisPage })));
const YearPage = lazy(() => import("./pages/YearPage").then((m) => ({ default: m.YearPage })));
const EveningPage = lazy(() => import("./pages/EveningPage").then((m) => ({ default: m.EveningPage })));
const DashboardPage = lazy(() => import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage })));
const LeadsPage = lazy(() => import("./pages/LeadsPage").then((m) => ({ default: m.LeadsPage })));
const ConfrontPage = lazy(() => import("./pages/ConfrontPage").then((m) => ({ default: m.ConfrontPage })));
const ManuscriptsPage = lazy(() => import("./pages/ManuscriptsPage").then((m) => ({ default: m.ManuscriptsPage })));
const ProblemsPage = lazy(() => import("./pages/ProblemsPage").then((m) => ({ default: m.ProblemsPage })));
const ReferencePage = lazy(() => import("./pages/ReferencePage").then((m) => ({ default: m.ReferencePage })));
const RequestsPage = lazy(() => import("./pages/RequestsPage").then((m) => ({ default: m.RequestsPage })));
const ReviewPage = lazy(() => import("./pages/ReviewPage").then((m) => ({ default: m.ReviewPage })));
const SettingsPage = lazy(() => import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage })));
const StateOfArtPage = lazy(() => import("./pages/StateOfArtPage").then((m) => ({ default: m.StateOfArtPage })));
const ImportPdfPage = lazy(() => import("./pages/ImportPdfPage").then((m) => ({ default: m.ImportPdfPage })));
const ZoteroPage = lazy(() => import("./pages/ZoteroPage").then((m) => ({ default: m.ZoteroPage })));
const ReportPage = lazy(() => import("./pages/ReportPage").then((m) => ({ default: m.ReportPage })));
const ReaderPage = lazy(() => import("./pages/ReaderPage").then((m) => ({ default: m.ReaderPage })));
const PlanPage = lazy(() => import("./pages/PlanPage").then((m) => ({ default: m.PlanPage })));
const NotesPage = lazy(() => import("./pages/NotesPage").then((m) => ({ default: m.NotesPage })));
const FocusPage = lazy(() => import("./pages/FocusPage").then((m) => ({ default: m.FocusPage })));
const PythonPage = lazy(() => import("./pages/PythonPage").then((m) => ({ default: m.PythonPage })));
const PythonHelpPage = lazy(() => import("./pages/PythonHelpPage").then((m) => ({ default: m.PythonHelpPage })));
const TimelinePage = lazy(() => import("./pages/TimelinePage").then((m) => ({ default: m.TimelinePage })));

/** Families of pages, one hue each (the icon tiles of the menu and of « Plus »). */
export type Tone = "temps" | "lecture" | "ecriture" | "essais" | "pilotage";

function NavLink({ href, icon, label, active, count, tone }: { href: string; icon: string; label: string; active: boolean; count?: number; tone?: Tone }) {
  return (
    <a href={href} className={active ? "nav-lien actif" : "nav-lien"} aria-current={active ? "page" : undefined} title={label} data-ton={tone}>
      <Icon name={icon} />
      <span className="nav-texte">{label}</span>
      {count ? <span className="compteur">{count}</span> : null}
    </a>
  );
}

export function App({ capturing, setCapturing, sharedText = "" }: { capturing: boolean; setCapturing: (v: boolean) => void; sharedText?: string }) {
  const [initialCapture, setInitialCapture] = useState(sharedText);
  const ws = useWs();
  const route = useRoute();
  const compact = useMenuCompact();
  const desk = usePupitre();
  const inbox = captures(ws).length;
  const issues = issueCount(ws);
  const p = route.page;
  // The pupitre of the page shown (the reader has its own pages): beside it on a wide screen when
  // the page allows it, over it otherwise.
  const host = hostOf(p);
  const wideScreen = useMedia("(min-width: 1100px)");
  const listed = desk.list?.host === host ? desk.list : null;
  const pupitreHere = p !== "lire" && desk.open === host && desk.p.sheets.length > 0;
  const dockable = wideScreen && (listed?.dock ?? true);
  const besideList = pupitreHere && dockable;
  // Beside the page: the side menu folds to its icons meanwhile (and unfolds after).
  const etroite = besideList ? compact.pupitre !== "large" : compact.choix ? compact.choix === "etroite" : p === "lire" && compact.petit;
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
    };
  }, []);

  const [palette, setPalette] = useState(false);

  // The search index is built while the app is idle, a few seconds after it opens.
  useEffect(() => {
    const run = () => warmSearch(searchEntries(ws));
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(run, { timeout: 8000 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(run, 3000);
    return () => window.clearTimeout(t);
  }, [ws]);

  // Keyboard: Ctrl+K (⌘K) opens the palette anywhere; « n » captures, « / » searches (outside text fields).
  const onKey = useCallback(
    (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((v) => !v);
        return;
      }
      // Ctrl+B (as in VS Code): the side menu folded to its icons, or unfolded (PC only).
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "b" && window.matchMedia?.("(min-width: 900px)").matches) {
        e.preventDefault();
        compact.basculer(etroite, besideList);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
      if (e.key === "n") {
        e.preventDefault();
        setCapturing(true);
      } else if (e.key === "/") {
        e.preventDefault();
        window.location.hash = "/recherche";
      }
    },
    [setCapturing, compact, etroite, besideList],
  );
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onKey]);

  let page: ReactNode;
  switch (p) {
    case "":
      page = <DayPage />;
      break;
    case "jour":
      page = <DayPage key={route.args[0]} day={route.args[0]} />;
      break;
    case "semaine":
      page = <WeekPage key={`${route.args[0]}?${route.query.get("element")}`} start={route.args[0]} focus={route.query.get("element") ?? undefined} />;
      break;
    case "journal":
      page = <JournalPage />;
      break;
    case "lectures":
      page = route.args[0] ? <ReferencePage key={route.args[0]} id={route.args[0]} toPhotos={route.query.has("photos")} /> : <LibraryPage shelf={route.query.get("etagere") ?? undefined} cited={route.query.get("citees") ?? undefined} />;
      break;
    case "lire":
      page = route.args[0] ? (
        <ReaderPage
          key={route.query.get("corriger") ? `${route.args[0]}:${route.query.get("note")}:${route.query.get("corriger")}` : route.args[0]}
          id={route.args[0]}
          startPage={Number(route.query.get("page")) || undefined}
          focus={route.query.get("note") ?? undefined}
          initialQuery={route.query.get("q") ?? undefined}
          from={route.query.get("depuis") ?? undefined}
          fix={route.query.get("corriger") ?? undefined}
        />
      ) : (
        <NotesPage />
      );
      break;
    case "notes":
      page = <NotesPage key={route.query.toString()} initial={route.query} />;
      break;
    case "plan":
      page = <PlanPage />;
      break;
    case "campagnes":
      page = route.args[0] ? <CampaignPage key={route.args[0]} slug={route.args[0]} /> : <CampaignsPage />;
      break;
    case "python":
      page = route.args[0] === "aide" ? (
        <PythonHelpPage />
      ) : (
        <PythonPage
          key={`${route.query.get("relancer") ?? ""}:${route.query.get("executer") ?? ""}`}
          script={route.query.get("script") ?? undefined}
          relancer={route.query.get("relancer") ?? undefined}
          executer={route.query.get("executer") === "1"}
        />
      );
      break;
    case "manuscrits":
      page = route.args[0] ? <ManuscriptPage key={route.args[0]} projet={route.args[0]} /> : <ManuscriptsPage />;
      break;
    case "tableau":
      page = <DashboardPage />;
      break;
    case "bilan":
      page = <ReviewPage key={route.args[0]} start={route.args[0]} />;
      break;
    case "demandes":
      page = <RequestsPage key={route.query.get("d") ?? ""} focus={route.query.get("d") ?? undefined} />;
      break;
    case "rapport":
      page = <ReportPage />;
      break;
    case "zotero":
      page = <ZoteroPage />;
      break;
    case "import-pdf":
      page = <ImportPdfPage />;
      break;
    case "confronter":
      page = (
        <ConfrontPage
          key={route.query.toString()}
          etiquette={route.query.get("etiquette") ?? undefined}
          hypothese={route.query.get("hypothese") ?? undefined}
          comparaison={route.query.get("comparaison") ?? undefined}
        />
      );
      break;
    case "pistes":
      page = <LeadsPage key={route.query.get("p") ?? ""} focus={route.query.get("p") ?? undefined} />;
      break;
    case "frise":
      page = <TimelinePage />;
      break;
    case "etat-de-l-art":
      page = <StateOfArtPage />;
      break;
    case "lexique":
      page = <LexiconPage key={route.query.toString()} focus={route.query.get("n") ?? undefined} view={route.query.get("vue") ?? undefined} define={route.query.get("definir") ?? undefined} />;
      break;
    case "questions":
      page = route.args[0] ? <HypothesisPage key={route.args[0]} id={route.args[0]} /> : <QuestionsPage key={route.query.get("q") ?? ""} focus={route.query.get("q") ?? undefined} />;
      break;
    case "echeances":
      page = <DeadlinesPage />;
      break;
    case "boite":
      page = <InboxPage />;
      break;
    case "recherche":
      page = <SearchPage initial={route.query.get("q") ?? ""} />;
      break;
    case "concentration":
      page = <FocusPage />;
      break;
    case "soir":
      page = <EveningPage />;
      break;
    case "annee":
      page = <YearPage key={route.args[0] ?? ""} year={route.args[0] && /^\d{4}$/.test(route.args[0]) ? Number(route.args[0]) : undefined} />;
      break;
    case "reglages":
      page = <SettingsPage />;
      break;
    case "a-regler":
      page = <ProblemsPage />;
      break;
    case "plus":
      page = <MorePage />;
      break;
    default:
      page = (
        <div className="page">
          <p>
            Page introuvable. <a href="#/">Retour à aujourd'hui</a>
          </p>
        </div>
      );
  }

  const today = p === "" || p === "jour";
  return (
    <div
      className={`coquille${etroite ? " etroite" : ""}${besideList ? " avec-pupitre" : ""}${besideList && desk.wide ? " pupitre-large" : ""}`}
      data-feuillets={besideList ? desk.p.sheets.length : undefined}
    >
      <aside className="barre">
        <button
          type="button"
          className="marque marque-bouton"
          onClick={() => compact.basculer(etroite, besideList)}
          title={etroite ? "Déployer le menu (Ctrl+B)" : "Réduire le menu aux icônes (Ctrl+B)"}
          aria-label={etroite ? "Carnet : déployer le menu" : "Carnet : réduire le menu"}
          aria-expanded={!etroite}
        >
          <img src="./icone.svg" alt="" width={28} height={28} />
          <span>Carnet</span>
        </button>
        <button className="palette-bouton" onClick={() => setPalette(true)} title="Aller à… (Ctrl+K)">
          <Icon name="recherche" size={16} /> Aller à… <kbd>Ctrl K</kbd>
        </button>
        <button className="bouton principal capturer" onClick={() => setCapturing(true)} title="Raccourci : n">
          <Icon name="plus" /> Capturer
        </button>
        <nav aria-label="Pages">
          <NavLink href="#/" icon="jour" tone="temps" label="Aujourd'hui" active={today} />
          <NavLink href="#/semaine" icon="semaine" tone="temps" label="Semaine" active={p === "semaine"} />
          <NavLink href="#/echeances" icon="echeances" tone="temps" label="Échéances" active={p === "echeances"} />
          <NavLink href="#/frise" icon="frise" tone="temps" label="Frise" active={p === "frise"} />
          <NavLink href="#/journal" icon="journal" tone="temps" label="Journal" active={p === "journal"} />
          <NavLink href="#/bilan" icon="tache" tone="temps" label="Bilan de la semaine" active={p === "bilan"} />
          <span className="nav-separateur" aria-hidden />
          <NavLink href="#/questions" icon="boussole" tone="pilotage" label="Questions" active={p === "questions"} />
          <NavLink
            href="#/lectures"
            icon="livre"
            tone="lecture"
            label="Lectures"
            active={p === "lectures" || p === "demandes" || p === "pistes" || p === "zotero" || p === "import-pdf" || p === "lire" || p === "notes" || p === "plan" || p === "confronter"}
          />
          <NavLink href="#/etat-de-l-art" icon="note" tone="lecture" label="État de l'art" active={p === "etat-de-l-art"} />
          <NavLink href="#/manuscrits" icon="manuscrit" tone="ecriture" label="Manuscrits" active={p === "manuscrits"} />
          <NavLink href="#/lexique" icon="sigma" tone="ecriture" label="Lexique" active={p === "lexique"} />
          <NavLink href="#/campagnes" icon="essai" tone="essais" label="Campagnes" active={p === "campagnes"} />
          <NavLink href="#/python" icon="code" tone="essais" label="Python" active={p === "python"} />
          <span className="nav-separateur" aria-hidden />
          <NavLink href="#/tableau" icon="tableau" tone="pilotage" label="Tableau de bord" active={p === "tableau" || p === "rapport" || p === "annee"} />
          <FocusNavLink active={p === "concentration"} />
          <NavLink href="#/boite" icon="boite" tone="pilotage" label="Boîte" active={p === "boite"} count={inbox} />
          <NavLink href="#/recherche" icon="recherche" tone="pilotage" label="Recherche" active={p === "recherche"} />
        </nav>
        <div className="barre-pied">
          {issues ? <NavLink href="#/a-regler" icon="alerte" tone="pilotage" label="À régler" active={p === "a-regler"} count={issues} /> : null}
          <NavLink href="#/reglages" icon="reglages" tone="pilotage" label="Réglages" active={p === "reglages"} />
          <div className="barre-pied-ligne">
            <SyncBadge />
            <button
              className="barre-reduire"
              onClick={() => compact.basculer(etroite, besideList)}
              title={etroite ? "Déployer le menu (Ctrl+B)" : "Réduire le menu aux icônes, plus de place pour lire (Ctrl+B)"}
              aria-label={etroite ? "Déployer le menu" : "Réduire le menu"}
            >
              <span aria-hidden>{etroite ? "»" : "«"}</span>
              <span className="nav-texte">Réduire</span>
            </button>
          </div>
        </div>
      </aside>

      <header className="haut">
        <a href="#/" className="marque">
          <img src="./icone.svg" alt="" width={24} height={24} />
          <span>Carnet</span>
        </a>
        <span className="espace" />
        <FocusChip />
        <SyncBadge />
        <a className="icone" href="#/recherche" aria-label="Rechercher">
          <Icon name="recherche" />
        </a>
      </header>

      {!online ? <div className="hors-ligne">Hors ligne : tout est enregistré sur l'appareil et partira au retour du réseau.</div> : null}
      <FocusRecorder />
      <main>
        <Suspense fallback={<p className="discret chargement">Chargement…</p>}>{page}</Suspense>
      </main>
      {pupitreHere ? (
        <Suspense fallback={null}>
          <Pupitre sequence={listed?.sequence ?? []} docked={dockable} label={listed?.label} from={host} />
        </Suspense>
      ) : null}
      {listed && !pupitreHere && desk.p.sheets.length ? (
        <button className="pupitre-rappel" onClick={() => pupitre.reopen(host)} title="Rouvrir le pupitre et les pages gardées">
          <Icon name="pupitre" size={18} /> Pupitre <span className="nombre-pieces">{desk.p.sheets.length}</span>
        </button>
      ) : null}

      <nav className="bas" aria-label="Navigation">
        <NavLink href="#/" icon="jour" label="Aujourd'hui" active={today} />
        <NavLink href="#/semaine" icon="semaine" label="Semaine" active={p === "semaine"} />
        <button className="capturer-rond" onClick={() => setCapturing(true)} aria-label="Capturer">
          <Icon name="plus" size={26} />
        </button>
        <NavLink
          href="#/lectures"
          icon="livre"
          label="Lectures"
          active={p === "lectures" || p === "demandes" || p === "pistes" || p === "zotero" || p === "import-pdf" || p === "lire" || p === "notes" || p === "plan" || p === "confronter"}
        />
        <NavLink
          href="#/plus"
          icon="menu"
          label="Plus"
          active={[
            "plus",
            "frise",
            "tableau",
            "rapport",
            "bilan",
            "boite",
            "etat-de-l-art",
            "campagnes",
            "python",
            "manuscrits",
            "lexique",
            "questions",
            "journal",
            "echeances",
            "concentration",
            "soir",
            "annee",
            "recherche",
            "reglages",
            "a-regler",
          ].includes(p)}
          count={inbox + issues}
        />
      </nav>

      {capturing ? (
        <CaptureDialog
          initial={initialCapture}
          onClose={() => {
            setCapturing(false);
            setInitialCapture("");
          }}
        />
      ) : null}
      {palette ? <CommandPalette onClose={() => setPalette(false)} /> : null}
      <NotationBubble />
      <LinkAssist />
      <LinkPreview />
    </div>
  );
}
