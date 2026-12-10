import { useEffect, useState } from "react";
import { GitHubRemote, parseRepo } from "../../core/store/github";
import { AGENDA_PATH, AGENDA_WORKFLOW } from "../../core/agenda";
import { manuscriptRoot } from "../../core/manuscriptFile";
import { manuscripts, usedRoots } from "../../core/manuscripts";
import { pdfPlaces } from "../../core/biblio/pdfImport";
import { library } from "../../core/views";
import { backupZip } from "../../platform/backup";
import {
  folderBlocker,
  folderSupported,
  forgetFolder,
  pickFolder,
  savedRoots,
} from "../../platform/folder";
import {
  canPromptInstall,
  isStandalone,
  onInstallChange,
  promptInstall,
} from "../../platform/pwa";
import { isConfigured, type Theme } from "../../platform/settings";
import { useApp, useWs } from "../context";
import { ImportPanel } from "../components/ImportPanel";
import { SyncBadge } from "../components/SyncBadge";
import { NEWS } from "../../core/news";
import { WorkbookImport } from "../components/WorkbookImport";
import { RecurringTasks } from "../components/RecurringTasks";
import { ColorNamesForm } from "../components/ColorNamesForm";

function Connection() {
  const { settings, updateSettings, demo } = useApp();
  const ws = useWs();
  const [repo, setRepo] = useState(
    settings.owner ? `${settings.owner}/${settings.repo}` : "",
  );
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const connected = isConfigured(settings);

  if (demo)
    return (
      <p>
        Mode démonstration : rien n'est envoyé, les données restent dans ce
        navigateur. Ouvre l'adresse sans « ?demo » pour ton vrai carnet.
      </p>
    );

  const connect = async () => {
    setError(null);
    const r = parseRepo(repo);
    if (!r)
      return setError(
        "Écris le dépôt sous la forme « nom-github/nom-du-depot ».",
      );
    const t = token.trim() || settings.token;
    if (!t) return setError("Colle le jeton créé sur GitHub.");
    setBusy(true);
    try {
      const info = await new GitHubRemote({
        ...r,
        branch: "",
        token: t,
      }).info();
      if (!info.isPrivate)
        throw new Error(
          "Ce dépôt est public : tes notes seraient visibles par tout le monde. Rends-le privé (Settings → Danger Zone → Change visibility) ou crée un dépôt privé.",
        );
      if (!info.canPush)
        throw new Error(
          "Ce jeton peut lire le dépôt mais pas y écrire : donne-lui « Contents : Read and write ».",
        );
      await updateSettings({
        ...settings,
        ...r,
        branch: info.defaultBranch,
        token: t,
      });
      setToken("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {connected ? (
        <p>
          Relié à <strong>{`${settings.owner}/${settings.repo}`}</strong>{" "}
          (branche {settings.branch}). <SyncBadge long />
        </p>
      ) : (
        <p>
          Pour l'instant, tout reste <strong>sur cet appareil</strong> (
          {ws.pending()} fichier{ws.pending() > 1 ? "s" : ""}). Relie le carnet
          à un dépôt GitHub privé pour le retrouver sur tes autres appareils :
          ce qui est déjà écrit ici y sera envoyé.
        </p>
      )}
      {ws.state.kind === "error" ? (
        <p className="erreur">{ws.state.message}</p>
      ) : null}

      <details className="guide" open={!connected}>
        <summary>Comment faire (une fois, environ 3 minutes)</summary>
        <ol>
          <li>
            Sur <strong>github.com</strong> : bouton <em>New repository</em>,
            nom par exemple <code>these-carnet</code>, cocher{" "}
            <strong>Private</strong>, puis <em>Create repository</em>.
          </li>
          <li>
            Créer un <strong>jeton</strong> : ta photo en haut à droite →{" "}
            <em>Settings</em> → <em>Developer settings</em> →{" "}
            <em>Personal access tokens</em> → <em>Fine-grained tokens</em> →{" "}
            <em>Generate new token</em>.
            <ul>
              <li>
                Nom : « Carnet – PC bureau » (un jeton par appareil : si tu
                perds ton téléphone, tu révoques le sien seulement) ;
              </li>
              <li>Expiration : la plus longue proposée ;</li>
              <li>
                <em>Repository access</em> : <em>Only select repositories</em> →
                le dépôt du carnet, et lui seul ;
              </li>
              <li>
                <em>Permissions</em> → <em>Repository permissions</em> →{" "}
                <strong>Contents : Read and write</strong> (rien d'autre) ;
              </li>
              <li>
                <em>Generate token</em>, puis copier le jeton (il commence par{" "}
                <code>github_pat_</code>).
              </li>
            </ul>
          </li>
          <li>
            Ici : écrire le dépôt, coller le jeton, « Relier ». Le jeton reste
            sur cet appareil et n'est envoyé qu'à GitHub.
          </li>
        </ol>
      </details>

      <form
        className="formulaire"
        onSubmit={(e) => {
          e.preventDefault();
          void connect();
        }}
      >
        <label>
          Dépôt
          <input
            value={repo}
            onChange={(e) => setRepo(e.target.value)}
            placeholder="nom-github/these-carnet"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </label>
        <label>
          Jeton
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder={connected ? "(inchangé)" : "github_pat_…"}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        </label>
        {error ? <p className="erreur">{error}</p> : null}
        <div className="actions">
          <button className="bouton principal" type="submit" disabled={busy}>
            {busy ? "Vérification…" : connected ? "Mettre à jour" : "Relier"}
          </button>
        </div>
      </form>
    </>
  );
}

const ROOT_HELP: Record<string, string> = {
  espace:
    "l'ancien dossier « Espace » de la thèse : PDF de la bibliographie, copies des versions, documents générés",
  pdf: "le dossier de tes PDF d'articles, choisi dans Lectures → Importer des PDF (le même dossier OneDrive sur chaque PC)",
  onedrive:
    "ton dossier OneDrive lui-même (« OneDrive - école… ») : des parties de manuscrit y sont rangées",
};

/** The folders of large files on this PC, by root name (espace, onedrive, …). */
function FilesFolders() {
  const ws = useWs();
  const manuscriptHelp = (r: string) => {
    const d = manuscripts(ws).docs.find((x) => manuscriptRoot(x.projet) === r);
    return d
      ? `le dossier du fichier Word de « ${d.m.titre} »`
      : `dossier « ${r} » des parties de manuscrit`;
  };
  const pdfRoots = library(ws).refs.flatMap((r) =>
    pdfPlaces(r.fichierPdf).map((p) => p.root),
  );
  const roots = [
    ...new Set(["espace", ...pdfRoots, ...usedRoots(manuscripts(ws).docs)]),
  ];
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    void savedRoots().then(setNames);
  }, []);
  if (!folderSupported()) {
    const b = folderBlocker();
    return (
      <p className="discret">
        <strong>{b.title}</strong>{" "}
        {b.text.replace("Pour importer tes PDF, o", "O")}
      </p>
    );
  }
  return (
    <>
      <p>
        Les gros fichiers restent dans leurs dossiers (OneDrive, kDrive) : le
        Carnet y lit les PDF et les fichiers Word, et y range les copies des
        versions et les documents générés. Rien n'en est envoyé sur GitHub. Un
        accès par dossier, donné une fois sur ce PC.
      </p>
      <ul className="liste">
        {roots.map((r) => (
          <li key={r} className="liste-ligne">
            <span className="liste-titre">
              <code>{r}</code>{" "}
              {names[r] ? (
                <>→ {names[r]}</>
              ) : (
                <span className="discret">(non choisi)</span>
              )}
            </span>
            <span className="discret petit">
              {ROOT_HELP[r] ?? manuscriptHelp(r)}
            </span>
            <span className="actions gauche">
              <button
                className="bouton petit"
                onClick={() =>
                  void pickFolder(r, r === "pdf" ? "read" : "readwrite").then(
                    () => savedRoots().then(setNames),
                  )
                }
              >
                {names[r] ? "Changer…" : "Choisir le dossier…"}
              </button>
              {names[r] ? (
                <button
                  className="bouton petit discret"
                  onClick={() =>
                    void forgetFolder(r).then(() => savedRoots().then(setNames))
                  }
                >
                  Oublier
                </button>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Where the data repository is cloned on this PC: lets the Carnet open scripts in VS Code. */
function PythonScripts() {
  const { settings, updateSettings } = useApp();
  const [folder, setFolder] = useState(settings.repoFolder);
  return (
    <div className="formulaire">
      <p>
        Si tu lances tes scripts Python sur ce PC, indique le dossier où le
        dépôt de données est cloné (par exemple{" "}
        <code>C:\Users\moi\these-carnet</code>) : les figures et les scripts
        d'une campagne s'ouvriront dans VS Code d'un clic.
      </p>
      <label>
        Dossier du dépôt sur ce PC
        <input
          value={folder}
          onChange={(e) => setFolder(e.target.value)}
          onBlur={() =>
            void updateSettings({ ...settings, repoFolder: folder.trim() })
          }
          placeholder="C:\Users\…\these-carnet"
          autoCapitalize="off"
          spellCheck={false}
        />
      </label>
    </div>
  );
}

/** How to show the Outlook calendar in the Carnet (a scheduled copy into the data repository). */
function OutlookAgenda() {
  const ws = useWs();
  const { settings } = useApp();
  const [copied, setCopied] = useState(false);
  const rec = ws.record(AGENDA_PATH);
  const repoUrl = settings.owner
    ? `https://github.com/${settings.owner}/${settings.repo}`
    : "";
  return (
    <>
      <p>
        {rec ? (
          <>
            Ton agenda Outlook est affiché dans Aujourd'hui et la Semaine (copie
            reçue sur cet appareil le{" "}
            {new Date(rec.mtime).toLocaleString("fr-FR")}).
          </>
        ) : (
          <>
            Pour voir tes réunions Outlook à côté de ton planning (lecture
            seule), une fois :
          </>
        )}
      </p>
      <details className="guide" open={!rec}>
        <summary>Mise en place (5 minutes)</summary>
        <ol>
          <li>
            Outlook sur le web → ⚙️ → <em>Calendrier</em> →{" "}
            <em>Calendriers partagés</em> → <em>Publier un calendrier</em> : ton
            calendrier, « Peut afficher tous les détails », <em>Publier</em>,
            puis copier le lien <strong>ICS</strong>. Ce lien est une clé : ne
            le colle nulle part ailleurs qu'à l'étape 2.
          </li>
          <li>
            Sur GitHub, dépôt de données
            {repoUrl ? (
              <>
                {" "}
                (
                <a
                  href={`${repoUrl}/settings/secrets/actions/new`}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  ouvrir
                </a>
                )
              </>
            ) : null}{" "}
            →{" "}
            <em>
              Settings → Secrets and variables → Actions → New repository secret
            </em>{" "}
            : nom <code>OUTLOOK_ICS</code>, valeur le lien.
          </li>
          <li>
            Dans le même dépôt : <em>Add file → Create new file</em>, nom{" "}
            <code>.github/workflows/agenda.yml</code>, coller le texte
            ci-dessous, <em>Commit</em>. Puis onglet{" "}
            <em>Actions → agenda → Run workflow</em> pour une première relève.
          </li>
        </ol>
        <pre className="petit">{AGENDA_WORKFLOW}</pre>
        <button
          className="bouton petit"
          onClick={() =>
            void navigator.clipboard.writeText(AGENDA_WORKFLOW).then(
              () => setCopied(true),
              () => setCopied(false),
            )
          }
        >
          {copied ? "Copié ✓" : "Copier le texte"}
        </button>
        <p className="discret petit">
          L'agenda est relevé toutes les 2 heures en journée, en semaine, et
          gardé dans ton dépôt privé. Ce que tu modifies se fait dans Outlook.
        </p>
      </details>
    </>
  );
}

/** Everything in one .zip, kept wherever the user wants (a USB key, kDrive…). */
function Backup() {
  const ws = useWs();
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const run = async () => {
    setBusy("Préparation…");
    setDone(null);
    try {
      const { blob, files, missing } = await backupZip(ws, setBusy);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `carnet-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setDone(
        `${files} fichiers sauvegardés${missing.length ? ` ; ${missing.length} photo(s) pas encore sur cet appareil (hors ligne ?) : relance en ligne pour les avoir` : ""}.`,
      );
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      <p>
        Tout le carnet dans un fichier <code>.zip</code> (notes, planning,
        références, paragraphes, photos, campagnes, plans de manuscrits), avec
        les mêmes dossiers que dans le dépôt : lisible sans l'appli. À garder
        sur une clé ou dans kDrive. Les PDF et fichiers Word, qui sont dans tes
        dossiers, n'y sont pas.
      </p>
      <button className="bouton" onClick={() => void run()} disabled={!!busy}>
        {busy ?? "Télécharger la sauvegarde (.zip)"}
      </button>
      {done ? <p className="succes petit">{done}</p> : null}
    </>
  );
}

function Install() {
  const [, force] = useState(0);
  useEffect(() => onInstallChange(() => force((n) => n + 1)), []);
  if (isStandalone())
    return (
      <p>Le carnet est installé comme une application sur cet appareil.</p>
    );
  return (
    <>
      {canPromptInstall() ? (
        <p>
          <button
            className="bouton principal"
            onClick={() => void promptInstall()}
          >
            Installer le carnet sur cet appareil
          </button>
        </p>
      ) : null}
      <ul className="petit">
        <li>
          <strong>PC (Edge ou Chrome)</strong> : menu ⋯ → <em>Applications</em>{" "}
          → <em>Installer cette application</em>. Le carnet a alors sa fenêtre
          et son icône dans le menu Démarrer.
        </li>
        <li>
          <strong>iPhone / iPad (Safari)</strong> : bouton Partager →{" "}
          <em>Sur l'écran d'accueil</em>.
        </li>
        <li>
          <strong>Android (Chrome)</strong> : menu ⋮ →{" "}
          <em>Installer l'application</em>.
        </li>
      </ul>
    </>
  );
}

const SECTIONS: [string, string][] = [
  ["depot", "Dépôt"],
  ["appareil", "Appareil et thème"],
  ["dossiers", "Dossiers"],
  ["agenda", "Agenda Outlook"],
  ["python", "Python"],
  ["couleurs", "Couleurs des notes"],
  ["recurrentes", "Tâches récurrentes"],
  ["sauvegarde", "Sauvegarde"],
  ["installer", "Installer"],
  ["ancienne", "Ancienne appli"],
  ["delier", "Délier"],
];

export function SettingsPage() {
  const { settings, updateSettings, ws, demo } = useApp();
  const [device, setDevice] = useState(settings.device);

  const disconnect = async () => {
    const erase = window.confirm(
      "Délier cet appareil du dépôt ?\n\nOK : délier ET effacer les données de cet appareil (elles restent dans le dépôt).\nAnnuler : ne rien faire.",
    );
    if (!erase) return;
    await ws.reset();
    await updateSettings({
      ...settings,
      owner: "",
      repo: "",
      branch: "",
      token: "",
    });
  };

  return (
    <div className="page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Réglages</h1>
          <p className="discret">
            Propres à cet appareil, sauf ceux marqués « tous tes appareils »
          </p>
        </div>
      </header>

      <nav
        className="sous-nav sommaire-reglages"
        aria-label="Sections des réglages"
      >
        {SECTIONS.filter(([id]) =>
          id === "ancienne"
            ? !demo
            : id === "delier"
              ? isConfigured(settings)
              : true,
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() =>
              document
                .getElementById(`reglages-${id}`)
                ?.scrollIntoView({ behavior: "smooth", block: "start" })
            }
          >
            {label}
          </button>
        ))}
      </nav>

      <section className="carte" id="reglages-depot">
        <h2>Dépôt de données</h2>
        <Connection />
      </section>

      <section className="carte" id="reglages-appareil">
        <h2>Cet appareil</h2>
        <div className="formulaire">
          <label>
            Nom (dans l'historique des modifications)
            <input
              value={device}
              onChange={(e) => setDevice(e.target.value)}
              onBlur={() =>
                void updateSettings({
                  ...settings,
                  device: device.trim() || settings.device,
                })
              }
            />
          </label>
          <label>
            Compte Outlook (« Ajouter à Outlook »)
            <select
              value={settings.outlook}
              onChange={(e) =>
                void updateSettings({
                  ...settings,
                  outlook: e.target.value as "ecole" | "perso",
                })
              }
            >
              <option value="ecole">École / travail (Microsoft 365)</option>
              <option value="perso">Personnel (outlook.com)</option>
            </select>
          </label>
          <label>
            Thème
            <select
              value={settings.theme}
              onChange={(e) =>
                void updateSettings({
                  ...settings,
                  theme: e.target.value as Theme,
                })
              }
            >
              <option value="auto">Comme le système</option>
              <option value="clair">Clair</option>
              <option value="sombre">Sombre</option>
            </select>
          </label>
        </div>
      </section>

      <section className="carte" id="reglages-dossiers">
        <h2>Dossiers sur ce PC</h2>
        <FilesFolders />
      </section>

      <section className="carte" id="reglages-agenda">
        <h2>Agenda Outlook</h2>
        <OutlookAgenda />
      </section>

      <section className="carte" id="reglages-python">
        <h2>Scripts Python</h2>
        <PythonScripts />
      </section>

      <section className="carte" id="reglages-couleurs">
        <h2>
          Couleurs des notes de lecture{" "}
          <span
            className="pastille-partage"
            title="Gardé dans le dépôt : le même réglage sur le PC et le téléphone"
          >
            tous tes appareils
          </span>
        </h2>
        <p className="petit discret">
          Le sens de chaque couleur dans le lecteur et les notes ; vide = le nom
          d'origine. Chaque couleur va toujours dans la même rubrique de la
          fiche de lecture (jaune → objectif, vert → méthode, bleu → résultats,
          rose → limites, violet → pour la thèse).
        </p>
        <ColorNamesForm />
      </section>

      <section className="carte" id="reglages-recurrentes">
        <h2>
          Tâches récurrentes{" "}
          <span
            className="pastille-partage"
            title="Gardé dans le dépôt : le même réglage sur le PC et le téléphone"
          >
            tous tes appareils
          </span>
        </h2>
        <p className="petit discret">
          Ajoutées à la note du jour quand elle commence, les jours choisis.
        </p>
        <RecurringTasks />
      </section>

      <section className="carte" id="reglages-sauvegarde">
        <h2>Sauvegarde</h2>
        <Backup />
        <p className="petit discret">
          Chaque envoi est gardé dans l'historique du dépôt : « Versions » sur
          une note ou une référence pour revenir en arrière, et les{" "}
          <a href="#/a-regler">fichiers supprimés récemment</a> pour les
          remettre.
        </p>
      </section>

      <section className="carte" id="reglages-installer">
        <h2>Installer l'application</h2>
        <Install />
      </section>

      {!demo ? (
        <section className="carte" id="reglages-ancienne">
          <h2>Reprendre les données de l'ancienne appli</h2>
          <ImportPanel />
          <WorkbookImport />
        </section>
      ) : null}

      {isConfigured(settings) ? (
        <section className="carte" id="reglages-delier">
          <h2>Délier cet appareil</h2>
          <p className="discret">
            Par exemple avant de prêter ou de changer d'appareil. Tes données
            restent dans le dépôt.
          </p>
          <button className="bouton danger" onClick={() => void disconnect()}>
            Délier et effacer les données de cet appareil
          </button>
        </section>
      ) : null}

      <details className="carte">
        <summary>
          <h2>Nouveautés</h2>
        </summary>
        <ul className="liste-nouveautes">
          {NEWS.map((n) => (
            <li key={n.version}>
              <span className="discret petit">{n.version}</span>{" "}
              <strong>{n.title}</strong> — {n.detail}{" "}
              {n.href ? (
                <a href={n.href} className="petit">
                  Essayer
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      </details>

      <p className="discret petit">Carnet {__APP_VERSION__}</p>
    </div>
  );
}
