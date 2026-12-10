import { useEffect, useRef, useState } from "react";
import { mediumDay } from "../../core/dates";
import { minutesText } from "../../core/focus";
import { journalDays } from "../../core/views";
import { MONTHS, WEEKDAYS, yearCardSvg, yearInput, yearReview } from "../../core/yearReview";
import { downloadBlob, embeddedFontCss, svgToPng } from "../../platform/image";
import { useToday, useWs } from "../context";
import { Icon } from "../components/Icon";

const fr = (n: number) => n.toLocaleString("fr-FR");

/** A number that counts up when its card comes into view (at once if motion is reduced). */
function Count({ value, suffix = "" }: { value: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const show = (n: number) => (el.textContent = `${fr(n)}${suffix}`);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || typeof IntersectionObserver === "undefined") return void show(value);
    show(0);
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const step = (t: number) => {
        const k = Math.min(1, (t - t0) / 1100);
        show(Math.round(value * (1 - Math.pow(1 - k, 3))));
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value, suffix]);
  return (
    <span ref={ref} className="annee-nombre">
      {fr(value)}
      {suffix}
    </span>
  );
}

/** Cards fade in as they come into view. */
function useReveal() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Only the cards still below the screen wait to rise in.
    const io = new IntersectionObserver((es) => {
      for (const e of es) {
        if (!e.isIntersecting) continue;
        e.target.classList.replace("attend", "vue");
        io.unobserve(e.target);
      }
    });
    for (const el of root.querySelectorAll(".annee-carte")) {
      if (el.getBoundingClientRect().top > window.innerHeight) el.classList.add("attend");
      io.observe(el);
    }
    return () => io.disconnect();
  });
  return ref;
}

/** « Ta thèse en 2026 »: the year in a few cards, and on one image to keep. */
export function YearPage({ year: wanted }: { year?: number }) {
  const ws = useWs();
  const today = useToday();
  const current = Number(today.slice(0, 4));
  // In early January, the year to look back on is the one that just ended.
  const year = wanted ?? (today.slice(5, 7) === "01" ? current - 1 : current);
  const r = yearReview(yearInput(ws, year, today));
  const years = [...new Set(journalDays(ws).map((d) => Number(d.slice(0, 4))))].filter((y) => y <= current).sort();
  const [saving, setSaving] = useState(false);
  const ref = useReveal();

  const save = async () => {
    setSaving(true);
    try {
      const svg = yearCardSvg(r, await embeddedFontCss());
      downloadBlob(`these-${year}.png`, await svgToPng(svg, 1080, 1350));
    } finally {
      setSaving(false);
    }
  };

  const maxMonth = Math.max(1, ...r.months);
  const maxWd = Math.max(1, ...r.weekdays);
  const trials = r.byKind.essai ?? 0;
  const figures = r.byKind.figure ?? 0;
  const paragraphsN = r.byKind.paragraphe ?? 0;
  const versions = r.byKind.version ?? 0;

  return (
    <div className="page annee" ref={ref}>
      <section className="annee-carte annee-ouverture">
        <p className="accueil-salut">Carnet de thèse</p>
        <h1>Ta thèse en {year}</h1>
        {r.activeDays ? (
          <p className="annee-chapo">
            {r.firstDay ? `Depuis le ${mediumDay(r.firstDay)}` : ""}, <Count value={r.activeDays} /> jours où quelque chose a avancé. Fais défiler.
          </p>
        ) : (
          <p className="annee-chapo">Rien encore dans le carnet pour cette année : reviens dans quelques semaines.</p>
        )}
        {years.length > 1 ? (
          <nav className="annee-annees" aria-label="Autres années">
            {years.map((y) => (
              <a key={y} href={`#/annee/${y}`} className={y === year ? "actif" : ""} aria-current={y === year ? "page" : undefined}>
                {y}
              </a>
            ))}
          </nav>
        ) : null}
        <Icon name="droite" size={28} />
      </section>

      {r.activeDays ? (
        <section className="annee-carte annee-creme">
          <p className="annee-sur">Le rythme</p>
          <h2>
            <Count value={r.activeDays} /> jours de travail
          </h2>
          <div className="annee-mois" aria-label="Jours actifs par mois">
            {r.months.map((n, m) => (
              <div key={m} className={r.bestMonth?.month === m ? "meilleur" : ""} title={`${MONTHS[m]} : ${n} jour${n > 1 ? "s" : ""}`}>
                <span style={{ height: `${(n / maxMonth) * 100}%` }} />
                <small>{MONTHS[m]!.slice(0, 1).toUpperCase()}</small>
              </div>
            ))}
          </div>
          {r.bestMonth ? (
            <p>
              Ton meilleur mois : <strong>{MONTHS[r.bestMonth.month]}</strong>, avec {r.bestMonth.days} jours actifs.
            </p>
          ) : null}
        </section>
      ) : null}

      {r.streak && r.streak.days > 1 ? (
        <section className="annee-carte annee-terre">
          <p className="annee-sur">La régularité</p>
          <h2>
            <Count value={r.streak.days} /> jours d'affilée
          </h2>
          <p>
            Ta plus longue série de jours de travail, du {mediumDay(r.streak.from)} au {mediumDay(r.streak.to)} (les week-ends ne la cassent pas).
          </p>
          {r.bestWeekday !== null ? (
            <>
              <div className="annee-semaine" aria-label="Jours actifs par jour de la semaine">
                {r.weekdays.map((n, k) => (
                  <div key={k} className={r.bestWeekday === k ? "meilleur" : ""}>
                    <span style={{ width: `${(n / maxWd) * 100}%` }} />
                    <small>{WEEKDAYS[k]}</small>
                  </div>
                ))}
              </div>
              <p>
                Ton jour : <strong>le {WEEKDAYS[r.bestWeekday]}</strong>.
              </p>
            </>
          ) : null}
        </section>
      ) : null}

      {r.focusMinutes ? (
        <section className="annee-carte annee-nuit">
          <p className="annee-sur">La concentration</p>
          <h2>
            <Count value={Math.round(r.focusMinutes / 60)} suffix=" h" /> sans interruption
          </h2>
          <p>
            En {r.focusSessions} sessions, soit {minutesText(Math.round(r.focusMinutes / Math.max(1, r.focusSessions)))} en moyenne.
          </p>
          {r.topics.length ? (
            <ol className="annee-podium">
              {r.topics.map((t) => (
                <li key={t.sujet}>
                  <span>{t.sujet}</span> <strong>{minutesText(t.minutes)}</strong>
                </li>
              ))}
            </ol>
          ) : null}
        </section>
      ) : null}

      {r.readings.length || r.annotations ? (
        <section className="annee-carte annee-sauge">
          <p className="annee-sur">Les lectures</p>
          <h2>
            <Count value={r.readings.length} /> article{r.readings.length > 1 ? "s" : ""} lu{r.readings.length > 1 ? "s" : ""}
          </h2>
          {r.readings.length ? (
            <ul className="annee-titres">
              {r.readings.slice(0, 12).map((x) => (
                <li key={`${x.day}-${x.title}`}>{x.title}</li>
              ))}
              {r.readings.length > 12 ? <li>et {r.readings.length - 12} autres</li> : null}
            </ul>
          ) : null}
          {r.annotations ? (
            <p>
              <strong>{fr(r.annotations)}</strong> passages surlignés ou annotés
              {r.mostAnnotated ? (
                <>
                  , dont {r.mostAnnotated.count} dans <strong>{r.mostAnnotated.title}</strong>, ta lecture la plus annotée
                </>
              ) : null}
              .
            </p>
          ) : null}
        </section>
      ) : null}

      {r.words || paragraphsN || versions ? (
        <section className="annee-carte annee-ocre">
          <p className="annee-sur">L'écriture</p>
          {r.words ? (
            <h2>
              <Count value={r.words} /> mots écrits
            </h2>
          ) : (
            <h2>
              <Count value={paragraphsN + versions} /> pas vers le manuscrit
            </h2>
          )}
          {r.wordsTop ? (
            <p>
              Surtout dans <strong>{r.wordsTop.title}</strong> (+{fr(r.wordsTop.words)} mots).
            </p>
          ) : null}
          {paragraphsN || versions ? (
            <p>
              {paragraphsN ? `${paragraphsN} paragraphe${paragraphsN > 1 ? "s" : ""} d'état de l'art` : ""}
              {paragraphsN && versions ? " et " : ""}
              {versions ? `${versions} version${versions > 1 ? "s" : ""} de manuscrit` : ""}.
            </p>
          ) : null}
        </section>
      ) : null}

      {trials || figures ? (
        <section className="annee-carte annee-prune">
          <p className="annee-sur">Le laboratoire</p>
          <h2>
            <Count value={trials + figures} /> traces d'essais
          </h2>
          <p>
            {trials ? `${trials} note${trials > 1 ? "s" : ""} de carnet de bord` : ""}
            {trials && figures ? " et " : ""}
            {figures ? `${figures} figure${figures > 1 ? "s" : ""}` : ""}.
          </p>
        </section>
      ) : null}

      {r.milestones.length ? (
        <section className="annee-carte annee-creme">
          <p className="annee-sur">Les jalons</p>
          <h2>
            <Count value={r.milestones.length} /> étape{r.milestones.length > 1 ? "s" : ""} franchie{r.milestones.length > 1 ? "s" : ""}
          </h2>
          <ol className="annee-jalons">
            {r.milestones.map((m) => (
              <li key={`${m.day}-${m.title}`}>
                <span>{mediumDay(m.day)}</span> {m.title}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {r.activeDays ? (
        <section className="annee-carte annee-fin">
          <p className="annee-sur">À garder</p>
          <h2>Ton année sur une image</h2>
          <p>Pour la montrer, l'envoyer, ou la retrouver dans un an.</p>
          <div className="actions gauche">
            <button className="bouton principal grand" onClick={() => void save()} disabled={saving}>
              {saving ? "Préparation…" : "Télécharger l'image"}
            </button>
            <a className="bouton grand" href="#/tableau">
              Tableau de bord
            </a>
          </div>
        </section>
      ) : null}
    </div>
  );
}
