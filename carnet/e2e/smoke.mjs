/**
 * Browser smoke test of the built site, in demonstration mode (`npm run build && npm run test:e2e`).
 * Every page opens without a console error on a phone and on a PC, and the everyday actions work:
 * tick a task, capture, plan an appointment, mark a reading as read, keep the weekly review.
 * Every page passes the WCAG 2 A/AA checks of axe-core (contrast in both themes, names, roles).
 */
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium, devices } from "playwright";

const PORT = 4179;
const BASE = `http://localhost:${PORT}/?demo`;
const PAGES = ["#/", "#/semaine", "#/frise", "#/tableau", "#/lectures", "#/lectures/BIB-003", "#/etat-de-l-art", "#/demandes", "#/pistes", "#/zotero", "#/campagnes", "#/campagnes/serie-a", "#/manuscrits", "#/manuscrits/these", "#/echeances", "#/bilan", "#/journal", "#/boite", "#/recherche?q=essai", "#/reglages", "#/a-regler", "#/plus"];

const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");

const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort", "--bypass-lock"], { stdio: "ignore", detached: true });
const failures = [];
const fail = (m) => failures.push(m);

async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://localhost:${PORT}/`)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("le serveur de prévisualisation ne répond pas");
}

try {
  await waitForServer();
  const browser = await chromium.launch();
  for (const [name, opts] of [
    ["téléphone (sombre)", { ...devices["iPhone 13"], colorScheme: "dark" }],
    ["PC", { viewport: { width: 1366, height: 860 } }],
  ]) {
    const ctx = await browser.newContext({ ...opts, locale: "fr-FR", timezoneId: "Europe/Paris" });
    const page = await ctx.newPage();
    let where = "";
    page.on("pageerror", (e) => fail(`${name} ${where} : ${e.message}`));
    page.on("console", (m) => m.type() === "error" && fail(`${name} ${where} : ${m.text()}`));
    for (const hash of PAGES) {
      where = hash;
      await page.goto(BASE + hash);
      await page.reload();
      // Lazy pages (manuscripts) take a moment to load.
      const shown = await page.waitForSelector("main .page", { timeout: 8000 }).catch(() => null);
      if (!shown) fail(`${name} ${hash} : page vide`);
      await page.waitForTimeout(150);
      await page.evaluate(AXE);
      const violations = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => `${v.id} (${v.nodes.length}) : ${v.nodes[0]?.target.join(" ")}`));
      for (const v of violations) fail(`${name} ${hash} : accessibilité ${v}`);
    }

    // Everyday actions (once, on the PC).
    if (name === "PC") {
      where = "actions";
      await page.goto(BASE + "#/");
      await page.reload();
      await page.waitForTimeout(300);
      await page.locator(".tache input[type=checkbox]").first().check();
      await page.fill('input[aria-label="Nouvelle tâche"]', "Tâche ajoutée par le test");
      await page.click(".ajout >> text=Ajouter");
      if (!(await page.isVisible("text=Tâche ajoutée par le test"))) fail("ajout de tâche");

      await page.click(".capturer");
      await page.fill('textarea[aria-label="Texte de la capture"]', "Capture du test");
      await page.click(".feuille >> text=Enregistrer");
      await page.goto(BASE + "#/boite");
      await page.waitForTimeout(200);
      if (!(await page.isVisible("text=Capture du test"))) fail("capture");

      await page.goto(BASE + "#/semaine");
      await page.waitForTimeout(200);
      await page.click("text=+ Ajouter");
      await page.fill(".feuille input >> nth=0", "Rendez-vous du test");
      await page.click(".feuille >> text=Rendez-vous");
      await page.click(".feuille >> text=Enregistrer");
      await page.waitForTimeout(200);
      if (!(await page.isVisible("text=Rendez-vous du test"))) fail("rendez-vous");

      await page.goto(BASE + "#/lectures/BIB-003");
      await page.waitForTimeout(200);
      await page.click("text=Imprimer la fiche");
      await page.waitForSelector(".impression .imp-page svg path", { timeout: 5000 }).catch(() => null);
      if ((await page.locator(".impression .imp-page svg path").count()) !== 1) fail("fiche à imprimer");
      await page.click(".imp-outils >> text=Fermer");
      if (await page.isVisible(".impression")) fail("aperçu de la fiche fermé");
      await page.click(".segments >> text=Lu");
      await page.keyboard.press("Control+k");
      await page.keyboard.type("frise");
      await page.keyboard.press("Enter");
      await page.waitForTimeout(300);
      if (!(await page.evaluate(() => location.hash)).startsWith("#/frise")) fail("palette Ctrl+K");
      await page.goto(BASE + "#/etat-de-l-art");
      await page.waitForTimeout(200);
      const [docx] = await Promise.all([page.waitForEvent("download", { timeout: 5000 }), page.click("text=Tout en Word")]);
      if (!docx.suggestedFilename().endsWith(".docx")) fail("état de l'art en Word");
      await page.goto(BASE + "#/bilan");
      await page.waitForTimeout(300);
      if (!(await page.isVisible("text=Dubois et al. (2021)"))) fail("lecture dans le bilan");
      await page.click("text=Garder dans le carnet");
      await page.waitForTimeout(200);
      if (!(await page.isVisible("text=Gardé ✓"))) fail("bilan gardé");
    }
    await ctx.close();
  }

  // Offline: once installed, pages never opened (their code loaded on demand) still work.
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => fail(`hors connexion : ${e}`));
    await page.goto(BASE + "#/");
    await page.waitForSelector("main .page");
    const cached = await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      for (let i = 0; i < 50; i++) {
        const keys = await caches.keys();
        const n = keys.length ? (await (await caches.open(keys[0])).keys()).length : 0;
        if (n >= 10) return n;
        await new Promise((r) => setTimeout(r, 200));
      }
      return 0;
    });
    if (!cached) fail("le service worker n'a rien mis en cache");
    await ctx.setOffline(true);
    await page.reload();
    if (!(await page.waitForSelector("main .page", { timeout: 8000 }).catch(() => null))) fail("rechargement hors connexion");
    await page.goto(BASE + "#/manuscrits/these");
    if (!(await page.waitForSelector("main .page h1", { timeout: 8000 }).catch(() => null))) fail("page chargée à la demande, hors connexion");
    await ctx.close();
  }
  await browser.close();
} catch (e) {
  fail(String(e));
} finally {
  try {
    process.kill(-server.pid); // the whole group: npx and the vite it started
  } catch {
    // already stopped
  }
}

if (failures.length) {
  console.error(`✗ ${failures.length} problème(s) :\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(`✓ ${PAGES.length} pages × 2 appareils (thèmes clair et sombre, accessibilité WCAG AA), les actions du quotidien et le hors connexion, sans erreur`);
