import { campaignFigures, campaignNotes, campaigns, typeOf } from "../../core/campaigns";
import { readingDashboard } from "../../core/dashboard";
import { researchCounts } from "../../core/research";
import { mediumDay, relativeDay, shortDay } from "../../core/dates";
import { manuscripts, parseProgress, parseState, progressPath, statePath, totals, writingPace } from "../../core/manuscripts";
import { deadlines } from "../../core/planning";
import { library, planning, requests } from "../../core/views";
import { useToday, useWs } from "../context";
import { ActivityCalendar } from "../components/ActivityCalendar";
import { WritingChart } from "../components/WritingChart";
import { Icon } from "../components/Icon";
import type { Tone } from "../App";
import { plural } from "../../core/text";

const fr = (n: number) => n.toLocaleString("fr-FR");
const pct = (x: number) => `${Math.round(100 * x)} %`;

function Bar({ value, max, tone }: { value: number; max: number; tone?: string }) {
  return (
    <span className={`barre-h${tone ? ` ${tone}` : ""}`}>
      <span style={{ width: `${max ? Math.min(100, (100 * value) / max) : 0}%` }} />
    </span>
  );
}

function Tile({ value, label, href, tone, family, icon, ratio }: { value: string; label: string; href?: string; tone?: string; family: Tone; icon: string; ratio?: number }) {
  const body = (
    <>
      <span className="tuile-icone" aria-hidden>
        <Icon name={icon} size={18} />
      </span>
      <span className={`tuile-valeur${tone ? ` ${tone}` : ""}`}>{value}</span>
      <span className="tuile-libelle">{label}</span>
      {ratio !== undefined ? (
        <span className="tuile-jauge" aria-hidden>
          <span style={{ width: `${Math.max(0, Math.min(1, ratio)) * 100}%` }} />
        </span>
      ) : null}
    </>
  );
  return href ? (
    <a className="tuile" href={href} data-ton={family}>
      {body}
    </a>
  ) : (
    <div className="tuile" data-ton={family}>
      {body}
    </div>
  );
}

/** Where the thesis stands: writing, reading plan, test campaigns, deadlines. */
export function DashboardPage() {
  const ws = useWs();
  const today = useToday();
  const lib = library(ws);
  const rd = readingDashboard(lib.refs, requests(ws), lib.params, today);
  const docs = manuscripts(ws).docs.map(({ projet, m }) => ({ projet, m, t: totals(m, parseState(ws.read(statePath(projet)))), analysed: parseState(ws.read(statePath(projet)))?.date ?? "" }));
  const { items } = planning(ws);
  const coming = deadlines(items, today, 90).slice(0, 6);
  const camps = campaigns(ws).campaigns;
  const research = researchCounts(ws);
  const maxHours = Math.max(rd.capacity, ...rd.months.map((m) => m.plannedHours));

  return (
    <div className="page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Tableau de bord</h1>
          <p className="discret">Où en est la thèse, d'un coup d'œil</p>
        </div>
        <span className="espace" />
        <a className="bouton petit" href="#/annee" title="L'année en quelques cartes, et sur une image">
          Ta thèse en {today.slice(5, 7) === "01" ? Number(today.slice(0, 4)) - 1 : today.slice(0, 4)}
        </a>
        <a className="bouton petit" href="#/rapport" title="Pour le comité de suivi ou le directeur, en Word">
          Rapport d'avancement
        </a>
      </header>

      {rd.nextHref ? (
        <a className="carte prochaine" href={rd.nextHref}>
          <span className="genre">Prochaine action</span>
          <strong>{rd.nextAction}</strong>
          <span className="espace" />
          <Icon name="droite" size={18} />
        </a>
      ) : (
        <section className="carte prochaine">
          <span className="genre">Prochaine action</span>
          <strong>{rd.nextAction}</strong>
        </section>
      )}

      <div className="tuiles">
        {docs.map(({ projet, m, t }) => (
          <Tile
            key={projet}
            value={t.objectif ? pct(t.mots / t.objectif) : fr(t.mots)}
            label={`${m.titre} : ${fr(t.mots)} mots${t.objectif ? ` sur ${fr(t.objectif)}` : ""}`}
            href={`#/manuscrits/${projet}`}
            family="ecriture"
            icon="manuscrit"
            ratio={t.objectif ? t.mots / t.objectif : undefined}
          />
        ))}
        <Tile value={pct(rd.rate)} label={`des lectures faites (${rd.read} sur ${rd.counted})`} href="#/lectures" family="lecture" icon="livre" ratio={rd.rate} />
        <Tile value={String(rd.late)} family="lecture" icon="alerte" label="lectures en retard sur le plan" href="#/lectures" tone={rd.late ? "attention" : undefined} />
        <Tile
          value={`${fr(rd.hoursLeftThisMonth + rd.hoursLate)} h`}
          label={`de lecture à faire ce mois-ci (capacité ${rd.capacity} h)`}
          tone={rd.overloaded ? "attention" : undefined}
          family="temps"
          icon="minuteur"
        />
        <Tile value={String(camps.filter((c) => c.statut === "en cours").length)} label="campagnes d'essais en cours" href="#/campagnes" family="essais" icon="essai" />
        {research.hypotheses ? (
          <Tile
            value={`${research.settled} / ${research.hypotheses}`}
            label={`hypothèses tranchées (${research.pieces} pièce${research.pieces > 1 ? "s" : ""} au dossier)`}
            href="#/questions"
            family="pilotage"
            icon="boussole"
            ratio={research.settled / research.hypotheses}
          />
        ) : null}
      </div>

      <section className="carte">
        <h2>Une année de travail</h2>
        <ActivityCalendar />
      </section>

      {docs.length ? (
        <section className="carte">
          <h2>Rédaction</h2>
          <ul className="lignes">
            {docs.map(({ projet, m, t, analysed }) => (
              <li key={projet}>
                <a href={`#/manuscrits/${projet}`}>{m.titre}</a>
                <Bar value={t.mots} max={t.objectif || t.mots} />
                <span className="discret petit">
                  {fr(t.mots)}
                  {t.objectif ? ` / ${fr(t.objectif)}` : ""} mots · {t.aRediger} « à rédiger » · {t.commentaires} commentaire{t.commentaires > 1 ? "s" : ""}
                  {analysed ? ` · analysé le ${mediumDay(analysed.slice(0, 10))}` : " · pas encore analysé"}
                </span>
                <WritingChart points={parseProgress(ws.read(progressPath(projet)))} title={m.titre} />
                {(() => {
                  const pace = writingPace(t, items, today);
                  return pace ? (
                    <span className="petit">
                      Pour finir d'ici le {mediumDay(pace.end)} (fin de la rédaction au planning) : <strong>{fr(pace.perDay)} mots par jour ouvré</strong> ({fr(pace.left)} mots en {fr(pace.days)}{" "}
                      jours).
                    </span>
                  ) : null;
                })()}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {lib.refs.length ? (
        <section className="carte">
          <h2>Plan de lecture</h2>
          <p className="discret petit">
            Mois en cours : {rd.currentLabel}. {rd.overloaded ? "Surcharge : reporter des « À consulter » au mois suivant." : "Dans la capacité."}
          </p>
          <table className="tableau">
            <thead>
              <tr>
                <th>Mois</th>
                <th>Lues</th>
                <th>Charge (h)</th>
                <th>État</th>
              </tr>
            </thead>
            <tbody>
              {rd.months.map((m) => (
                <tr key={m.numero} className={m.numero === rd.currentMonth ? "courant" : undefined}>
                  <td>{m.label}</td>
                  <td>{m.total ? `${m.read}/${m.total}` : <span className="discret">—</span>}</td>
                  <td>
                    {m.plannedHours ? (
                      <>
                        <Bar value={m.plannedHours} max={maxHours} tone={m.load > 1 ? "attention" : undefined} /> {fr(m.plannedHours)} h
                        {m.hoursLeft ? <span className="discret"> · {fr(m.hoursLeft)} h restantes</span> : null}
                      </>
                    ) : (
                      <span className="discret">—</span>
                    )}
                  </td>
                  <td className={m.total === 0 ? "discret" : m.status === "En retard" ? "attention" : m.status === "Terminé" ? "succes" : undefined}>{m.total === 0 ? "—" : m.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      {camps.length ? (
        <section className="carte">
          <h2>Campagnes</h2>
          <ul className="lignes">
            {camps.map((c) => {
              const last = campaignNotes(ws, c.slug)[0];
              return (
                <li key={c.slug} style={{ ["--couleur" as string]: typeOf(c.type).color }}>
                  <span>
                    <span className="pastille" aria-hidden /> <a href={`#/campagnes/${c.slug}`}>{c.titre}</a>
                  </span>
                  <span className="discret petit">
                    {c.statut} · {plural(campaignFigures(ws, c.slug).length, "figure")}
                    {last ? ` · dernière note ${relativeDay(last.date, today)}` : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {coming.length ? (
        <section className="carte">
          <h2>Échéances (3 mois)</h2>
          <ul className="lignes">
            {coming.map((d) => (
              <li key={d.item.id + d.kind}>
                <span>
                  <strong>{shortDay(d.day)}</strong> {d.kind === "fin" ? "Fin : " : "◆ "}
                  {d.item.titre}
                </span>
                <span className="discret petit">{relativeDay(d.day, today)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
