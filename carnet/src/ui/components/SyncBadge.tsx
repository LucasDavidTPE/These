import { useApp, useWs } from "../context";

function ago(ms: number): string {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.round(s / 3600)} h`;
  return `il y a ${Math.round(s / 86400)} j`;
}

/** Sync state in one word and a dot; a click syncs now. */
export function SyncBadge({ long = false }: { long?: boolean }) {
  const ws = useWs();
  const { demo } = useApp();
  const pending = ws.pending();
  let label: string;
  let tone: "ok" | "attente" | "erreur" | "neutre";
  switch (ws.state.kind) {
    case "local":
      label = demo ? "Démonstration" : pending ? `${pending} sur cet appareil` : "Sur cet appareil";
      tone = "neutre";
      break;
    case "syncing":
      label = "Synchronisation…";
      tone = "attente";
      break;
    case "offline":
      label = pending ? `Hors ligne · ${pending} en attente` : "Hors ligne";
      tone = "attente";
      break;
    case "error":
      label = ws.state.auth ? "Connexion à revoir" : "Erreur de synchro";
      tone = "erreur";
      break;
    default:
      label = pending ? `${pending} en attente` : "À jour";
      tone = pending ? "attente" : "ok";
  }
  const title = ws.state.kind === "error" || ws.state.kind === "offline" ? ws.state.message : ws.lastSync ? `Dernière synchronisation ${ago(ws.lastSync)}` : label;
  return (
    <button className={`synchro synchro-${tone}`} onClick={() => (ws.connected ? void ws.sync() : (window.location.hash = "/reglages"))} title={title}>
      <span className="point" aria-hidden />
      <span className="synchro-texte">{label}</span>
      {long && ws.lastSync && ws.state.kind === "idle" ? <span className="discret"> · {ago(ws.lastSync)}</span> : null}
    </button>
  );
}
