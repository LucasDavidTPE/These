/**
 * Browser smoke test of the built site, in demonstration mode (`npm run build && npm run test:e2e`).
 * Every page opens without a console error on a phone and on a PC, and the everyday actions work:
 * tick a task, capture, plan an appointment, mark a reading as read, highlight a PDF passage and
 * find it among the reading notes, keep the weekly review.
 * Every page passes the WCAG 2 A/AA checks of axe-core (contrast in both themes, names, roles).
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium, devices } from "playwright";
import { FakeGitHub } from "./fake-github.mjs";
import { strFromU8, unzipSync } from "fflate";

const PORT = Number(process.env.E2E_PORT) || 4179;
const BASE = `http://localhost:${PORT}/?demo`;
const PAGES = [
  "#/",
  "#/semaine",
  "#/frise",
  "#/tableau",
  "#/rapport",
  "#/lectures",
  "#/lectures/BIB-003",
  "#/lire/BIB-001",
  "#/lire/BIB-002",
  "#/lire/BIB-005",
  "#/notes",
  "#/notes?vue=tableau",
  "#/notes?vue=trier",
  "#/notes?vue=carte",
  "#/import-pdf",
  "#/confronter",
  "#/confronter?etiquette=protocole",
  "#/confronter?comparaison=CMP-001",
  "#/plan",
  "#/etat-de-l-art",
  "#/demandes",
  "#/pistes",
  "#/zotero",
  "#/campagnes",
  "#/campagnes/serie-a",
  "#/campagnes/tsrst-serie-b",
  "#/python",
  "#/python/aide",
  "#/manuscrits",
  "#/manuscrits/these",
  "#/echeances",
  "#/concentration",
  "#/soir",
  "#/annee",
  "#/lexique",
  "#/questions",
  "#/questions/HYP-001",
  "#/bilan",
  "#/journal",
  "#/boite",
  "#/recherche?q=essai",
  "#/reglages",
  "#/a-regler",
  "#/plus",
];

const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");

const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort", "--bypass-lock"], { stdio: "ignore", detached: true });
const failures = [];
const fail = (m) => failures.push(m);

/** A PDF with a highlight and a sticky note, as Acrobat leaves them. */
function annotatedPdf() {
  const stream = "BT /F1 12 Tf 60 700 Td (The modulus drops) Tj 0 -20 Td (at high temperature) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> /Annots [6 0 R 7 0 R] >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Annot /Subtype /Highlight /Rect [58 696 170 714] /QuadPoints [58 714 170 714 58 698 170 698] /C [1 1 0] /Contents (Key result) /F 4 >>",
    "<< /Type /Annot /Subtype /Text /Rect [500 600 520 620] /Contents (Check the units) /F 4 >>",
  ];
  let s = "%PDF-1.4\n";
  const pos = [];
  objects.forEach((o, i) => {
    pos.push(s.length);
    s += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const x = s.length;
  s += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${pos.map((q) => `${String(q).padStart(10, "0")} 00000 n \n`).join("")}`;
  return new TextEncoder().encode(s + `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`);
}

/** A PDF as an article prints it: the title in large type, the authors, a DOI; useless properties. */
function articlePdf() {
  const lines = [
    [18, 740, "Rutting of asphalt layers under heavy aircraft"],
    [11, 712, "Jane Smith and Karl Lee"],
    [8, 690, "Received 3 March 2010; published 2011. https://doi.org/10.1234/rut.2010.5"],
  ];
  const stream = lines.map(([size, y, t]) => `BT /F1 ${size} Tf 60 ${y} Td (${t}) Tj ET`).join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Title (Microsoft Word - rut_final.docx) /Author (admin) >>",
  ];
  let s = "%PDF-1.4\n";
  const pos = [];
  objects.forEach((o, i) => {
    pos.push(s.length);
    s += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const x = s.length;
  s += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${pos.map((q) => `${String(q).padStart(10, "0")} 00000 n \n`).join("")}`;
  return new TextEncoder().encode(s + `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${x}\n%%EOF\n`);
}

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
    // The phone was used before: « Quoi de neuf » shows on Today (and is audited with the rest).
    if (name.startsWith("téléphone")) await ctx.addInitScript(() => localStorage.getItem("carnet.reglages") || localStorage.setItem("carnet.reglages", JSON.stringify({ device: "TEL" })));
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
      if (hash === "#/" && name.startsWith("téléphone") && !(await page.isVisible(".nouveautes"))) fail(`${name} : « Quoi de neuf » absent`);
      await page.waitForTimeout(150);
      await page.evaluate(AXE);
      const violations = await page.evaluate(async () =>
        (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => `${v.id} (${v.nodes.length}) : ${v.nodes[0]?.target.join(" ")}`),
      );
      for (const v of violations) fail(`${name} ${hash} : accessibilité ${v}`);
    }

    // On the phone: the highlighter, a finger run over a line of the demo PDF.
    if (name.startsWith("téléphone")) {
      where = "surligneur";
      await page.goto(BASE + "#/lire/BIB-001");
      await page.waitForSelector('.pdf-page[data-page="1"] .textLayer span', { timeout: 15000 });
      await page.click('.lecteur-barre button:has-text("Surligneur")').catch(() => fail("téléphone : outil Surligneur absent"));
      const line = page.locator('.pdf-page[data-page="1"] .textLayer span', { hasText: "Engineers need a description" }).first();
      await line.scrollIntoViewIfNeeded();
      const bb = await line.boundingBox();
      await page.mouse.move(bb.x + 4, bb.y + bb.height / 2);
      await page.mouse.down();
      for (let i = 1; i <= 6; i++) await page.mouse.move(bb.x + 4 + (i * bb.width * 0.4) / 6, bb.y + bb.height / 2);
      await page.mouse.up();
      await page.waitForSelector(".selection-barre", { timeout: 3000 }).catch(() => fail("téléphone : surligneur sans barre de couleurs"));
      const picked = await page.evaluate(() => getSelection().toString());
      if (picked !== "frequency. Engineers need a description that is") fail(`téléphone : surligneur, sélection ${JSON.stringify(picked)}`);
      await page.click('.selection-barre [aria-label^="Surligner : Résultat"]');
      await page.waitForTimeout(300);
      if (!(await page.isVisible('.lecteur-barre button:has-text("Notes 8")'))) fail("téléphone : surligneur, note non créée");
      // The writing plan on a phone: the notes in a sheet opened from the section.
      await page.goto(BASE + "#/plan");
      await page.click(".plan-section.courante .plan-ajouter-notes");
      await page.waitForSelector('[role="dialog"] .plan-note');
      const before = await page.locator('[role="dialog"] .plan-note').count();
      await page.locator('[role="dialog"] .plan-note button').first().click();
      await page.waitForTimeout(200);
      if ((await page.locator('[role="dialog"] .plan-note').count()) !== before - 1) fail("téléphone : plan, note rangée depuis la feuille");
      await page.keyboard.press("Escape");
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

      // Shared from another app (Android « Partager »): the capture opens pre-filled.
      await page.goto(BASE + "&titre=Partage%20du%20test&lien=https%3A%2F%2Fdoi.org%2F10.1%2Fx#/");
      await page.waitForSelector('textarea[aria-label="Texte de la capture"]');
      if ((await page.inputValue('textarea[aria-label="Texte de la capture"]')) !== "Partage du test\nhttps://doi.org/10.1/x") fail("partage : capture pré-remplie");
      await page.click(".feuille >> text=Enregistrer");
      // … and becomes a reference from the inbox.
      await page.goto(BASE + "#/boite");
      await page.click("li:has-text('Partage du test') >> text=→ Référence");
      if ((await page.inputValue(".feuille input >> nth=0")) !== "Partage du test") fail("capture → référence : titre");
      await page.click(".feuille >> text=Créer");
      await page.waitForTimeout(300);
      if (await page.isVisible("text=Partage du test")) fail("capture → référence : capture non retirée");

      await page.goto(BASE + "#/semaine");
      await page.waitForTimeout(200);
      await page.click(".vue-semaine >> text=Agenda");
      await page.click("text=+ Ajouter");
      await page.fill(".feuille input >> nth=0", "Rendez-vous du test");
      await page.click(".feuille >> text=Rendez-vous");
      await page.click(".feuille >> text=Enregistrer");
      await page.waitForTimeout(200);
      if (!(await page.isVisible("text=Rendez-vous du test"))) fail("rendez-vous");
      // Dragged to the next day (PC).
      {
        const card = page.locator(".rdv", { hasText: "Rendez-vous du test" });
        const from = await card.evaluate((el) => [...el.closest(".semaine").children].indexOf(el.closest(".jour")));
        const next = page.locator(".semaine > .jour").nth(from === 6 ? 5 : from + 1);
        await card.dragTo(next);
        await page.waitForTimeout(300);
        const after = await page.locator(".rdv", { hasText: "Rendez-vous du test" }).evaluate((el) => [...el.closest(".semaine").children].indexOf(el.closest(".jour")));
        if (after !== (from === 6 ? 5 : from + 1)) fail(`semaine : glisser un rendez-vous (${from} → ${after})`);
      }

      // Minutes of the appointment just created: its actions go to today's tasks.
      await page.click("text=Rendez-vous du test");
      await page.fill(".feuille textarea", "Point rapide.\n→ Action issue de la réunion du test");
      await page.click(".feuille >> text=/Ajouter 1 action/");
      await page.waitForTimeout(200);
      await page.keyboard.press("Escape");
      await page.goto(BASE + "#/");
      await page.waitForTimeout(200);
      if (!(await page.isVisible("text=/Action issue de la réunion du test — réunion du/"))) fail("compte rendu : action dans les tâches");
      if (!(await page.isVisible(".a-relire >> text=/Few studies compare both scales|Specimens were cored/"))) fail("aujourd'hui : une note à relire");

      // Before Dubois is marked as read below: proposed for the first section of the plan.
      await page.goto(BASE + "#/plan");
      await page.waitForSelector(".plan-section");
      if (!(await page.isVisible(".plan-section.courante .plan-a-lire >> text=Dubois"))) fail("plan : à lire pour la partie");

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
      // Reading the demonstration PDF: a passage selected, highlighted « Limite », found in the notes.
      await page.goto(BASE + "#/lire/BIB-001");
      await page.waitForSelector('.pdf-page[data-page="1"] .textLayer span', { timeout: 15000 });
      const picked = await page.evaluate(() => {
        const span = [...document.querySelectorAll('.pdf-page[data-page="1"] .textLayer span')].find((x) => x.textContent.includes("Engineers need a description"));
        if (!span) return false;
        const text = span.firstChild;
        const at = text.textContent.indexOf("Engineers need a description");
        const r = document.createRange();
        r.setStart(text, at);
        r.setEnd(text, at + "Engineers need a description".length);
        getSelection().removeAllRanges();
        getSelection().addRange(r);
        return true;
      });
      if (!picked) fail("lecteur : texte du PDF introuvable");
      await page.waitForSelector(".selection-barre", { timeout: 3000 }).catch(() => fail("lecteur : barre de surlignage absente"));
      await page.click('.selection-barre [aria-label="Surligner : Limite, critique"]').catch(() => null);
      await page.waitForSelector(".annotation.choisi textarea", { timeout: 3000 }).catch(() => fail("lecteur : note créée et ouverte"));
      await page.fill(".annotation.choisi textarea", "Pas assez précis pour le dimensionnement.");
      await page.fill(".annotation.choisi input", "dimensionnement");
      await page.keyboard.press("Enter");
      if ((await page.locator(".surligne").count()) < 6) fail("lecteur : surlignage affiché");
      // Shortcuts stay quiet while writing: n, digits, j, ?, / and the arrows go into the note.
      const pageBefore = await page.inputValue(".lecteur-pages-num input");
      await page.click(".annotation.choisi textarea");
      await page.keyboard.press("End");
      await page.keyboard.type(" n1j?/");
      await page.keyboard.press("ArrowLeft");
      if (!(await page.inputValue(".annotation.choisi textarea")).endsWith(" n1j?/")) fail("raccourcis : la note reçoit ce qui est tapé");
      if (await page.isVisible('[role="dialog"] >> text=Raccourcis du lecteur')) fail("raccourcis : « ? » en écrivant");
      if (await page.isVisible(".lecteur-chercher input")) fail("raccourcis : « / » en écrivant");
      if ((await page.inputValue(".lecteur-pages-num input")) !== pageBefore) fail("raccourcis : flèche en écrivant");
      // The arrows on the colour of a note change the colour, not the page.
      await page.focus('.annotation.choisi [role="radio"][aria-checked="true"]');
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowLeft");
      if ((await page.inputValue(".lecteur-pages-num input")) !== pageBefore) fail("raccourcis : flèche sur la couleur d'une note");
      await page.goto(BASE + "#/notes");
      await page.waitForSelector(".notes-groupe");
      await page.click('.puce-filtre:has-text("#dimensionnement")').catch(() => fail("notes : étiquette nouvelle"));
      await page.waitForTimeout(150);
      if ((await page.locator(".notes-page .annotation").count()) !== 1 || !(await page.isVisible("text=Engineers need a description"))) fail("notes : filtre par étiquette");
      if (!(await page.isVisible("text=Pas assez précis pour le dimensionnement."))) fail("notes : commentaire enregistré");
      await page.click('button:has-text("Remplir la fiche de lecture")');
      await page.goto(BASE + "#/notes?vue=tableau");
      await page.waitForSelector(".matrice");
      const cell = page.locator("tr:has-text('Martin et al.') .case-matrice").first();
      const n = Number(await cell.textContent());
      await cell.click();
      await page.waitForTimeout(150);
      if ((await page.locator(".notes-page .annotation").count()) !== n) fail("tableau : une case ouvre ses notes");
      // The outline of the PDF, and back on the reference: « Reprendre » where reading stopped.
      await page.goto(BASE + "#/lire/BIB-001");
      await page.waitForSelector('.lecteur-barre button:has-text("Plan")', { timeout: 15000 }).catch(() => fail("lecteur : sommaire du PDF"));
      await page.click('.lecteur-barre button:has-text("Plan")');
      await page.click(".sommaire-pdf >> text=5. Discussion");
      await page.waitForTimeout(600);
      if ((await page.inputValue(".lecteur-pages-num input")) !== "2") fail("lecteur : le sommaire mène à la page");
      await page.click('.vignette[aria-label^="Page 1"]');
      await page.waitForTimeout(600);
      if ((await page.inputValue(".lecteur-pages-num input")) !== "1") fail("lecteur : une miniature mène à sa page");
      await page.click('.vignette[aria-label^="Page 2"]');
      await page.waitForTimeout(600);
      await page.keyboard.press("?");
      if (!(await page.isVisible('[role="dialog"] >> text=Raccourcis du lecteur'))) fail("lecteur : aide des raccourcis");
      await page.keyboard.press("Escape");
      await page.keyboard.press("Control+f");
      await page.waitForSelector(".lecteur-chercher input", { timeout: 2000 }).catch(() => fail("lecteur : Ctrl+F ouvre la barre de recherche"));
      // The find bar: hits highlighted on the pages, « n / N », next with Enter, the list, Escape closes.
      await page.keyboard.type("phase angle");
      // From page 2 (where reading is), the first hit from that page on: « 4 / 4 » here.
      const compte = await page.waitForSelector(".lecteur-chercher-compte >> text=/^\\d+ \\/ 4$/", { timeout: 8000 }).catch(() => null);
      if (!compte) fail(`lecteur : compte des résultats (${await page.textContent(".lecteur-chercher-compte")})`);
      const k = parseInt((await page.textContent(".lecteur-chercher-compte")) ?? "0");
      if (!(await page.waitForSelector(".trouve.courant", { timeout: 4000 }).catch(() => null))) fail("lecteur : résultat courant surligné dans la page");
      if ((await page.locator(".trouve").count()) < 2) fail("lecteur : tous les résultats surlignés");
      await page.keyboard.press("Enter");
      if ((await page.textContent(".lecteur-chercher-compte")) !== `${(k % 4) + 1} / 4`) fail("lecteur : Entrée passe au résultat suivant");
      await page.keyboard.press("Shift+Enter");
      if ((await page.textContent(".lecteur-chercher-compte")) !== `${k} / 4`) fail("lecteur : Maj+Entrée revient au précédent");
      await page.click('.lecteur-chercher button:has-text("Liste")');
      if ((await page.locator(".resultats-pdf li").count()) < 2) fail("lecteur : liste des passages trouvés");
      await page.fill(".lecteur-chercher input", "zzzintrouvable");
      if (!(await page.waitForSelector(".lecteur-chercher-compte >> text=Aucun résultat", { timeout: 4000 }).catch(() => null))) fail("lecteur : aucun résultat");
      await page.press(".lecteur-chercher input", "Escape");
      if ((await page.isVisible(".lecteur-chercher")) || (await page.locator(".trouve").count())) fail("lecteur : Échap ferme la recherche et ses surlignages");
      // Escape while writing a capture keeps the text; a second Escape closes.
      await page.goto(BASE + "#/");
      await page.waitForSelector("main .page h1");
      await page.keyboard.press("n");
      await page.waitForSelector('[aria-label="Texte de la capture"]');
      await page.keyboard.type("Idée à garder");
      await page.keyboard.press("Escape");
      if (!(await page.isVisible('[aria-label="Texte de la capture"]'))) fail("capture : Échap en écrivant ferme et perd le texte");
      await page.keyboard.press("Escape");
      if (await page.isVisible('[aria-label="Texte de la capture"]')) fail("capture : un second Échap ferme");
      await page.goto(BASE + "#/lectures/BIB-001");
      await page.waitForTimeout(200);
      if (!(await page.isVisible(".notes-ref >> text=Reprendre p. 2 / 2"))) fail("référence : reprendre la lecture");
      if (!(await page.isVisible(".proches >> text=Martin et al. (2019)"))) fail("référence : proches par les notes");
      // Words searched in the full text of the PDFs of the device, then opened in the reader.
      await page.goto(BASE + "#/recherche?q=phase%20angle");
      await page.click("text=/dans le texte des \\d+ PDF de cet appareil/").catch(() => fail("recherche : texte des PDF non proposé"));
      await page.waitForSelector(".pdf-resultat", { timeout: 15000 }).catch(() => fail("recherche : texte des PDF"));
      await page.click(".pdf-extrait >> nth=0");
      await page.waitForSelector(".lecteur-chercher input", { timeout: 15000 }).catch(() => null);
      const found4 = await page.waitForSelector(".lecteur-chercher-compte >> text=/ \\/ 4$/", { timeout: 15000 }).catch(() => null);
      if ((await page.inputValue(".lecteur-chercher input").catch(() => "")) !== "phase angle" || !found4) fail("recherche : le PDF s'ouvre avec la recherche");
      // The colours renamed in the settings: the new name everywhere.
      await page.goto(BASE + "#/reglages");
      await page.fill('[aria-label^="Nom de la couleur jaune"]', "Définition");
      await page.keyboard.press("Enter");
      await page.waitForTimeout(200);
      await page.goto(BASE + "#/notes");
      await page.waitForSelector(".notes-filtres");
      if (!(await page.isVisible('.notes-filtres .puce-filtre:has-text("Définition")'))) fail("couleurs renommées dans les notes");
      await page.goto(BASE + "#/reglages");
      await page.fill('[aria-label^="Nom de la couleur jaune"]', "");
      await page.keyboard.press("Enter");
      await page.waitForTimeout(200);
      await page.goto(BASE + "#/notes?vue=tableau&cases=extraits");
      await page.waitForSelector(".extraits-case");
      if (!(await page.isVisible(".matrice >> text=Few studies compare both scales"))) fail("grille : extraits dans les cases");
      const [csv] = await Promise.all([page.waitForEvent("download", { timeout: 5000 }), page.click(".notes-exports >> text=Excel")]);
      if (!csv.suggestedFilename().endsWith(".csv")) fail("grille : export Excel");
      // The reading list in another order: the most annotated first.
      await page.goto(BASE + "#/lectures?etagere=toutes");
      await page.selectOption('[aria-label="Ordre de la liste"]', "notes");
      if (!(await page.locator(".liste .liste-titre").first().textContent())?.includes("Martin")) fail("lectures : les plus annotées d'abord");
      await page.selectOption('[aria-label="Ordre de la liste"]', "priorite");
      // The reference says where its notes are in the plan.
      await page.goto(BASE + "#/lectures/BIB-001");
      await page.waitForSelector(".dans-le-plan");
      if (!(await page.isVisible(".dans-le-plan >> text=1.1 Le modèle 2S2P1D"))) fail("référence : place dans le plan");
      // From the reader, a note put in the plan (the notes already there say where).
      await page.goto(BASE + "#/lire/BIB-001");
      await page.waitForSelector(".annotation");
      if (!(await page.isVisible('.annotation .dans-plan:has-text("plan 1.1")'))) fail("lecteur : notes déjà dans le plan");
      await page.goto(BASE + "#/lire/BIB-001?note=demo0003");
      await page.reload();
      await page.waitForSelector(".choix-plan");
      await page.selectOption(".annotation.choisi .choix-plan", "s4");
      await page.waitForTimeout(200);
      if (!(await page.locator(".annotation.choisi .choix-plan option").first().textContent())?.includes("Plan : 2")) fail("lecteur : note rangée dans le plan");
      // The writing plan: a note put in a section, a section moved, the skeleton in Word.
      await page.goto(BASE + "#/plan");
      await page.waitForSelector(".plan-section");
      const inFirst = await page.locator(".plan-section").first().locator(".plan-note").count();
      await page.locator(".plan-reserve.cote .plan-note button").first().click();
      await page.waitForTimeout(200);
      if ((await page.locator(".plan-section").first().locator(".plan-note").count()) !== inFirst + 1) fail("plan : note rangée");
      // Dragged from the panel onto a section (PC).
      const lastBefore = await page.locator('[aria-label="2 Du laboratoire à la structure"] .plan-note').count();
      await page.locator(".plan-reserve.cote .plan-note").first().dragTo(page.locator('[aria-label="2 Du laboratoire à la structure"]'));
      await page.waitForTimeout(200);
      if ((await page.locator('[aria-label="2 Du laboratoire à la structure"] .plan-note').count()) !== lastBefore + 1) fail("plan : note glissée dans une partie");
      await page.click('[aria-label="1.2 Les limites des essais"] >> [aria-label="Monter la partie"]');
      await page.waitForTimeout(200);
      if (!(await page.isVisible('[aria-label="1.1 Les limites des essais"]'))) fail("plan : partie déplacée");
      const [planDocx] = await Promise.all([page.waitForEvent("download", { timeout: 5000 }), page.click(".plan-page .page-tete >> text=Word")]);
      if (!planDocx.suggestedFilename().endsWith(".docx")) fail("plan : Word");
      // A view kept under a name, found again in one click.
      await page.goto(BASE + "#/notes");
      await page.waitForSelector(".notes-filtres");
      await page.click('.notes-filtres .puce-filtre:has-text("#calage")');
      await page.click("text=+ Garder cette vue");
      await page.fill('[aria-label="Nom de la vue"]', "Calage");
      await page.keyboard.press("Enter");
      await page.waitForTimeout(200);
      await page.goto(BASE + "#/notes");
      await page.waitForSelector(".vue-notes");
      await page.click('.vue-notes a:has-text("Calage")');
      await page.waitForTimeout(300);
      if (!(await page.isVisible('.puce-filtre.actif:has-text("#calage")')) || !(await page.isVisible('.vue-notes.actif:has-text("Calage")'))) fail("notes : vue gardée");
      // The map of the tags: a tag clicked shows its notes.
      await page.goto(BASE + "#/notes?vue=carte");
      await page.waitForSelector(".noeud-etiquette");
      await page.click('.noeud-etiquette[aria-label^="#calage"]');
      await page.waitForSelector(".notes-groupe");
      if (!(await page.isVisible('.puce-filtre.actif:has-text("#calage")'))) fail("carte : étiquette choisie");
      // Sorting the notes one by one: key 1 puts the first tag offered, Enter goes to the next.
      await page.goto(BASE + "#/notes?vue=trier");
      await page.waitForSelector(".triage");
      if (!(await page.isVisible(".triage >> text=1 / 2"))) fail("trier : les notes sans étiquette");
      const first = (await page.locator(".triage-choix .puce-filtre").first().textContent())?.replace(/^\d\s*#/, "").trim();
      await page.keyboard.press("1");
      await page.waitForTimeout(200);
      if (!(await page.isVisible(".triage >> text=1 étiquetée"))) fail("trier : touche 1");
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
      await page.waitForSelector(".triage-fin");
      await page.click(".triage-fin >> text=Voir le tableau");
      await page.waitForSelector(".matrice");
      if (!first || !(await page.isVisible(`.matrice th >> text=${first}`))) fail("trier : étiquette dans le tableau");
      await page.goto(BASE + "#/lectures/BIB-001");
      await page.waitForTimeout(200);
      await page.click("summary:has-text('Fiche de lecture')");
      if (!(await page.locator(".formulaire textarea").evaluateAll((ts) => ts.some((t) => t.value.includes("« Engineers need a description » (p. 1) — Pas assez précis")))))
        fail("notes : fiche remplie par couleur");
      // A PDF chosen on the device, with notes made in another program: taken over in one click.
      await page.goto(BASE + "#/lire/BIB-004");
      await page.waitForSelector(".lecteur-ouvrir");
      await page.setInputFiles('.lecteur-ouvrir input[type="file"]', { name: "Garcia2018.pdf", mimeType: "application/pdf", buffer: Buffer.from(annotatedPdf()) });
      await page.waitForSelector(".lecteur-import", { timeout: 10000 }).catch(() => fail("lecteur : notes d'un autre logiciel non proposées"));
      await page.click(".lecteur-import >> text=Les reprendre").catch(() => null);
      await page.waitForTimeout(300);
      if ((await page.locator(".lecteur-panneau .annotation").count()) !== 2) fail("lecteur : notes reprises du PDF");
      if (!(await page.isVisible(".lecteur-panneau >> text=The modulus drops"))) fail("lecteur : texte surligné repris");
      if (await page.isVisible(".lecteur-import")) fail("lecteur : proposition encore affichée après reprise");
      await page.goto(BASE + "#/etat-de-l-art");
      await page.waitForTimeout(200);
      const [docx] = await Promise.all([page.waitForEvent("download", { timeout: 5000 }), page.click("text=Tout en Word")]);
      if (!docx.suggestedFilename().endsWith(".docx")) fail("état de l'art en Word");
      else {
        const { unzipSync, strFromU8 } = createRequire(import.meta.url)("fflate");
        const xml = strFromU8(unzipSync(readFileSync(await docx.path()))["word/document.xml"]);
        if (!xml.includes("<m:oMathPara><m:oMath>") || !xml.includes("<m:f><m:num>")) fail("état de l'art en Word : la formule 2S2P1D devient une équation Word");
      }
      await page.goto(BASE + "#/bilan");
      // The page can take a moment on a slow machine (CI).
      if (!(await page.waitForSelector("text=Dubois et al. (2021)", { timeout: 5000 }).catch(() => null))) fail("lecture dans le bilan");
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

  // A folder of PDFs (a fake OneDrive folder, a fake Crossref): linked, read, completed, opened.
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 }, locale: "fr-FR", serviceWorkers: "block" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => fail(`import de PDF : ${e.message}`));
    const asked = [];
    await ctx.route("https://api.crossref.org/**", (r) => {
      asked.push(decodeURIComponent(r.request().url()));
      const work = {
        DOI: "10.1234/rut.2010.5",
        title: ["Rutting of asphalt layers under heavy aircraft"],
        author: [
          { given: "Jane", family: "Smith" },
          { given: "Karl", family: "Lee" },
        ],
        "container-title": ["Journal of Airfield Pavements"],
        issued: { "date-parts": [[2011]] },
        volume: "7",
        page: "12-30",
        type: "journal-article",
      };
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "ok", message: work }) });
    });
    const files = {
      "Bernard2017.pdf": [...readFileSync(new URL("../public/demo/Bernard2017.pdf", import.meta.url))],
      "Chaussées/Smith rutting.pdf": [...articlePdf()],
      "Chaussées/notes.pdf": [...new TextEncoder().encode("pas un pdf")],
    };
    await ctx.addInitScript((list) => {
      const file = (name, bytes) => ({ kind: "file", name, getFile: async () => new File([new Uint8Array(bytes)], name, { type: "application/pdf" }) });
      const dir = (name, entries) => ({
        kind: "directory",
        name,
        async *values() {
          yield* entries;
        },
        resolve: async () => null,
        queryPermission: async () => "granted",
        requestPermission: async () => "granted",
        getDirectoryHandle: async (n) => entries.find((e) => e.kind === "directory" && e.name === n) ?? Promise.reject(new DOMException("absent", "NotFoundError")),
        getFileHandle: async (n) => entries.find((e) => e.kind === "file" && e.name === n) ?? Promise.reject(new DOMException("absent", "NotFoundError")),
      });
      const tree = (prefix) => {
        const here = Object.keys(list)
          .filter((p) => p.startsWith(prefix))
          .map((p) => p.slice(prefix.length));
        const subs = [...new Set(here.filter((p) => p.includes("/")).map((p) => p.split("/")[0]))];
        return [...here.filter((p) => !p.includes("/")).map((p) => file(p, list[prefix + p])), ...subs.map((d) => dir(d, tree(`${prefix}${d}/`)))];
      };
      window.showDirectoryPicker = async () => dir("Articles", tree(""));
    }, files);
    await page.goto(BASE + "#/import-pdf");
    await page.click("text=Choisir le dossier…");
    await page.waitForSelector(".import-bilan", { timeout: 20000 }).catch(() => fail("import de PDF : dossier non parcouru"));
    // The new one, read on its first page.
    const titre = await page.inputValue('.import-ligne input[aria-label="Titre"]').catch(() => "");
    if (titre !== "Rutting of asphalt layers under heavy aircraft") fail(`import de PDF : titre lu « ${titre} »`);
    if ((await page.inputValue('.import-ligne input[aria-label="Auteurs"]').catch(() => "")) !== "Smith, J.; Lee, K.") fail("import de PDF : auteurs lus");
    if ((await page.inputValue('.import-ligne input[aria-label="DOI"]').catch(() => "")) !== "10.1234/rut.2010.5") fail("import de PDF : DOI lu");
    if (asked.length) fail("import de PDF : Crossref interrogé sans clic");
    await page.click("text=Compléter avec Crossref");
    await page.waitForSelector("text=Crossref ✓", { timeout: 10000 }).catch(() => fail("import de PDF : Crossref"));
    if (asked.length !== 1 || !asked[0].endsWith("/works/10.1234/rut.2010.5")) fail(`import de PDF : Crossref interrogé avec ${asked.join(" ; ")}`);
    if (!(await page.isVisible("text=Journal of Airfield Pavements, vol. 7, p. 12-30"))) fail("import de PDF : revue de Crossref");
    await page.click(".import-onglets >> text=À relier");
    if (!(await page.isVisible(".import-ligne >> text=même nom de fichier"))) fail("import de PDF : Bernard2017.pdf à relier");
    await page.click(".import-onglets >> text=Illisibles");
    if (!(await page.isVisible("text=Chaussées/notes.pdf"))) fail("import de PDF : fichier illisible signalé");
    await page.click("text=/^Importer : relier 1 PDF, ajouter 1 référence$/").catch(() => fail("import de PDF : bouton d'import"));
    await page.waitForSelector(".import-debut .succes", { timeout: 5000 }).catch(() => fail("import de PDF : message de fin"));
    const added = /\((BIB-\d+)\)/.exec((await page.textContent(".import-debut .succes").catch(() => "")) ?? "")?.[1];
    // The new reference opens its PDF from the folder.
    await page.goto(BASE + `#/lire/${added}`);
    await page.click("text=/Ouvrir « Smith rutting.pdf » depuis le dossier/").catch(() => fail("import de PDF : bouton d'ouverture"));
    await page.waitForSelector(".pdf-page .textLayer span", { timeout: 15000 }).catch(() => fail("import de PDF : PDF ouvert depuis le dossier"));
    await page.goto(BASE + `#/lectures/${added}`);
    if (!(await page.waitForSelector("text=Journal of Airfield Pavements", { timeout: 5000 }).catch(() => null))) fail("import de PDF : référence enregistrée avec Crossref");
    await ctx.close();
  }

  // Passages read by an AI: its answer pasted, imported, placed in the PDF at its opening.
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 }, locale: "fr-FR", serviceWorkers: "block" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => fail(`passages d'une IA : ${e.message}`));
    await page.goto(BASE + "#/lire/BIB-001");
    await page.waitForSelector('.pdf-page[data-page="1"] .textLayer span', { timeout: 15000 });
    await page.waitForTimeout(300);
    const before = await page.locator(".surligne").count();
    await page.goto(BASE + "#/notes");
    await page.click("text=Passages d'une IA…");
    const [brief] = await Promise.all([page.waitForEvent("download", { timeout: 5000 }), page.click("text=Télécharger (.md)")]);
    if (!readFileSync(await brief.path(), "utf8").includes("| BIB-001 | Bernard2017 | Bernard2017.pdf |")) fail("passages d'une IA : consignes sans la liste des références");
    const answer = {
      format: "carnet-lecture/1",
      lectures: [
        {
          fichier: "Bernard2017.pdf",
          passages: [
            {
              page: 2,
              texte: "The constants are fitted by least squares on the norm and on the phase angle together",
              couleur: "vert",
              note: "Méthode de calage à reprendre.",
              etiquettes: ["calage"],
            },
            { page: 1, texte: "", couleur: "rose", note: "Pas de mélange modifié aux polymères." },
          ],
        },
        { fichier: "Inconnu2020.pdf", passages: [{ page: 1, texte: "Nothing" }] },
      ],
    };
    await page.fill('textarea[aria-label="Réponse de l\'IA"]', "Voici :\n```json\n" + JSON.stringify(answer) + "\n```");
    await page.click("text=Lire la réponse");
    if ((await page.inputValue('select[aria-label="Référence de Bernard2017.pdf"]')) !== "BIB-001") fail("passages d'une IA : référence reconnue par le nom du PDF");
    if ((await page.inputValue('select[aria-label="Référence de Inconnu2020.pdf"]')) !== "") fail("passages d'une IA : PDF inconnu non importé");
    await page.click("text=/^Importer 2 passages$/").catch(() => fail("passages d'une IA : bouton d'import"));
    await page.waitForSelector("text=/2 passages importés dans 1 référence/", { timeout: 5000 }).catch(() => fail("passages d'une IA : message d'import"));
    await page.click("text=Fermer");
    if (!(await page.isVisible("text=Méthode de calage à reprendre."))) fail("passages d'une IA : passage dans les notes");
    await page.goto(BASE + "#/lire/BIB-001");
    await page.waitForSelector('.pdf-page[data-page="1"] .textLayer span', { timeout: 15000 });
    const placed = await page.waitForFunction((n) => document.querySelectorAll(".surligne").length > n, before, { timeout: 8000 }).catch(() => null);
    if (!placed) fail("passages d'une IA : surlignage placé dans le PDF");
    await ctx.close();
  }

  // A manuscript in one Word file (a fake kDrive folder): created, its file read, its plan shown.
  {
    const { zipSync, strToU8 } = createRequire(import.meta.url)("fflate");
    const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const para = (t, st = "") => `<w:p>${st ? `<w:pPr><w:pStyle w:val="${st}"/></w:pPr>` : ""}<w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
    const words = (n) => Array.from({ length: n }, (_, i) => `mot${i}`).join(" ");
    const styles = `<w:styles ${NS}>${[1, 2]
      .map((n) => `<w:style w:type="paragraph" w:styleId="Titre${n}"><w:name w:val="heading ${n}"/></w:style>`)
      .join("")}<w:style w:type="paragraph" w:styleId="Consigne"><w:name w:val="Consigne"/></w:style></w:styles>`;
    const body = [para("Introduction", "Titre1"), para(words(40)), para("Méthodes", "Titre1"), para("Essais", "Titre2"), para(words(60)), para("À rédiger : le protocole", "Consigne")].join("");
    const docx = zipSync({ "word/document.xml": strToU8(`<w:document ${NS}><w:body>${body}</w:body></w:document>`), "word/styles.xml": strToU8(styles) });
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 }, locale: "fr-FR", serviceWorkers: "block" });
    await ctx.addInitScript(
      (bytes) => {
        const file = { kind: "file", name: "Article.docx", getFile: async () => new File([new Uint8Array(bytes)], "Article.docx", { lastModified: 1700000000000 }) };
        const lock = { kind: "file", name: "~$Article.docx", getFile: async () => new File([], "~$Article.docx") };
        const dir = {
          kind: "directory",
          name: "Article",
          queryPermission: async () => "granted",
          requestPermission: async () => "granted",
          async *values() {
            yield file;
            yield lock;
          },
          getFileHandle: async (n) => {
            if (n === file.name) return file;
            throw new Error("NotFound");
          },
          getDirectoryHandle: async () => {
            throw new Error("NotFound");
          },
          resolve: async () => null,
        };
        window.showDirectoryPicker = async () => dir;
      },
      [...docx],
    );
    const page = await ctx.newPage();
    page.on("pageerror", (e) => fail(`manuscrit en un fichier : ${e.message}`));
    await page.goto(BASE + "#/manuscrits");
    await page.click("text=Nouveau document…");
    await page.fill(".ms-nouveau input", "Article RILEM");
    await page.click(".ms-nouveau button[type=submit]");
    await page.click("text=Choisir le dossier du manuscrit…");
    if (!(await page.waitForSelector(".ms-chapitre", { timeout: 8000 }).catch(() => null))) fail("manuscrit en un fichier : fichier lu après le choix du dossier");
    const names = await page.locator(".ms-chapitre .partie-nom").allInnerTexts();
    if (names.join("|") !== "Introduction|Méthodes") fail(`manuscrit en un fichier : plan lu dans les titres (${names.join(", ")})`);
    if (!(await page.isVisible(".ms-chapitre >> nth=1 >> text=1 « à rédiger »"))) fail("manuscrit en un fichier : « à rédiger » par section");
    await page.fill('[aria-label="Objectif de mots : Méthodes"]', "3000");
    await page.locator('[aria-label="Objectif de mots : Méthodes"]').blur();
    if (!(await page.waitForSelector(".page-titre >> text=/sur 3.000/", { timeout: 4000 }).catch(() => null))) fail("manuscrit en un fichier : objectif par section");
    await page.goto(BASE + "#/manuscrits");
    if (!(await page.isVisible("text=Article.docx"))) fail("manuscrit en un fichier : fichier dans la liste");
    await ctx.close();
  }

  // Focus timer: a session goes to its end (clock moved forward), counts for the day, a break follows.
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => fail(`concentration : ${e.message}`));
    await page.clock.install({ time: new Date("2026-12-08T09:00:00") });
    await page.goto(BASE + "#/concentration");
    await page.click("text=50 / 10");
    if ((await page.textContent("[role=timer]")) !== "50:00") fail("concentration : préréglage 50 / 10");
    await page.fill("input[aria-label='Sujet de la session']", "Essai du minuteur");
    await page.click(".focus-boutons >> text=Démarrer");
    await page.clock.runFor(60_000);
    if (!/49:00/.test(await page.title())) fail(`concentration : temps dans le titre de l'onglet (${await page.title()})`);
    if (!(await page.isVisible('.barre a[href="#/concentration"] >> text=49:00'))) fail("concentration : temps dans le menu");
    await page.keyboard.press("Space");
    await page.clock.runFor(5 * 60_000);
    if ((await page.textContent("[role=timer]")) !== "49:00") fail("concentration : barre d'espace met en pause");
    await page.keyboard.press("Space");
    await page.clock.runFor(49 * 60_000 + 1000);
    // Written in the note of the day, with its start (the 5 minutes of pause put it at 09:05) and its topic.
    if (!(await page.waitForSelector(".focus-sessions >> text=Essai du minuteur", { timeout: 3000 }).catch(() => null))) fail("concentration : session notée à la fin");
    if (!(await page.isVisible(".focus-sessions >> text=09:05"))) fail("concentration : heure de début de la session");
    if (!(await page.isVisible('.focus-phases [aria-checked="true"] >> text=Pause'))) fail("concentration : la pause suit");
    await page.reload();
    if (!(await page.waitForSelector("text=1 session · 50 min", { timeout: 4000 }).catch(() => null))) fail("concentration : gardé après rechargement");
    if ((await page.locator(".focus-sessions li").count()) !== 1) fail("concentration : session écrite une seule fois");
    await page.goto(BASE + "#/");
    if (!(await page.waitForSelector(".jour-concentration >> text=1 session de concentration · 50 min", { timeout: 3000 }).catch(() => null))) fail("concentration : dans la note du jour");
    await ctx.close();
  }

  // Evening ritual: on a Friday, one task to Monday, one to the inbox, a sentence, a first task.
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => fail(`fermer la journée : ${e.message}`));
    await page.clock.install({ time: new Date("2026-12-11T18:30:00") });
    await page.goto(BASE + "#/");
    await page.waitForSelector(".accueil");
    if (!(await page.isVisible(".accueil-soir >> text=Fermer la journée"))) fail("fermer la journée : proposé le soir sur Aujourd'hui");
    await page.click(".accueil-soir");
    await page.waitForSelector(".soir-etape");
    if (!(await page.isVisible(".soir-etape h2 >> text=/Lundi, 14 décembre/"))) fail("fermer la journée : le vendredi, la suite est lundi");
    await page.click('[aria-label="Que faire de : Préparer les figures σ(T) pour la réunion"] >> text=Plus tard');
    await page.fill('textarea[aria-label="Un mot sur la journée"]', "Semaine dense mais E4 tient.");
    await page.fill(".soir-premiere input", "Écrire l'introduction du chapitre 3");
    await page.click(".soir-fermer button");
    if (!(await page.waitForSelector("text=Bonne soirée", { timeout: 4000 }).catch(() => null))) fail("fermer la journée : écran de fin");
    await page.goto(BASE + "#/jour/2026-12-14");
    await page.waitForSelector(".taches");
    for (const t of ["Relire la section 2.3", "Écrire l'introduction du chapitre 3"]) if (!(await page.isVisible(`.taches >> text=${t}`))) fail(`fermer la journée : « ${t} » lundi`);
    if (await page.isVisible(".taches >> text=Préparer les figures")) fail("fermer la journée : la tâche « plus tard » n'est pas lundi");
    await page.goto(BASE + "#/boite");
    if (!(await page.waitForSelector("text=Préparer les figures σ(T) pour la réunion", { timeout: 3000 }).catch(() => null))) fail("fermer la journée : « plus tard » dans la boîte");
    await page.goto(BASE + "#/");
    if (!(await page.waitForSelector(".accueil-soir.fermee", { timeout: 3000 }).catch(() => null))) fail("fermer la journée : « Journée fermée » sur Aujourd'hui");
    if (!(await page.isVisible("text=Semaine dense mais E4 tient."))) fail("fermer la journée : le mot du soir dans les notes");
    if (await page.isVisible(".zone-faire >> text=Relire la section 2.3")) fail("fermer la journée : la tâche reportée quitte aujourd'hui");
    await ctx.close();
  }

  // Notes of the articles cited in a manuscript, in the order of citation (0.83.2).
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => fail(`notes citées : ${e.message}`));
    await page.goto(BASE + "#/lectures?etagere=toutes&citees=these");
    await page.click("text=Leurs notes au pupitre");
    await page.waitForSelector(".puces-filtre[aria-label='Citées dans un manuscrit'] .puce-filtre.actif", { timeout: 4000 }).catch(() => fail("notes citées : filtre actif"));
    if (!page.url().includes("citees=these")) fail("notes citées : filtre dans l'adresse");
    const shown = await page.locator(".notes-groupe-tete h2").allInnerTexts();
    if (!shown.length) fail("notes citées : des notes affichées");
    await ctx.close();
  }

  // Week hour by hour: a task blocked on Friday at 10:00 (it moves to Friday's note), a focus session dragged on.
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => fail(`semaine en heures : ${e.message}`));
    await page.clock.install({ time: new Date("2026-12-10T09:00:00") });
    await page.goto(BASE + "#/semaine");
    // « Heures » is the view by default (0.83.2).
    if (!(await page.waitForSelector('[data-heures-jour="2026-12-11"]', { timeout: 3000 }).catch(() => null))) fail("semaine en heures : vue par défaut");
    const friday = page.locator('[data-heures-jour="2026-12-11"]');
    // A mouse sweep from 15:00 to 16:30 → an appointment of 1 h 30, written to the planning.
    {
      const box = await friday.boundingBox();
      const y = (h) => box.y + (h - 8) * 60 * 0.9;
      await page.mouse.move(box.x + 30, y(15) + 2);
      await page.mouse.down();
      await page.mouse.move(box.x + 30, y(15.75), { steps: 4 });
      await page.mouse.move(box.x + 30, y(16.5) - 2, { steps: 4 });
      await page.mouse.up();
      if (!(await page.isVisible(".feuille >> text=15:00–16:30"))) fail("semaine en heures : glisser choisit le créneau 15:00–16:30");
      await page.fill('.moment-rdv input >> nth=0', "Réunion du test");
      await page.fill('.moment-rdv input >> nth=1', "Bureau B12");
      await page.click(".feuille >> text=Ajouter le rendez-vous");
      if (!(await page.waitForSelector('[data-heures-jour="2026-12-11"] .heures-ev >> text=Réunion du test', { timeout: 3000 }).catch(() => null)))
        fail("semaine en heures : rendez-vous créé");
    }
    await friday.click({ position: { x: 30, y: 2 * 60 * 0.9 + 10 } });
    if (!(await page.isVisible(".feuille >> text=10:00–11:00"))) fail("semaine en heures : un clic sur une heure propose le créneau");
    await page.click(".moment-mode >> text=Tâche");
    await page.click(".bloc-taches >> text=Relire la section 2.3");
    if (!(await page.waitForSelector('[data-heures-jour="2026-12-11"] .heures-ev.bloc.tache >> text=Relire la section 2.3', { timeout: 3000 }).catch(() => null)))
      fail("semaine en heures : bloc créé");
    if (!(await page.isVisible('[data-heures-jour="2026-12-11"] .heures-ev.bloc >> text=10:00–11:00'))) fail("semaine en heures : bloc d'une heure à 10:00");
    if (await page.isVisible(".a-placer >> text=Relire la section 2.3")) fail("semaine en heures : la tâche bloquée quitte « À placer »");
    await page.dragAndDrop(".a-placer-puce.concentration", '[data-heures-jour="2026-12-11"]', { targetPosition: { x: 30, y: 6 * 60 * 0.9 + 14 } });
    if (!(await page.waitForSelector('[data-heures-jour="2026-12-11"] .heures-ev.bloc.concentration >> text=14:00–14:25', { timeout: 3000 }).catch(() => null)))
      fail("semaine en heures : session de concentration glissée à 14:00");
    await page.reload();
    if (!(await page.waitForSelector(".heures-ev.bloc.tache", { timeout: 4000 }).catch(() => null))) fail("semaine en heures : vue « Heures » retenue, blocs gardés");
    await page.goto(BASE + "#/jour/2026-12-11");
    if (!(await page.waitForSelector(".zone-faire >> text=Relire la section 2.3", { timeout: 3000 }).catch(() => null))) fail("semaine en heures : la tâche va dans la note de vendredi");
    await page.goto(BASE + "#/");
    if (await page.isVisible(".zone-faire >> text=Relire la section 2.3")) fail("semaine en heures : la tâche quitte aujourd'hui");
    await page.goto(BASE + "#/frise");
    await page.waitForSelector("main h1 >> text=Frise");
    if ((await page.locator("main").innerText()).includes("Relire la section 2.3")) fail("semaine en heures : les blocs restent hors de la Frise");
    if (!(await page.locator("main").innerText()).includes("Réunion du test")) fail("semaine en heures : le rendez-vous est dans la Frise");
    await ctx.close();
  }

  // Formulas: drawn in the notes (KaTeX loaded on demand, nothing blocked by the CSP), previewed while typing.
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.clock.install({ time: new Date("2026-12-10T09:00:00") });
    await page.goto(BASE + "#/jour/2026-12-08");
    if (!(await page.waitForSelector(".md-formule .katex-display", { timeout: 8000 }).catch(() => null))) fail("formules : la loi WLF dessinée dans la note");
    if (!(await page.isVisible(".zone-notes .formule:not(.bloc) .katex"))) fail("formules : $T_ref$ dans la ligne");
    const fonts = await page.evaluate(async () => (await document.fonts.ready, [...document.fonts].filter((f) => f.family.startsWith("KaTeX") && f.status === "loaded").length));
    if (!fonts) fail("formules : polices KaTeX chargées");
    await page.click(".zone-notes >> text=Écrire");
    await page.fill(".zone-notes textarea", "Rupture à $\\sigma = 4{,}2$ MPa");
    if (!(await page.waitForSelector(".apercu-formules .katex", { timeout: 3000 }).catch(() => null))) fail("formules : aperçu pendant la frappe");
    await page.fill(".zone-notes textarea", "Pas de formule, 5 $ seulement");
    if (await page.isVisible(".apercu-formules")) fail("formules : pas d'aperçu sans formule");
    await page.goto(BASE + "#/notes");
    if (!(await page.waitForSelector(".annotation-note .katex", { timeout: 5000 }).catch(() => null))) fail("formules : dans les notes de lecture");
    for (const e of errors) fail(`formules : ${e}`);
    await ctx.close();
  }

  // Lexicon: groups, where a notation is written, defining and setting aside what the formulas use,
  // the list of notations in Word, the meaning of a formula of a note in a bubble.
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block", acceptDownloads: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.clock.install({ time: new Date("2026-12-10T09:00:00") });
    await page.goto(BASE + "#/lexique");
    await page.waitForSelector(".lexique-groupe h2 >> text=Symboles latins");
    for (const t of ["Symboles grecs", "Sigles et abréviations", "Termes"]) if (!(await page.isVisible(`.lexique-groupe h2 >> text=${t}`))) fail(`lexique : groupe « ${t} »`);
    await page.click("#notation-LEX-009 .notation-compte");
    if ((await page.locator("#notation-LEX-009 .notation-lieux > li").count()) !== 2) fail("lexique : les deux endroits où a_T est écrit");
    await page.click(".lexique .segments >> text=À définir");
    const toDefine = page.locator(".a-definir");
    if ((await toDefine.count()) !== 3) fail(`lexique : β, h et WLF à définir (${await toDefine.count()})`);
    await toDefine.first().locator("button:has-text('Définir')").click();
    if ((await page.inputValue(".feuille input.mono >> nth=0")) !== "\\beta") fail("lexique : β proposé en premier, le symbole déjà rempli");
    await page.fill('.feuille input[placeholder^="module complexe"]', "paramètre de forme");
    await page.click(".feuille-pied >> text=Enregistrer");
    await page.waitForTimeout(300);
    if ((await toDefine.count()) !== 2) fail("lexique : β défini quitte la liste");
    await toDefine.first().locator("button:has-text('Ignorer')").click();
    await page.waitForTimeout(300);
    if ((await toDefine.count()) !== 1) fail("lexique : h mis de côté quitte la liste");
    if (!(await page.isVisible("text=Mis de côté (2)"))) fail("lexique : h rejoint i parmi les notations mises de côté");
    const [docx] = await Promise.all([page.waitForEvent("download", { timeout: 5000 }), page.click(".page-tete button:has-text('Word')")]);
    if (!/^notations-.*\.docx$/.test(docx.suggestedFilename())) fail("lexique : liste des notations en Word");
    else {
      const { unzipSync, strFromU8 } = createRequire(import.meta.url)("fflate");
      const xml = strFromU8(unzipSync(readFileSync(await docx.path()))["word/document.xml"]);
      if (!xml.includes("<w:tbl>") || !xml.includes("<m:oMath>") || !xml.includes("Paramètre de forme")) fail("lexique en Word : tableaux, symboles en équations, β ajouté");
    }
    await page.goto(BASE + "#/jour/2026-12-08");
    await page.waitForSelector(".zone-notes .formule[data-notations] .katex", { timeout: 8000 });
    await page.click(".zone-notes .formule[data-notations] >> nth=0");
    if (!(await page.waitForSelector(".bulle-notation >> text=température de référence", { timeout: 3000 }).catch(() => null))) fail("lexique : la bulle explique T_ref dans la note");
    await page.keyboard.press("Escape");
    if (await page.isVisible(".bulle-notation")) fail("lexique : Échap ferme la bulle");
    for (const e of errors) fail(`lexique : ${e}`);
    await ctx.close();
  }

  // Links between notes: [[…]] drawn as links, proposed while typing, previewed on hover,
  // « Cité dans » on what they point to, a broken link shown as such.
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.clock.install({ time: new Date("2026-12-10T09:00:00") });
    await page.goto(BASE + "#/jour/2026-12-09");
    await page.waitForSelector(".zone-notes a.lien-interne", { timeout: 8000 });
    const shown = await page.locator(".zone-notes a.lien-interne").allInnerTexts();
    if (shown.join("|") !== "Bernard & Moreau (2017)|Vieillissement du liant sur piste aéronautique|Série A|8 déc. 2026") fail(`liens : les quatre liens de la note (${shown.join("|")})`);
    await page.hover(".zone-notes a.lien-interne >> nth=0");
    await page.clock.runFor(500);
    if (!(await page.waitForSelector(".apercu-lien >> text=A unified model", { timeout: 3000 }).catch(() => null))) fail("liens : aperçu de la référence au survol");
    await page.mouse.move(5, 5);
    await page.clock.runFor(400);
    await page.click(".zone-notes >> text=Écrire");
    const area = page.locator(".zone-notes textarea");
    await area.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.type("\n\nVoir [[bern");
    if (!(await page.waitForSelector(".liens-propositions >> text=Bernard & Moreau (2017)", { timeout: 3000 }).catch(() => null))) fail("liens : propositions pendant la frappe");
    // The list of the whole word typed, not of its first letters (a loaded machine is late).
    await page.waitForFunction(() => document.querySelector(".liens-propositions li")?.textContent?.includes("A unified model"), null, { timeout: 3000 }).catch(() => null);
    await page.keyboard.press("Enter");
    if (!(await area.inputValue()).endsWith("Voir [[BIB-001]]")) fail("liens : Entrée écrit [[BIB-001]]");
    if (await page.isVisible(".liens-propositions")) fail("liens : la liste se ferme après le choix");
    await page.keyboard.type(" et [[INCONNU-9]]");
    await page.click(".zone-notes >> text=Enregistrer");
    if (!(await page.waitForSelector(".zone-notes .lien-casse >> text=INCONNU-9", { timeout: 3000 }).catch(() => null))) fail("liens : lien vers rien signalé");
    await page.goto(BASE + "#/lectures/BIB-001");
    if (!(await page.waitForSelector(".liens-retour >> text=Note du 9 déc. 2026", { timeout: 5000 }).catch(() => null))) fail("liens : « Cité dans » sur la référence");
    await page.goto(BASE + "#/jour/2026-12-08");
    if (!(await page.waitForSelector(".liens-retour >> text=Note du 9 déc. 2026", { timeout: 5000 }).catch(() => null))) fail("liens : « Ce jour est cité dans » sur le jour");
    await page.goto(BASE + "#/pistes?p=PIS-001");
    if (!(await page.waitForSelector("#piste-PIS-001.vise .cite-dans", { timeout: 5000 }).catch(() => null))) fail("liens : la piste visée, avec « Cité 1 fois »");
    for (const e of errors) fail(`liens : ${e}`);
    await ctx.close();
  }

  // Research questions: where the hypotheses stand, a mention sorted, a state changed with why,
  // a piece added from the page and one from a reference, a new question, the document in Word.
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block", acceptDownloads: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.clock.install({ time: new Date("2026-12-10T09:00:00") });
    await page.goto(BASE + "#/questions");
    await page.waitForSelector(".question .hyp-ligne", { timeout: 8000 });
    if ((await page.locator(".question").count()) !== 2 || (await page.locator(".hyp-ligne").count()) !== 5) fail("questions : 2 questions, 5 hypothèses");
    if (!(await page.isVisible(".bilan-legende >> text=étayée"))) fail("questions : le bilan des états");
    await page.click(".hyp-ligne >> nth=0");
    await page.waitForSelector(".hyp-tete >> text=H1.1");
    const pour = page.locator('.hyp-colonne[data-sens="pour"] .piece');
    const contre = page.locator('.hyp-colonne[data-sens="contre"] .piece');
    if ((await pour.count()) !== 2 || (await contre.count()) !== 1) fail("questions : 2 pièces pour, 1 contre sur H1.1");
    if (!(await page.isVisible(".piece img"))) fail("questions : la figure σ(T) dessinée dans sa pièce");
    await page.click(".hyp-mentions li >> nth=0 >> button:has-text('Pour')");
    await page.waitForTimeout(300);
    if ((await page.locator(".hyp-mentions").count()) || (await pour.count()) !== 3) fail("questions : la note qui écrit [[HYP-001]] classée pour");
    await page.click(".segments.etats >> text=Étayée");
    await page.fill(".hyp-pourquoi input", "E3 et E4 concordent");
    await page.click(".hyp-pourquoi >> text=Changer l'état");
    if (!(await page.waitForSelector(".hyp-historique li >> nth=0 >> text=E3 et E4 concordent", { timeout: 3000 }).catch(() => null))) fail("questions : le changement d'état gardé avec sa raison");
    await page.click(".hyp-pieces-tete >> text=+ Ajouter une pièce");
    await page.fill('.feuille input[type="search"]', "boundary");
    await page.click(".choix-pieces button >> nth=0");
    await page.click('.ajout-piece-sens button:has-text("Contre")');
    await page.click(".feuille-pied >> text=Ajouter contre");
    await page.waitForTimeout(300);
    if ((await contre.count()) !== 2) fail("questions : une note de lecture ajoutée contre");
    await page.goto(BASE + "#/lectures/BIB-003");
    await page.click(".barre-pieces button");
    await page.click('.choix-hyp li:has-text("H1.2") button:has-text("Pour")');
    await page.keyboard.press("Escape");
    await page.goto(BASE + "#/questions/HYP-002");
    if (!(await page.waitForSelector('.hyp-colonne[data-sens="pour"] .piece >> text=Dubois et al. (2021)', { timeout: 3000 }).catch(() => null))) fail("questions : une référence versée à H1.2 depuis sa fiche");
    await page.goto(BASE + "#/questions");
    await page.click(".page-tete >> text=+ Question");
    await page.fill(".feuille textarea >> nth=0", "Quel critère de rupture retenir ?");
    await page.click(".feuille-pied >> text=Enregistrer");
    await page.waitForSelector(".question >> text=Q3");
    await page.click(".question:has-text('Q3') >> text=+ Hypothèse");
    await page.fill(".feuille textarea >> nth=0", "La contrainte de rupture suffit");
    await page.click(".feuille-pied >> text=Enregistrer");
    if (!(await page.waitForSelector(".hyp-tete >> text=H3.1", { timeout: 3000 }).catch(() => null))) fail("questions : nouvelle hypothèse H3.1, ouverte aussitôt");
    await page.goto(BASE + "#/questions");
    const [docx] = await Promise.all([page.waitForEvent("download", { timeout: 5000 }), page.click(".page-tete button:has-text('Word')")]);
    const { unzipSync, strFromU8 } = createRequire(import.meta.url)("fflate");
    const xml = strFromU8(unzipSync(readFileSync(await docx.path()))["word/document.xml"]);
    if (!xml.includes("H1.1. ") || !xml.includes("<m:oMath>") || !xml.includes("Étayée — 3 pour, 2 contre")) fail("questions en Word : hypothèses, formules, état et pièces");
    for (const e of errors) fail(`questions : ${e}`);
    await ctx.close();
  }

  // The pupitre: a note shown in its page beside the list, the next ones with J, one kept to
  // compare (C), the reader and back to the same list, two articles confronted from a hypothesis;
  // over the list on a phone, one page at a time with tabs. Both pass the accessibility checks.
  for (const [name, opts] of [
    ["PC", { viewport: { width: 1366, height: 860 } }],
    ["téléphone (sombre)", { ...devices["Pixel 5"], colorScheme: "dark" }],
  ]) {
    const ctx = await browser.newContext({ ...opts, serviceWorkers: "block" });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    const phone = name.startsWith("téléphone");
    const axe = async (where) => {
      await page.evaluate(AXE);
      const violations = await page.evaluate(async () =>
        (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => `${v.id} (${v.nodes.length}) : ${v.nodes[0]?.target.join(" ")}`),
      );
      for (const v of violations) fail(`pupitre ${name} ${where} : accessibilité ${v}`);
    };
    const nav = () => page.locator(".pupitre-nav").innerText().catch(() => "");
    await page.goto(BASE + "#/notes");
    await page.waitForSelector(".notes-groupe");
    await page.click(".notes-page .annotation >> nth=0 >> .annotation-tete");
    if (phone) await page.click(".notes-actions >> text=Dans sa page");
    const sheet = await page.waitForSelector(`.pupitre.${phone ? "par-dessus" : "a-quai"} .feuillet .pdf-page canvas`, { timeout: 15000 }).catch(() => null);
    if (!sheet) fail(`pupitre ${name} : la note ne s'ouvre pas dans sa page`);
    if (!(await page.isVisible(".feuillet .surligne"))) fail(`pupitre ${name} : passage non surligné`);
    if (!/^1 \/ \d+$/.test((await nav()).trim())) fail(`pupitre ${name} : position dans la liste`);
    await page.keyboard.press("j");
    await page.waitForTimeout(300);
    if (!(await nav()).startsWith("2 /")) fail(`pupitre ${name} : J ne passe pas à la note suivante`);
    if (!phone && !(await page.isVisible(".note-ligne.focus"))) fail("pupitre : la note montrée n'est pas marquée dans la liste");
    if (!phone) {
      // The side menu folds while the pupitre is beside the list; Ctrl+B unfolds it, and back.
      if ((await page.locator(".coquille.etroite").count()) !== 1) fail("pupitre : le menu ne se réduit pas");
      await page.keyboard.press("Control+b");
      if ((await page.locator(".coquille.etroite").count()) !== 0) fail("pupitre : Ctrl+B ne déploie pas le menu");
      await page.keyboard.press("Control+b");
    }
    // E: the note written in place, saved with Ctrl+Entrée.
    await page.keyboard.press("e");
    await page.waitForSelector(".feuillet-edition textarea", { timeout: 3000 }).catch(() => fail(`pupitre ${name} : E n'ouvre pas la note`));
    await page.keyboard.type("Revu au pupitre");
    await page.keyboard.press("Control+Enter");
    if (!(await page.waitForSelector(".feuillet-note >> text=Revu au pupitre", { timeout: 3000 }).catch(() => null))) fail(`pupitre ${name} : note écrite sur place non enregistrée`);
    if (!phone) {
      // A passage selected on the sheet's page: a new note, shown on the sheet.
      const before = await page.locator(".notes-page .annotation").count();
      const picked = await page.evaluate(() => {
        const span = [...document.querySelectorAll(".feuillet .textLayer span")].find((x) => (x.textContent ?? "").length > 30);
        if (!span?.firstChild) return "";
        const r = document.createRange();
        r.setStart(span.firstChild, 0);
        r.setEnd(span.firstChild, 24);
        getSelection().removeAllRanges();
        getSelection().addRange(r);
        return getSelection().toString();
      });
      await page.waitForSelector(".feuillet .selection-barre", { timeout: 3000 }).catch(() => fail("pupitre : pas de couleurs pour surligner"));
      await page.click('.feuillet .selection-barre [aria-label^="Surligner : "] >> nth=0');
      await page.waitForTimeout(400);
      if (!picked || (await page.locator(".notes-page .annotation").count()) !== before + 1) fail("pupitre : surligner sur la page ne crée pas la note");
    }
    await page.keyboard.press("c");
    for (let i = 0; i < 6; i++) await page.keyboard.press("j");
    await page.waitForTimeout(400);
    const sheets = phone ? page.locator(".pupitre-onglets [role=tab]") : page.locator(".feuillet");
    if ((await sheets.count()) !== 2 || (!phone && (await page.locator(".feuillet.garde").count()) !== 1))
      fail(`pupitre ${name} : C garde la page, la suivante s'ouvre à côté`);
    await axe("ouvert");
    if (!phone) {
      await page.click('.feuillet >> nth=1 >> a[aria-label="Ouvrir dans le lecteur"]');
      await page.waitForSelector(".lecteur-retour", { timeout: 15000 }).catch(() => fail("pupitre : lecteur sans retour aux notes"));
      await page.click(".lecteur-retour");
      await page.waitForSelector(".pupitre .feuillet", { timeout: 8000 }).catch(() => null);
      if (!page.url().includes("#/notes") || (await page.locator(".feuillet").count()) !== 2) fail("pupitre : retour du lecteur, pupitre perdu");
    }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    if ((await page.locator(".pupitre").count()) !== 0 || !(await page.isVisible(".pupitre-rappel"))) fail(`pupitre ${name} : Échap le referme, un bouton le rouvre`);
    if (!phone && (await page.locator(".coquille.etroite").count()) !== 0) fail("pupitre : le menu ne revient pas à la fermeture");
    await page.click(".pupitre-rappel");
    if ((await page.locator(".pupitre").count()) !== 1) fail(`pupitre ${name} : le bouton ne le rouvre pas`);
    // From a hypothesis: the strongest « pour » and a « contre » from another article.
    await page.goto(BASE + "#/questions/HYP-004");
    await page.waitForSelector(".hyp-pieces-tete");
    if (await page.locator(".pupitre").count()) fail(`pupitre ${name} : celui des notes s'ouvre sur l'hypothèse`);
    await page.click('.hyp-pieces-tete button:has-text("Confronter")');
    await page.waitForSelector(".pupitre .feuillet", { timeout: 8000 }).catch(() => null);
    const titles = phone ? await page.locator(".pupitre-onglets [role=tab]").allInnerTexts() : await page.locator(".feuillet-titre").allInnerTexts();
    if (titles.length !== 2 || !titles[0].includes("Martin") || !titles[1].includes("Bernard")) fail(`pupitre ${name} : confronter, ${JSON.stringify(titles)}`);
    await page.keyboard.press("Escape");
    for (const e of errors) fail(`pupitre ${name} : ${e}`);
    await ctx.close();
  }

  // Passages not found in their PDF (demo: four AI passages of Martin 2019): the reader's link to
  // the list, the reasons, « Vérifier tous mes PDF », then one fixed with the words found near it,
  // one placed by hand on a selection, one left as is; the count goes down.
  for (const [name, opts] of [
    ["PC (sombre)", { viewport: { width: 1366, height: 860 }, colorScheme: "dark" }],
    ["téléphone (sombre)", { ...devices["iPhone 13"], colorScheme: "dark" }],
  ]) {
    const ctx = await browser.newContext({ ...opts, locale: "fr-FR", serviceWorkers: "block" });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    const phone = name.startsWith("téléphone");
    const axe = async (where) => {
      await page.evaluate(AXE);
      const violations = await page.evaluate(async () =>
        (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => `${v.id} (${v.nodes.length}) : ${v.nodes[0]?.target.join(" ")}`),
      );
      for (const v of violations) fail(`introuvables ${name} ${where} : accessibilité ${v}`);
    };
    const go = (hash) => page.evaluate((h) => (location.hash = h), hash);
    const chip = () => page.locator(".puce-filtre.introuvables").innerText().catch(() => "");
    const line = (id) => page.locator(`.note-ligne[data-cle="BIB-002/${id}"]`);
    const counted = async (n) => {
      for (let i = 0; i < 40 && !(await chip()).includes(`(${n})`); i++) await page.waitForTimeout(150);
      return (await chip()).includes(`(${n})`);
    };

    // The reader checks the PDF on opening; its notes panel links to the list.
    await page.goto(BASE + "#/lire/BIB-002");
    await page.waitForSelector('.pdf-page[data-page="1"] canvas', { timeout: 15000 }).catch(() => fail(`introuvables ${name} : PDF non ouvert`));
    if (phone) await page.click('.lecteur-barre button:has-text("Notes")');
    const link = await page.waitForSelector(".lecteur .lien-introuvables", { timeout: 15000 }).catch(() => null);
    if (!link || !(await link.innerText()).includes("4 passages introuvables")) fail(`introuvables ${name} : pas de lien vers la liste dans le lecteur`);
    await link?.click();
    await page.waitForSelector(".notes-groupe", { timeout: 8000 }).catch(() => null);
    if (!page.url().includes("introuvables=1")) fail(`introuvables ${name} : le lien n'ouvre pas la liste filtrée`);
    if (!(await counted(4))) fail(`introuvables ${name} : filtre « Introuvables dans le PDF (4) » (${await chip()})`);
    const reasons = (await page.locator(".introuvable-raison").allInnerTexts()).join(" | ");
    for (const r of ["mots proches trouvés p. 5 (68 %)", "absent du PDF", "page au-delà de la fin du PDF"])
      if (!reasons.includes(r)) fail(`introuvables ${name} : raison « ${r} » absente (${reasons})`);
    if ((await page.locator(".notes-page .badge-introuvable").count()) !== 4) fail(`introuvables ${name} : badges « introuvable »`);

    // Every PDF of this device checked again, in the background.
    await page.click('button:has-text("Vérifier tous mes PDF")');
    if (!(await page.waitForSelector(".notes-introuvables [role=status] >> text=/PDF vérifiés?/", { timeout: 30000 }).catch(() => null))) fail(`introuvables ${name} : « Vérifier tous mes PDF » ne finit pas`);
    if (!(await counted(4))) fail(`introuvables ${name} : le compte change après la vérification (${await chip()})`);
    await axe("liste");

    // « Voir les mots proches » → « C'est ici »: placed there, with the PDF's words as its quote.
    await line("demo0012").locator("text=Voir les mots proches").click();
    if (!(await page.waitForSelector(".pdf-page .candidat", { timeout: 15000 }).catch(() => null))) fail(`introuvables ${name} : mots proches non montrés`);
    await page.waitForSelector(".correction", { timeout: 5000 }).catch(() => fail(`introuvables ${name} : pas de barre pour corriger`));
    await axe("mots proches");
    await page.click('.correction button:has-text("C\'est ici")');
    if (!(await page.waitForSelector("text=Passage placé p. 5", { timeout: 5000 }).catch(() => null))) fail(`introuvables ${name} : « C'est ici » ne place pas le passage`);

    // « Placer à la main »: the words selected on page 8 become the passage.
    await go("#/notes");
    await page.waitForSelector(".notes-groupe", { timeout: 8000 });
    if (!(await counted(3))) fail(`introuvables ${name} : le compte ne baisse pas après « C'est ici » (${await chip()})`);
    if (!(await line("demo0012").innerText({ timeout: 5000 }).catch(() => "")).includes("Fatigue lives measured on specimens")) fail(`introuvables ${name} : la citation ne prend pas les mots du PDF`);
    await page.click(".puce-filtre.introuvables");
    await line("demo0013").locator("text=Placer à la main").click();
    await page.waitForSelector('.pdf-page[data-page="8"] .textLayer span >> text=/An error of ten percent/', { timeout: 15000 }).catch(() => fail(`introuvables ${name} : page 8 sans texte`));
    await page.waitForSelector(".correction", { timeout: 5000 }).catch(() => null);
    await page.evaluate(() => {
      const span = [...document.querySelectorAll('.pdf-page[data-page="8"] .textLayer span')].find((s) => s.textContent.includes("An error of ten percent"));
      if (!span?.firstChild) return;
      const t = span.firstChild;
      const r = document.createRange();
      r.setStart(t, 0);
      r.setEnd(t, t.textContent.indexOf("upper layer") + 11);
      getSelection().removeAllRanges();
      getSelection().addRange(r);
    });
    const here = await page.waitForSelector('.selection-barre button:has-text("Placer ici")', { timeout: 5000 }).catch(() => null);
    if (!here) fail(`introuvables ${name} : pas de « Placer ici » sur la sélection`);
    await axe("à la main");
    await here?.click();
    if (!(await page.waitForSelector("text=Passage placé p. 8", { timeout: 5000 }).catch(() => null))) fail(`introuvables ${name} : « Placer ici » ne place pas le passage`);

    // « Laisser tel quel »: off the list (on this device).
    await go("#/notes?introuvables=1");
    await page.waitForSelector(".notes-groupe", { timeout: 8000 });
    if (!(await counted(2))) fail(`introuvables ${name} : le compte ne baisse pas après « Placer ici » (${await chip()})`);
    await line("demo0014").locator('button:has-text("Laisser tel quel")').click();
    if (!(await counted(1))) fail(`introuvables ${name} : « Laisser tel quel » ne le retire pas (${await chip()})`);
    if (!(await line("demo0014").locator(".introuvable-fait").isVisible().catch(() => false))) fail(`introuvables ${name} : la note réglée ne le dit pas`);
    for (const e of errors) fail(`introuvables ${name} : ${e}`);
    await ctx.close();
  }

  // The pupitre while writing: the notes of the plan, the sources of a paragraph of the state of
  // the art (edited in place, its sources beside it), the notes of a reference and of a search, a
  // passage link [[BIB-001/…]] typed in the journal. A passage shows its page on hover (a long
  // press on a phone).
  for (const [name, opts] of [
    ["PC", { viewport: { width: 1366, height: 860 } }],
    ["téléphone (sombre)", { ...devices["Pixel 5"], colorScheme: "dark" }],
  ]) {
    const ctx = await browser.newContext({ ...opts, serviceWorkers: "block" });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    const phone = name.startsWith("téléphone");
    const where = phone ? "par-dessus" : "a-quai";
    const nav = () => page.locator(".pupitre-nav span.petit").innerText().catch(() => "");
    const opened = (what) => page.waitForSelector(`.pupitre.${where} .feuillet`, { timeout: 8000 }).catch(() => fail(`pupitre en écrivant ${name} : ${what}`));
    const axe = async (what) => {
      await page.evaluate(AXE);
      const violations = await page.evaluate(async () =>
        (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => `${v.id} (${v.nodes.length}) : ${v.nodes[0]?.target.join(" ")}`),
      );
      for (const v of violations) fail(`pupitre en écrivant ${name} ${what} : accessibilité ${v}`);
    };
    // The passage shown on a hover (PC) or a long press (phone): its page around it.
    const preview = async (sel, what) => {
      await page.locator(sel).first().scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      if (phone) {
        await page.evaluate((sel) => {
          const el = document.querySelector(sel);
          const r = el.getBoundingClientRect();
          const o = { bubbles: true, pointerType: "touch", clientX: r.left + 4, clientY: r.top + 4, isPrimary: true };
          el.dispatchEvent(new PointerEvent("pointerdown", o));
          setTimeout(() => el.dispatchEvent(new PointerEvent("pointerup", o)), 650);
        }, sel);
      } else await page.hover(sel + " >> nth=0");
      if (!(await page.waitForSelector(".apercu-passage .apercu-page-cadre.oui", { timeout: 10000 }).catch(() => null))) fail(`pupitre en écrivant ${name} : aperçu de la page du passage (${what})`);
      if ((await page.locator(".pupitre").count()) && phone) fail(`pupitre en écrivant ${name} : l'appui long ouvre le passage (${what})`);
    };

    // The plan: a placed note opens on the pupitre, J goes to the next of the plan.
    await page.goto(BASE + "#/plan");
    await page.waitForSelector(".plan-arbre");
    await page.click(".plan-arbre .plan-note >> nth=0 >> [data-passage]");
    await opened("plan");
    if (!/^1 \/ \d+$/.test((await nav()).trim())) fail(`pupitre en écrivant ${name} : plan, position ${await nav()}`);
    await page.keyboard.press("j");
    await page.waitForTimeout(300);
    if (!(await nav()).startsWith("2 /")) fail(`pupitre en écrivant ${name} : plan, J`);
    if (!phone && (await page.locator(".plan-note.au-pupitre").count()) !== 1) fail("pupitre en écrivant : plan, la note montrée n'est pas marquée");
    await page.keyboard.press("Escape");

    // The state of the art: the sources of a paragraph, its editor in place, sources beside it.
    await page.goto(BASE + "#/etat-de-l-art");
    await page.waitForSelector(".paragraphes");
    const chips = await page.locator(".sources-ligne .puce-source").allInnerTexts();
    if (chips.join("|") !== "Martin et al. (2019), p. 7|Martin et al. (2019), p. 9") fail(`pupitre en écrivant ${name} : sources du paragraphe (${chips.join("|")})`);
    await preview(".sources-ligne .puce-source", "état de l'art");
    if (!phone) await axe("aperçu");
    await page.mouse.click(4, phone ? 200 : 840);
    await page.waitForTimeout(300);
    if (await page.locator(".apercu-passage").count()) fail(`pupitre en écrivant ${name} : l'aperçu ne se ferme pas`);
    await page.click(".paragraphe >> text=Martin et al. relèvent");
    await page.waitForSelector(".paragraphe-edition textarea", { timeout: 3000 }).catch(() => fail(`pupitre en écrivant ${name} : le paragraphe ne s'ouvre pas sur place`));
    if (!phone) {
      await opened("sources du paragraphe en l'écrivant");
      if (!(await nav()).startsWith("1 / 8")) fail(`pupitre en écrivant : sources en l'écrivant, ${await nav()}`);
      await axe("paragraphe et sources");
    }
    await page.locator(".paragraphe-edition textarea").press("Control+End");
    await page.keyboard.type(" Relu.");
    await page.keyboard.press("Control+Enter");
    if (!(await page.waitForSelector(".paragraphe >> text=Relu.", { timeout: 3000 }).catch(() => null)) || (await page.locator(".paragraphe-edition").count()))
      fail(`pupitre en écrivant ${name} : Ctrl+Entrée n'enregistre pas le paragraphe`);
    await page.keyboard.press("Escape");

    // A reference: its notes on the pupitre.
    await page.goto(BASE + "#/lectures/BIB-001");
    await page.waitForSelector(".notes-ref .annotation");
    await page.click(".notes-ref .annotation >> nth=1");
    await opened("notes de la fiche");
    if (!(await nav()).startsWith("2 /")) fail(`pupitre en écrivant ${name} : fiche, ${await nav()}`);
    await page.keyboard.press("Escape");

    // The search: a note found opens on the pupitre, the results stay.
    await page.goto(BASE + "#/recherche?q=specimens");
    await page.waitForSelector(".liste-ligne[data-passage]");
    await page.click(".liste-ligne[data-passage] >> nth=0");
    await opened("note trouvée");
    if (!page.url().includes("#/recherche?q=specimens")) fail(`pupitre en écrivant ${name} : la recherche est quittée`);
    await page.keyboard.press("Escape");

    // A passage linked from the journal: proposed while typing, previewed, opened on the pupitre.
    await page.goto(BASE + "#/jour/2026-12-09");
    await page.waitForSelector(".zone-notes");
    await page.click(".zone-notes >> text=Écrire");
    const area = page.locator(".zone-notes textarea");
    await area.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.type("\n\nVoir [[microstrains");
    if (!(await page.waitForSelector(".liens-propositions >> text=Passage", { timeout: 3000 }).catch(() => null))) fail(`pupitre en écrivant ${name} : passage proposé`);
    await page.keyboard.press("Enter");
    if (!(await area.inputValue()).endsWith("Voir [[BIB-001/demo0003]]")) fail(`pupitre en écrivant ${name} : Entrée écrit [[BIB-001/demo0003]]`);
    await page.click(".zone-notes >> text=Enregistrer");
    const link = await page.waitForSelector(".zone-notes a[data-passage]", { timeout: 3000 }).catch(() => null);
    if (!link || (await link.innerText()) !== "Bernard & Moreau (2017), p. 1") fail(`pupitre en écrivant ${name} : le lien du passage`);
    await preview(".zone-notes a[data-passage]", "lien du journal");
    await page.mouse.click(4, phone ? 120 : 840);
    await page.waitForTimeout(500);
    await page.click(".zone-notes a[data-passage]");
    await opened("lien du journal");
    if (!page.url().includes("#/jour/2026-12-09")) fail(`pupitre en écrivant ${name} : le lien quitte le journal`);
    await page.keyboard.press("Escape");
    for (const e of errors) fail(`pupitre en écrivant ${name} : ${e}`);
    await ctx.close();
  }

  // Confronter: the articles on one point, one column each (a tag, a hypothesis), kept under a
  // name (Garder), found again in Lectures → Confronter, a passage added since its theme, the
  // pages of the pupitre kept from its header, [[CMP-001]] linked from a note.
  for (const [name, opts] of [
    ["PC", { viewport: { width: 1366, height: 860 } }],
    ["téléphone (sombre)", { ...devices["Pixel 5"], colorScheme: "dark" }],
  ]) {
    const ctx = await browser.newContext({ ...opts, serviceWorkers: "block" });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    const phone = name.startsWith("téléphone");
    const bad = (what) => fail(`confronter ${name} : ${what}`);
    const axe = async (what) => {
      await page.evaluate(AXE);
      const violations = await page.evaluate(async () =>
        (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => `${v.id} (${v.nodes.length}) : ${v.nodes[0]?.target.join(" ")}`),
      );
      for (const v of violations) bad(`${what} : accessibilité ${v}`);
    };
    await page.goto(BASE + "#/confronter");
    await page.waitForSelector(".confronter-page");
    if (!(await page.isVisible(".confronter-gardees >> text=Protocole : Bernard / Martin"))) bad("la comparaison de la démonstration n'est pas listée");
    await page.click("a.puce-filtre >> text=#protocole");
    await page.waitForSelector(".confronter-colonne");
    const articles = await page.locator(".confronter-article").allInnerTexts();
    if (articles.join("|") !== "Bernard & Moreau (2017)|Martin et al. (2019)" || (await page.locator(".confronter-passage").count()) !== 3) bad(`colonnes de #protocole (${articles.join("|")})`);
    if (!(await page.waitForSelector(".confronter-passage .apercu-page-cadre.oui", { timeout: 10000 }).catch(() => null))) bad("passage sans sa page");
    await axe("#protocole");
    await page.click(".confronter-passage >> nth=1 >> .confronter-ouvrir");
    if (!(await page.waitForSelector(`.pupitre.${phone ? "par-dessus" : "a-quai"} .feuillet`, { timeout: 8000 }).catch(() => null))) bad("un passage ne s'ouvre pas au pupitre");
    if (!(await page.locator(".pupitre-nav span.petit").innerText().catch(() => "")).startsWith("2 / 3")) bad("le pupitre ne suit pas les passages confrontés");
    await page.keyboard.press("Escape");
    await page.click(".confronter-actions button >> text=Garder");
    await page.waitForSelector(".voile input");
    if ((await page.inputValue(".voile input")) !== "protocole : Bernard / Martin") bad(`nom proposé ${await page.inputValue(".voile input")}`);
    await page.keyboard.press("Control+a");
    await page.keyboard.type("Limites des essais");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => location.hash.includes("comparaison=CMP-002"), null, { timeout: 5000 }).catch(() => bad("Garder (Entrée) n'ouvre pas la comparaison"));
    if ((await page.locator("h1").innerText()) !== "Limites des essais" || (await page.locator(".confronter-passage").count()) !== 3) bad("comparaison gardée");
    // « Ce que j'en retiens », written and kept.
    await page.click(".confronter-retenu button >> text=Écrire");
    await page.keyboard.type("Deux limites du laboratoire.");
    await page.keyboard.press("Control+Enter");
    if (!(await page.waitForSelector(".confronter-retenu >> text=Deux limites du laboratoire.", { timeout: 3000 }).catch(() => null))) bad("« Ce que j'en retiens » non enregistré");
    // The demonstration comparison: a passage tagged since, added in one click.
    await page.goto(BASE + "#/confronter?comparaison=CMP-001");
    await page.waitForSelector(".confronter-nouveaux");
    await page.click(".confronter-nouveaux button");
    await page.waitForTimeout(300);
    if ((await page.locator(".confronter-passage").count()) !== 3 || (await page.locator(".confronter-nouveaux").count())) bad("le passage ajouté depuis le thème");
    await axe("comparaison");
    // A hypothesis, by article, with the side of each piece.
    await page.goto(BASE + "#/questions/HYP-004");
    await page.waitForSelector(".hyp-pieces-tete");
    await page.click(".hyp-pieces-tete a >> text=Par article");
    await page.waitForSelector(".confronter-colonne");
    if ((await page.locator(".confronter-sens").allInnerTexts()).sort().join("|") !== "Contre|Pour|À voir") bad("les côtés des pièces de l'hypothèse");
    // The pupitre: two pages kept from its header, without leaving the list.
    await page.goto(BASE + "#/notes");
    await page.waitForSelector(".notes-groupe");
    await page.click(".notes-page .annotation >> nth=0 >> .annotation-tete");
    if (phone) await page.click(".notes-actions >> text=Dans sa page");
    await page.waitForSelector(".pupitre .feuillet", { timeout: 8000 }).catch(() => null);
    await page.keyboard.press("c");
    await page.keyboard.press("j");
    await page.click(".pupitre-garder").catch(() => bad("pas de « Garder » sur le pupitre à deux pages"));
    await page.waitForSelector(".voile input", { timeout: 3000 }).catch(() => null);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(500);
    if (!page.url().includes("#/notes") || !(await page.locator(".pupitre").count())) bad("Garder depuis le pupitre quitte la liste");
    await page.goto(BASE + "#/confronter");
    await page.waitForSelector(".confronter-gardees");
    if ((await page.locator(".confronter-gardees li").count()) !== 3) bad(`comparaisons gardées : ${await page.locator(".confronter-gardees li").count()}`);
    // [[CMP-001]] from a note: proposed, previewed.
    await page.goto(BASE + "#/jour/2026-12-09");
    await page.waitForSelector(".zone-notes");
    await page.click(".zone-notes >> text=Écrire");
    await page.locator(".zone-notes textarea").click();
    await page.keyboard.press("Control+End");
    await page.keyboard.type("\n\nVoir [[CMP-0");
    if (!(await page.waitForSelector(".liens-propositions >> text=Comparaison", { timeout: 3000 }).catch(() => null))) bad("[[CMP… proposé");
    for (const e of errors) bad(e);
    await ctx.close();
  }

  // The manuscript's PDF and figures (the demonstration's Word file and its PDF, public/demo):
  // the PDF drawn with its search, the figures with captions and resolution, the larger view,
  // the zip.
  for (const [name, opts] of [
    ["PC", { viewport: { width: 1366, height: 860 } }],
    ["téléphone (sombre)", { ...devices["Pixel 5"], colorScheme: "dark" }],
  ]) {
    const ctx = await browser.newContext({ ...opts, serviceWorkers: "block", acceptDownloads: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    const axe = async (what) => {
      await page.evaluate(AXE);
      const violations = await page.evaluate(async () =>
        (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => `${v.id} (${v.nodes.length}) : ${v.nodes[0]?.target.join(" ")}`),
      );
      for (const v of violations) fail(`manuscrit, PDF et figures ${name} ${what} : accessibilité ${v}`);
    };
    await page.goto(BASE + "#/manuscrits/these");
    await page.waitForSelector(".ms-media");
    await page.click(".ms-media [role=tab] >> text=PDF");
    if (!(await page.waitForSelector(".ms-pdf-pages .pdf-page canvas:not(.en-cours)", { timeout: 15000 }).catch(() => null))) fail(`manuscrit ${name} : le PDF ne s'affiche pas`);
    const pages = (await page.locator(".ms-pdf-page .discret").innerText().catch(() => "")).trim();
    if (pages !== "/ 4") fail(`manuscrit ${name} : nombre de pages (${pages})`);
    await page.fill(".ms-pdf-chercher input", "éprouvette");
    await page.waitForFunction(() => /^1 \/ \d+$/.test(document.querySelector(".ms-pdf-compte")?.textContent ?? ""), null, { timeout: 8000 }).catch(() => fail(`manuscrit ${name} : recherche dans le PDF`));
    if (!(await page.waitForSelector(".ms-pdf-pages .trouve.courant", { timeout: 8000 }).catch(() => null))) fail(`manuscrit ${name} : passage trouvé non surligné`);
    await axe("PDF");
    await page.click(".ms-media [role=tab] >> text=Figures");
    await page.waitForSelector(".ms-figure", { timeout: 10000 }).catch(() => fail(`manuscrit ${name} : pas de figures`));
    const figs = await page.locator(".ms-figure-texte strong").allInnerTexts();
    if (figs.join("|") !== "Figure 1|Figure 2|Figure 3|Figure 4|Figure 5") fail(`manuscrit ${name} : figures (${figs.join("|")})`);
    const badges = await page.locator(".ms-figure-pied .badge").allInnerTexts();
    if (badges.join("|") !== "300 dpi|180 dpi à la taille imprimée (journaux : 300)|vectoriel|300 dpi") fail(`manuscrit ${name} : résolutions (${badges.join("|")})`);
    const shown = await page.evaluate(() => [...document.querySelectorAll(".ms-figure-vignette img")].filter((i) => i.complete && i.naturalWidth > 0).length);
    if (shown !== 5) fail(`manuscrit ${name} : vignettes affichées (${shown})`);
    await axe("figures");
    await page.click(".ms-figure-vignette >> nth=0");
    await page.waitForSelector(".feuille .ms-figure-vue img");
    await page.keyboard.press("ArrowRight");
    const title = await page.locator(".feuille-tete h2").innerText();
    if (title !== "Figure 2 (2 / 5)") fail(`manuscrit ${name} : flèche vers la figure suivante (${title})`);
    await axe("figure agrandie");
    await page.keyboard.press("Escape");
    const [zip] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }), page.click("text=Tout en .zip")]).catch(() => [null]);
    if (zip?.suggestedFilename() !== "Figures - These_demonstration.zip") fail(`manuscrit ${name} : zip (${zip?.suggestedFilename()})`);
    for (const e of errors) fail(`manuscrit, PDF et figures ${name} : ${e}`);
    await ctx.close();
  }

  // The sources of the manuscript's figures (0.83.0): the summary and the badges of the demonstration,
  // the suggestion accepted in one click, a Python script and an Excel link attached by hand,
  // « Ouvrir dans Excel » pointing to ms-excel:ofe|u|https://… (never followed here: a custom
  // scheme), the data of the Excel chart kept in the Word file, the sources in legendes.txt. The
  // OneDrive links are never fetched.
  for (const [name, opts] of [
    ["PC", { viewport: { width: 1366, height: 860 } }],
    ["téléphone (sombre)", { ...devices["Pixel 5"], colorScheme: "dark" }],
  ]) {
    const ctx = await browser.newContext({ ...opts, serviceWorkers: "block", acceptDownloads: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("request", (r) => /1drv\.ms|sharepoint\.com|onedrive\.live\.com/.test(r.url()) && errors.push(`requête vers OneDrive : ${r.url()}`));
    const bad = (m) => fail(`sources des figures ${name} : ${m}`);
    try {
      const axe = async (what) => {
        await page.evaluate(AXE);
        const violations = await page.evaluate(async () =>
          (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => `${v.id} (${v.nodes.length}) : ${v.nodes[0]?.target.join(" ")}`),
        );
        for (const v of violations) bad(`${what} : accessibilité ${v}`);
      };
      const bilan = () => page.locator(".ms-figures-bilan").innerText();
      const badgesOf = (n) => page.locator(`.ms-figure >> nth=${n} >> .ms-figure-sources .badge`).allInnerTexts();
      await page.goto(BASE + "#/manuscrits/these");
      await page.waitForSelector(".ms-media");
      await page.click(".ms-media [role=tab] >> text=Figures");
      await page.waitForSelector(".ms-figure", { timeout: 10000 }).catch(() => bad("pas de figures"));
      if ((await bilan()) !== "5 figures · 3 avec leur source · 2 sans") bad(`bilan ${await bilan()}`);
      if ((await badgesOf(2)).join("|") !== "PowerPoint") bad(`badges figure 3 : ${(await badgesOf(2)).join("|")}`);
      if ((await badgesOf(3)).join("|") !== "Excel|Graphique Excel") bad(`badges figure 4 : ${(await badgesOf(3)).join("|")}`);
      if ((await badgesOf(4)).join("|") !== "Python|Plus ancienne que son script") bad(`badges figure 5 : ${(await badgesOf(4)).join("|")}`);
      // The filter.
      await page.click(".ms-figures-sources [role=radio] >> text=Sans source");
      const sans = await page.locator(".ms-figure-texte strong").allInnerTexts();
      if (sans.join("|") !== "Figure 1|Figure 2") bad(`filtre sans source ${sans.join("|")}`);
      await page.click(".ms-figures-sources [role=radio] >> text=Toutes");
      await axe("figures et leurs sources");
      // The suggestion: figure 1 looks like the campaign's « Courbe maîtresse » figure, one click.
      const sugg = page.locator(".ms-figure >> nth=0 >> .ms-figure-suggestion");
      if (!(await sugg.innerText().catch(() => "")).includes("Courbe maîtresse de |E*| à 15 °C")) bad("pas de suggestion pour la figure 1");
      if (await page.locator(".ms-figure >> nth=1 >> .ms-figure-suggestion").count()) bad("suggestion inattendue pour la figure 2");
      await sugg.locator("button >> text=Rattacher").click();
      await page.waitForFunction(() => document.querySelector(".ms-figures-bilan")?.textContent === "5 figures · 4 avec leur source · 1 sans", null, { timeout: 5000 }).catch(() => null);
      if ((await bilan()) !== "5 figures · 4 avec leur source · 1 sans") bad(`bilan après la suggestion ${await bilan()}`);
      if ((await badgesOf(0)).join("|") !== "Python") bad(`badges figure 1 après la suggestion : ${(await badgesOf(0)).join("|")}`);
      // Figure 2: a Python script and an Excel link, by hand.
      await page.click(".ms-figure >> nth=1 >> button:has-text('Source…')");
      await page.waitForSelector(".feuille .fs-types");
      await axe("dialogue Source…");
      await page.selectOption(".fs-formulaire select", "campagnes/serie-a/scripts/sigma_t.py");
      await page.click(".feuille-pied >> text=Ajouter la source");
      await page.waitForSelector(".feuille .fs-source >> text=sigma_t.py", { timeout: 3000 }).catch(() => bad("script ajouté"));
      await page.click(".fs-types [role=radio] >> text=Lien OneDrive");
      await page.fill(".fs-formulaire input[type=url]", "http://1drv.ms/x/s!AkE2eTest");
      if (!(await page.locator(".fs-formulaire .erreur").innerText().catch(() => "")).includes("https://")) bad("lien http non refusé");
      if (!(await page.locator(".feuille-pied .bouton.principal").isDisabled())) bad("Ajouter permis avec un lien refusé");
      await page.fill(".fs-formulaire input[type=url]", "https://1drv.ms/x/s!AkE2eTest");
      if (!(await page.locator(".fs-formulaire").innerText()).includes("s'ouvre dans Excel")) bad("lien Excel non reconnu");
      await page.fill(".fs-formulaire label:has-text('Note') input", "onglet E3");
      await page.click(".feuille-pied >> text=Ajouter la source");
      await page.waitForSelector(".feuille .fs-source a[data-office=excel]", { timeout: 3000 }).catch(() => bad("lien Excel ajouté"));
      await axe("dialogue Source… avec deux sources");
      await page.keyboard.press("Escape");
      await page.waitForSelector(".feuille", { state: "detached" });
      if ((await bilan()) !== "5 figures · toutes avec leur source") bad(`bilan après l'ajout ${await bilan()}`);
      // sigma_t.py made a figure after the Word file was saved: figure 2 is now older than its script too.
      if ((await badgesOf(1)).join("|") !== "Python|Excel|Plus ancienne que son script") bad(`badges figure 2 : ${(await badgesOf(1)).join("|")}`);
      // Kept (in the Carnet's files): still there after a reload.
      await page.reload();
      await page.waitForSelector(".ms-figure", { timeout: 10000 });
      if ((await bilan()) !== "5 figures · toutes avec leur source") bad(`bilan après rechargement ${await bilan()}`);
      // The larger view of figure 2: the actions of its sources.
      await page.click(".ms-figure-vignette >> nth=1");
      await page.waitForSelector(".feuille .fs-source");
      const excel = page.locator(".feuille a[data-office=excel]");
      if ((await excel.getAttribute("href")) !== "ms-excel:ofe|u|https://1drv.ms/x/s!AkE2eTest") bad(`Ouvrir dans Excel : ${await excel.getAttribute("href")}`);
      if ((await excel.innerText()) !== "Ouvrir dans Excel") bad(`libellé ${await excel.innerText()}`);
      const web = page.locator(".feuille a:has-text('Ouvrir dans le navigateur')");
      if ((await web.getAttribute("href")) !== "https://1drv.ms/x/s!AkE2eTest" || (await web.getAttribute("target")) !== "_blank" || !(await web.getAttribute("rel"))?.includes("noopener")) bad("Ouvrir dans le navigateur");
      const run = await page.locator(".feuille a:has-text('Relancer')").getAttribute("href");
      if (run !== "#/python?script=campagnes%2Fserie-a%2Fscripts%2Fsigma_t.py&executer=1") bad(`Relancer ${run}`);
      if (!(await page.locator(".feuille").innerText()).includes("onglet E3")) bad("note de la source");
      await axe("figure agrandie et ses sources");
      // Figure 1: the Carnet figure opens, with its own « Ouvrir le script ».
      await page.keyboard.press("ArrowLeft");
      await page.click(".feuille button:has-text('Voir la figure')");
      await page.waitForSelector(".feuille img.figure-grande", { timeout: 3000 }).catch(() => bad("la figure du Carnet ne s'ouvre pas"));
      if ((await page.locator(".feuille-tete h2").innerText()) !== "Courbe maîtresse de |E*| à 15 °C") bad(`figure du Carnet : ${await page.locator(".feuille-tete h2").innerText()}`);
      await page.keyboard.press("Escape");
      // Figure 4, the Excel chart: its data, from the Word file.
      await page.click(".ms-figure-vignette >> nth=3");
      await page.waitForSelector(".feuille .ms-figure-dedans");
      if (!(await page.locator(".feuille .ms-figure-dedans").innerText()).includes("Graphique Excel — données incluses")) bad("graphique Excel non reconnu");
      const [xlsx] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }), page.click(".feuille-pied >> text=Télécharger les données")]).catch(() => [null]);
      // (Headless Chromium names a download with accents « download »: the content is what is checked.)
      if (!xlsx) bad("données du graphique : pas de téléchargement");
      else {
        const book = unzipSync(new Uint8Array(readFileSync(await xlsx.path())));
        if (!strFromU8(book["xl/worksheets/sheet1.xml"] ?? new Uint8Array()).includes("<v>29718</v>")) bad("contenu du classeur du graphique");
      }
      await page.keyboard.press("Escape");
      // The .zip: legendes.txt lists the sources.
      const [zip] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }), page.click("text=Tout en .zip")]).catch(() => [null]);
      if (!zip) bad("pas de zip");
      else {
        const files = unzipSync(new Uint8Array(readFileSync(await zip.path())));
        const txt = strFromU8(files["legendes.txt"] ?? new Uint8Array());
        for (const want of ["Source : Script Python du Carnet : campagnes/serie-a/scripts/sigma_t.py", "Source : Excel : https://1drv.ms/x/s!AkE2eTest (onglet E3)", "Source : Figure du Carnet : campagnes/serie-a/figures/courbe-maitresse.svg", "Source : Graphique Excel — données incluses"])
          if (!txt.includes(want)) bad(`legendes.txt sans « ${want} »`);
        if (!Object.keys(files).some((n) => n.endsWith("(données).xlsx"))) bad("zip sans les données du graphique");
      }
    } finally {
      for (const e of errors) bad(e);
      await ctx.close();
    }
  }

  // The bibliography of a manuscript: the references its Zotero citations cite (and one marked by
  // hand), those not in the library, the .zip of their PDFs (numbered in citation order, BibTeX, RIS,
  // MANQUANTS.txt); « Citée dans » on a reference, marked and unmarked by hand; the Lectures filter.
  for (const [name, opts] of [
    ["PC", { viewport: { width: 1366, height: 860 } }],
    ["téléphone (sombre)", { ...devices["Pixel 5"], colorScheme: "dark" }],
  ]) {
    const ctx = await browser.newContext({ ...opts, serviceWorkers: "block", acceptDownloads: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    try {
      const axe = async (what) => {
        await page.evaluate(AXE);
        const violations = await page.evaluate(async () =>
          (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => `${v.id} (${v.nodes.length}) : ${v.nodes[0]?.target.join(" ")}`),
        );
        for (const v of violations) fail(`bibliographie ${name} ${what} : accessibilité ${v}`);
      };
      await page.goto(BASE + "#/manuscrits/these");
      await page.waitForSelector(".ms-biblio", { timeout: 8000 }).catch(() => fail(`bibliographie ${name} : pas de section sur la page du manuscrit`));
      const rows = await page.locator(".ms-biblio ol.biblio-liste > li a").allInnerTexts();
      if (rows.join("|") !== "Martin et al. (2019)|Bernard & Moreau (2017)|Dubois et al. (2021)|Garcia (2018)") fail(`bibliographie ${name} : références citées ${rows.join("|")}`);
      if ((await page.locator(".biblio-absentes li").count()) !== 2) fail(`bibliographie ${name} : citations pas dans la bibliothèque`);
      await page.waitForSelector(".ms-biblio .badge.vert", { timeout: 5000 }).catch(() => fail(`bibliographie ${name} : PDF sur cet appareil`));
      await axe("page du manuscrit");
      // The archive: what is there first, then the .zip.
      await page.click(".ms-biblio button:has-text('Télécharger les PDF')");
      await page.waitForSelector(".archive-bilan", { timeout: 8000 }).catch(() => fail(`bibliographie ${name} : le bilan de l'archive`));
      const bilan = await page.locator(".archive-bilan").innerText();
      if (!bilan.includes("2 PDF sur 4")) fail(`bibliographie ${name} : bilan ${bilan}`);
      await axe("archive");
      const [download] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.click(".feuille-pied .bouton.principal")]);
      const zip = unzipSync(new Uint8Array(readFileSync(await download.path())));
      const names = Object.keys(zip);
      const want = ["001 - Martin et al. 2019 - From small samples to full-scale structures - a review.pdf", "002 - Bernard & Moreau 2017 - A unified model for the linear behaviour of a family of materials.pdf", "bibliographie.bib", "bibliographie.ris", "MANQUANTS.txt"];
      if (names.join("|") !== want.join("|")) fail(`bibliographie ${name} : contenu de l'archive ${names.join("|")}`);
      if (!download.suggestedFilename().startsWith("PDF - These (demonstration) - ")) fail(`bibliographie ${name} : nom de l'archive ${download.suggestedFilename()}`);
      const manquants = strFromU8(zip["MANQUANTS.txt"] ?? new Uint8Array());
      if (!manquants.includes("003. Dubois") || !manquants.includes("Garcia") || !manquants.includes("Lambert") || !manquants.includes("10.5555/demo.2015.042")) fail(`bibliographie ${name} : MANQUANTS.txt`);
      if (zip[want[0]]?.length < 1000 || strFromU8(zip[want[0]].slice(0, 5)) !== "%PDF-") fail(`bibliographie ${name} : le PDF de l'archive`);
      if (!strFromU8(zip["bibliographie.bib"]).includes("Martin2019")) fail(`bibliographie ${name} : BibTeX`);
      await page.waitForSelector(".archive-pdf >> text=Archive prête", { timeout: 5000 }).catch(() => fail(`bibliographie ${name} : fin de l'archive`));
      await page.keyboard.press("Escape");
      // « Citée dans » on a reference: taken out by hand, put back.
      await page.goto(BASE + "#/lectures/BIB-003");
      await page.waitForSelector(".citee-dans");
      if ((await page.locator(".citee-dans .puce-manuscrit").allInnerTexts()).join("|") !== "Thèse (démonstration)") fail(`bibliographie ${name} : citée dans (fiche)`);
      await page.click(".citee-dans .lien-texte");
      await page.waitForSelector(".citee-choix input");
      await axe("citée dans…");
      await page.locator(".citee-choix input").first().uncheck();
      await page.waitForSelector(".citee-choix >> text=retirée à la main", { timeout: 3000 }).catch(() => fail(`bibliographie ${name} : retirer à la main`));
      await page.keyboard.press("Escape");
      if (await page.locator(".citee-dans .puce-manuscrit").count()) fail(`bibliographie ${name} : toujours citée après l'avoir retirée`);
      await page.click(".citee-dans .lien-texte");
      await page.locator(".citee-choix input").first().check();
      await page.keyboard.press("Escape");
      if ((await page.locator(".citee-dans .puce-manuscrit").count()) !== 1) fail(`bibliographie ${name} : remise à la main`);
      // Lectures: the filter, in the order of citation, a badge on each row.
      await page.goto(BASE + "#/lectures");
      await page.waitForSelector(".citees-filtre");
      await page.click(".citees-filtre a.puce-filtre");
      await page.waitForSelector(".citees-filtre a.actif");
      const listed = await page.locator(".liste .liste-titre").allInnerTexts();
      if (listed.length !== 4 || !listed[0].startsWith("Martin") || !listed[3].startsWith("Garcia") || (await page.locator(".liste .badge.citee").count()) !== 4) fail(`bibliographie ${name} : filtre Lectures ${JSON.stringify(listed)}`);
      if (!page.url().includes("citees=these")) fail(`bibliographie ${name} : le filtre n'est pas dans l'adresse`);
      await axe("filtre Lectures");
      // The works not in the library, added in one click: found at once.
      await page.goto(BASE + "#/manuscrits/these");
      await page.waitForSelector(".biblio-absentes");
      await page.click(".biblio-absentes button:has-text('Tout ajouter')");
      await page.waitForSelector(".ms-biblio [role=status]", { timeout: 5000 }).catch(() => fail(`bibliographie ${name} : tout ajouter`));
      if ((await page.locator(".biblio-absentes").count()) || (await page.locator(".ms-biblio ol.biblio-liste > li").count()) !== 6) fail(`bibliographie ${name} : les citations ajoutées ne sont pas retrouvées`);
    } finally {
      for (const e of errors) fail(`bibliographie ${name} : ${e}`);
      await ctx.close();
    }
  }

  // Python in the Carnet: the page (PC and phone), a script created, listed and deleted (into
  // .supprimes). Once, on the PC, a real run with Pyodide served by the site itself: print, an
  // error shown at its line, a matplotlib figure kept in the repository with its script.
  {
    const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).dependencies.pyodide;
    const assets = new URL(`../dist/pyodide/${version}/carnet-pyodide.json`, import.meta.url);
    const packaged = existsSync(assets) && Object.keys(JSON.parse(readFileSync(assets, "utf8")).packages).includes("matplotlib");
    if (!packaged) {
      if (process.env.CI) fail("python : Pyodide et matplotlib absents de dist/ (scripts/pyodide-assets.mjs n'a pas tourné)");
      else console.log("python : fichiers de Pyodide (avec matplotlib) absents de dist/ — exécution réelle non testée (npm run pyodide, puis npm run build)");
    }
    const fileIn = (page, path) =>
      page.evaluate(async (path) => {
        const db = await new Promise((r) => (indexedDB.open("carnet-demo", 1).onsuccess = (e) => r(e.target.result)));
        const rec = await new Promise((r) => (db.transaction("fichiers").objectStore("fichiers").get(path).onsuccess = (e) => r(e.target.result)));
        return rec && !rec.deleted ? rec.content : null;
      }, path);
    for (const [name, opts] of [
      ["PC", { viewport: { width: 1440, height: 860 } }],
      ["téléphone (sombre)", { ...devices["Pixel 5"], colorScheme: "dark" }],
    ]) {
      const ctx = await browser.newContext({ ...opts, locale: "fr-FR", timezoneId: "Europe/Paris", serviceWorkers: "block" });
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      page.on("dialog", (d) => void d.accept());
      const phone = name.startsWith("téléphone");
      const axe = async (what) => {
        await page.evaluate(AXE);
        const violations = await page.evaluate(async () =>
          (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => `${v.id} (${v.nodes.length}) : ${v.nodes[0]?.target.join(" ")}`),
        );
        for (const v of violations) fail(`python ${name} ${what} : accessibilité ${v}`);
      };
      if (phone) {
        await page.goto(BASE + "#/plus");
        await page.click('main a[href="#/python"]');
      } else {
        await page.goto(BASE + "#/");
        await page.waitForSelector("main .page");
        await page.keyboard.press("Control+k");
        await page.keyboard.type("python");
        await page.waitForSelector('[role="dialog"] >> text=Python', { timeout: 3000 }).catch(() => fail("python : absent de la palette (Ctrl+K)"));
        await page.waitForTimeout(200);
        await page.keyboard.press("Enter");
      }
      if (!(await page.waitForSelector(".code-editeur textarea", { timeout: 8000 }).catch(() => null))) fail(`python ${name} : la page ne s'ouvre pas`);
      if (!(await page.inputValue(".code-editeur textarea")).includes("Courbe maîtresse")) fail(`python ${name} : le script de la démonstration n'est pas ouvert`);
      await axe("page");
      // A new script, in no campaign: written from the template, opened, listed.
      await page.fill('input[aria-label="Nom du nouveau script"]', "Essai du test");
      await page.selectOption('select[aria-label="Campagne du nouveau script"]', "");
      await page.click('.python-nouveau button[type="submit"]');
      await page.waitForTimeout(300);
      if (!page.url().includes("script=scripts%2Fessai_du_test.py")) fail(`python ${name} : nouveau script non ouvert (${page.url()})`);
      if (!(await fileIn(page, "scripts/essai_du_test.py"))?.includes("import carnet")) fail(`python ${name} : nouveau script non enregistré`);
      const listed = phone ? await page.locator(".python-choix option").allInnerTexts() : await page.locator(".python-liste button").allInnerTexts();
      if (!listed.includes("essai_du_test.py") || !listed.includes("courbe_maitresse.py")) fail(`python ${name} : liste des scripts ${JSON.stringify(listed)}`);
      const area = page.locator(".code-editeur textarea");
      // Tab puts four spaces; the code typed is saved by itself.
      await area.fill("def f():");
      await area.press("End");
      await area.press("Enter");
      await area.type("return 1");
      if ((await area.inputValue()) !== "def f():\n    return 1") fail(`python ${name} : retrait après « : » (${JSON.stringify(await area.inputValue())})`);
      await page.waitForTimeout(1400);
      if ((await fileIn(page, "scripts/essai_du_test.py")) !== "def f():\n    return 1") fail(`python ${name} : le code tapé n'est pas enregistré`);

      // 0.86: colours, the help of carnet (Aide tab), suggestions and parameters without Python.
      if (!(await page.locator(".code-couleurs .t-kw").first().innerText().catch(() => "")).includes("def")) fail(`python ${name} : coloration absente`);
      const aligned = await page.evaluate(() => {
        const t = document.querySelector(".code-editeur textarea");
        const pre = document.querySelector(".code-couleurs");
        const a = getComputedStyle(t);
        const b = getComputedStyle(pre);
        return ["fontFamily", "fontSize", "lineHeight", "paddingTop", "paddingLeft", "tabSize", "whiteSpace"].filter((k) => a[k] !== b[k]);
      });
      if (aligned.length) fail(`python ${name} : le code coloré n'a pas les mêmes mesures que la zone de saisie (${aligned.join(", ")})`);
      await page.click('.python-onglets button:has-text("Aide")');
      await page.fill('input[aria-label="Chercher dans l\'aide Python"]', "figure");
      const first = page.locator(".aide-fonction").first();
      if (!(await first.innerText()).includes("carnet.figure(fig, nom")) fail(`python ${name} : aide, recherche « figure »`);
      if (!(await first.innerText()).includes("Dans le Carnet")) fail(`python ${name} : aide, « Dans le Carnet »`);
      await area.fill("x = 1\n");
      await area.press("Control+End");
      await page.click('button[aria-label="Insérer l\'exemple de carnet.figure dans le script"]');
      if (!(await area.inputValue()).includes('carnet.figure(fig, "sigma-T"')) fail(`python ${name} : « Insérer » l'exemple (${JSON.stringify(await area.inputValue())})`);
      await axe("aide");
      await area.fill("import carnet\n");
      await area.press("Control+End");
      await area.type("carnet.");
      await page.waitForSelector(".code-propositions [role=option]", { timeout: 3000 }).catch(() => fail(`python ${name} : pas de propositions après « carnet. »`));
      const proposed = await page.locator(".code-propositions [role=option] .code-nom").allInnerTexts();
      if (!proposed.includes("figure")) fail(`python ${name} : « figure » absent des propositions (${proposed.join(", ")})`);
      if ((await area.getAttribute("aria-activedescendant")) === null) fail(`python ${name} : aria-activedescendant absent`);
      await area.type("fig");
      if (!(await page.locator(".code-detail").innerText().catch(() => "")).includes("Enregistre une figure")) fail(`python ${name} : la doc en français de carnet.figure`);
      await axe("propositions");
      if (phone) await page.locator(".code-propositions [role=option]").first().tap();
      else await area.press("Tab");
      if (!(await area.inputValue()).endsWith("carnet.figure")) fail(`python ${name} : proposition non insérée (${JSON.stringify(await area.inputValue())})`);
      if (await page.locator(".code-propositions").count()) fail(`python ${name} : propositions encore ouvertes`);
      await area.type("(fig, ");
      const sig = await page.locator(".code-parametres").innerText().catch(() => "");
      if (!sig.includes("titre=") || (await page.locator(".code-parametres strong").innerText().catch(() => "")) !== "nom") fail(`python ${name} : paramètres de carnet.figure (${JSON.stringify(sig)})`);
      // Tab without suggestions still indents; Escape closes.
      await area.press("Escape");
      await area.fill("");
      await area.press("Tab");
      if ((await area.inputValue()) !== "    ") fail(`python ${name} : Tab sans propositions`);
      await area.fill("def f():\n    return 1");
      await page.waitForTimeout(1400);

      if (!phone && packaged) {
        const ran = async (code) => {
          await area.fill(code);
          await area.press("Control+Enter");
          for (let i = 0; i < 480 && !/^(Terminé|Erreur)/.test(await page.locator(".python-etat").innerText()); i++) await page.waitForTimeout(250);
          return page.locator(".python-etat").innerText();
        };
        const started = Date.now();
        const st = await ran('print("ok")\nimport matplotlib.pyplot as plt\nplt.plot([1, 2, 3], [1, 4, 9])\nplt.title("Carré du test")\nplt.show()\n');
        console.log(`python : premier lancement (téléchargement compris) en ${((Date.now() - started) / 1000).toFixed(1)} s`);
        if (!st.startsWith("Terminé")) fail(`python : exécution (${st})`);
        if (!(await page.locator(".python-console").innerText()).includes("ok")) fail("python : print(\"ok\") n'apparaît pas");
        if ((await page.locator(".python-figure img").count()) !== 1) fail("python : la figure matplotlib n'est pas montrée");
        await page.click(".python-figure >> text=Enregistrer la figure");
        await page.click(".python-figure form button[type=submit]");
        await page.waitForSelector(".python-enregistree", { timeout: 8000 }).catch(() => fail("python : figure non enregistrée"));
        const svg = await fileIn(page, "figures/carre-du-test.svg");
        const rec = JSON.parse((await fileIn(page, "figures/carre-du-test.json")) ?? "{}");
        if (!svg?.includes("<svg")) fail("python : SVG de la figure absent du dépôt");
        if (rec.script !== "scripts/essai_du_test.py" || rec.capture !== 1) fail(`python : fiche de la figure ${JSON.stringify(rec)}`);
        await axe("après exécution");
        // An error: where it is, the line marked.
        const err = await ran("x = 1\nprint(x / 0)\n");
        if (!err.startsWith("Erreur") || !(await page.locator(".python-erreur strong").innerText()).startsWith("Ligne 2 — ZeroDivisionError")) fail("python : erreur et sa ligne");
        if ((await page.locator(".code-gouttiere .erreur").innerText()) !== "2") fail("python : la ligne de l'erreur n'est pas marquée");
        // Excel with pandas: openpyxl (not in Pyodide, served by the site) loaded because the script reads Excel.
        const xl = await ran('import pandas as pd\npd.DataFrame({"T": [-10, -20], "sigma": [15, 32]}).to_excel("/tmp/essai.xlsx", index=False)\ndf = pd.read_excel("/tmp/essai.xlsx")\nprint("excel", df["sigma"].sum())\n');
        const xlOut = await page
          .waitForFunction(() => document.querySelector(".python-console")?.textContent?.includes("excel 47"), null, { timeout: 5000 })
          .then(() => true)
          .catch(() => false);
        if (!xl.startsWith("Terminé") || !xlOut) fail(`python : lire un fichier Excel avec pandas (${xl} ; sortie ${JSON.stringify((await page.locator(".python-console").innerText().catch(() => "")).slice(0, 300))})`);
        // The demonstration script: its figure goes to the campaign through carnet.figure.
        await page.click('.python-liste button:has-text("courbe_maitresse.py")');
        const demo = await ran(await area.inputValue());
        if (!demo.startsWith("Terminé")) fail(`python : script de la démonstration (${demo})`);
        if (!(await fileIn(page, "campagnes/serie-a/figures/courbe-maitresse.svg"))?.includes("Courbe maîtresse")) fail("python : carnet.figure n'a pas remplacé la figure de la campagne");
        if ((await page.locator(".python-figure").count()) !== 2) fail("python : les deux figures de la démonstration");
        await page.click('.python-liste button:has-text("essai_du_test.py")');

        // 0.86: the help of Python itself (jedi), once Python is loaded.
        const st2 = await ran("import numpy as np\nx = np.linspace(0, 1, 5)\n");
        if (!st2.startsWith("Terminé")) fail(`python : script numpy (${st2})`);
        await area.click();
        await area.press("Control+End");
        let t0 = Date.now();
        await area.type("np.lin");
        const offered = await page
          .waitForFunction(() => [...document.querySelectorAll(".code-propositions .code-nom")].some((e) => e.textContent === "linspace"), null, { timeout: 15000 })
          .then(() => true)
          .catch(() => false);
        console.log(`python : propositions de numpy (jedi, la première fois) en ${Date.now() - t0} ms`);
        if (!offered) fail("python : linspace pas proposé après np.lin");
        await area.press("Escape");
        await area.press("Enter");
        t0 = Date.now();
        await area.type("np.lin");
        await page.waitForFunction(() => [...document.querySelectorAll(".code-propositions .code-nom")].some((e) => e.textContent === "linspace"), null, { timeout: 5000 }).catch(() => null);
        console.log(`python : propositions de numpy (ensuite) en ${Date.now() - t0} ms`);
        await area.press("Escape");
        await area.type("space(0, ");
        t0 = Date.now();
        const sigText = await page
          .waitForSelector(".code-parametres", { timeout: 5000 })
          .then((e) => e.innerText())
          .catch(() => "");
        console.log(`python : paramètres de np.linspace en ${Date.now() - t0} ms`);
        if (!sigText.startsWith("linspace(start, stop") || (await page.locator(".code-parametres strong").innerText().catch(() => "")) !== "stop") fail(`python : paramètres de np.linspace (${JSON.stringify(sigText)})`);
        await area.press("Escape");
        for (let i = 0; i < 5; i++) await area.press("ArrowLeft");
        await area.press("F1");
        const doc = await page
          .waitForFunction(() => /evenly spaced/i.test(document.querySelector(".code-bulle")?.textContent ?? ""), null, { timeout: 8000 })
          .then(() => true)
          .catch(() => false);
        if (!doc) fail(`python : F1 sur linspace (${await page.locator(".code-bulle").innerText().catch(() => "rien")})`);
        await axe("aide de Python");
        await area.press("Escape");
        // A syntax error is marked before running.
        await area.fill("x = 1\nif x\n    print(x)\n");
        await page.waitForSelector(".code-syntaxe", { timeout: 6000 }).catch(() => fail("python : erreur de syntaxe pas signalée avant d'exécuter"));
        if ((await page.locator(".code-gouttiere .syntaxe").innerText().catch(() => "")) !== "2") fail("python : ligne de l'erreur de syntaxe");
        // A 1 000-line script stays fluid: time from a keystroke to the next frame.
        await area.fill(Array.from({ length: 1000 }, (_, i) => `x${i} = f"{np.sin(${i}):.2f}"  # ligne ${i}`).join("\n"));
        const ms = await page.evaluate(async () => {
          const t = document.querySelector(".code-editeur textarea");
          t.focus();
          t.setSelectionRange(5000, 5000);
          const times = [];
          for (let i = 0; i < 10; i++) {
            const s = performance.now();
            document.execCommand("insertText", false, "a");
            await new Promise((r) => requestAnimationFrame(() => r()));
            times.push(performance.now() - s);
          }
          return times.sort((a, b) => a - b)[5];
        });
        console.log(`python : une frappe dans un script de 1 000 lignes : ${ms.toFixed(1)} ms jusqu'à l'image suivante (médiane)`);
        if (ms > 100) fail(`python : frappe lente dans un script de 1 000 lignes (${ms.toFixed(0)} ms)`);
        await area.fill("def f():\n    return 1");
      }

      // Deleted: into .supprimes, gone from the list.
      await page.click('button[aria-label="Supprimer le script"]');
      await page.click('.feuille .bouton.danger-plein >> text=Supprimer le script');
      await page.waitForTimeout(300);
      if (!(await fileIn(page, "scripts/.supprimes/essai_du_test.py"))) fail(`python ${name} : script supprimé non rangé dans .supprimes`);
      if (await fileIn(page, "scripts/essai_du_test.py")) fail(`python ${name} : script supprimé encore là`);
      for (const e of errors) fail(`python ${name} : ${e}`);
      await ctx.close();
    }
  }

  // Highlights checked against the text of the PDF: one put three lines off its words (as a device
  // whose fonts set the text layer off would) is put back on them at the first opening; « Annuler »
  // puts it back where it was; the good ones are not touched.
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto(BASE + "#/");
    await page.waitForSelector("main .page");
    await page.waitForTimeout(500);
    const FILE = "bibliotheque/annotations/BIB-002.json";
    const zonesOf = (id) =>
      page.evaluate(
        async ([path, id]) => {
          const db = await new Promise((r) => (indexedDB.open("carnet-demo", 1).onsuccess = (e) => r(e.target.result)));
          const rec = await new Promise((r) => (db.transaction("fichiers").objectStore("fichiers").get(path).onsuccess = (e) => r(e.target.result)));
          return JSON.parse(rec.content).annotations.find((a) => a.id === id).zones;
        },
        [FILE, id],
      );
    const right = await zonesOf("demo0008");
    await page.evaluate(async (path) => {
      const db = await new Promise((r) => (indexedDB.open("carnet-demo", 1).onsuccess = (e) => r(e.target.result)));
      const store = () => db.transaction("fichiers", "readwrite").objectStore("fichiers");
      const rec = await new Promise((r) => (store().get(path).onsuccess = (e) => r(e.target.result)));
      const doc = JSON.parse(rec.content);
      const a = doc.annotations.find((x) => x.id === "demo0008");
      a.zones = a.zones.map(([x, y, w, h]) => [x, y + 0.05, w, h]);
      rec.content = JSON.stringify(doc);
      await new Promise((r) => (store().put(rec).onsuccess = r));
      localStorage.removeItem("carnet.demo.ancrage");
    }, FILE);
    await page.goto(BASE + "#/lire/BIB-002");
    await page.reload();
    const toast = await page.waitForSelector(".toast >> text=1 surlignage replacé sur le texte cité", { timeout: 15000 }).catch(() => null);
    if (!toast) fail("surlignages : le surlignage décalé n'est pas replacé");
    const back = await zonesOf("demo0008");
    if (Math.abs(back[0][1] - right[0][1]) > 0.005 || Math.abs(back[0][0] - right[0][0]) > 0.005) fail(`surlignages : replacé à côté (${JSON.stringify(back)} au lieu de ${JSON.stringify(right)})`);
    await page.click(".toast >> text=Annuler");
    await page.waitForTimeout(300);
    if (Math.abs((await zonesOf("demo0008"))[0][1] - (right[0][1] + 0.05)) > 0.001) fail("surlignages : « Annuler » ne remet pas le surlignage");
    // The other article: every highlight already on its words, nothing moved.
    await page.goto(BASE + "#/lire/BIB-001");
    await page.waitForSelector(".pdf-page canvas", { timeout: 15000 });
    await page.click("text=vérifier les surlignages");
    if (!(await page.waitForSelector(".toast >> text=/surlignages vérifiés : tous sur leur texte/", { timeout: 8000 }).catch(() => null))) fail("surlignages : un bon surlignage déplacé");
    for (const e of errors) fail(`surlignages : ${e}`);
    await ctx.close();
  }

  // A scanned PDF (the demonstration's Fournier1988.pdf, images only): the notice, the text
  // recognised on the device (OCR, page by page, with its progress), then found with Ctrl+F,
  // highlighted, searched among the PDFs of the device; on the PC, the copy with its text saved
  // and opened instead of the scan: its own text, no notice, no warning, the highlight in place.
  for (const [name, opts] of [
    ["PC", { viewport: { width: 1366, height: 860 } }],
    ["téléphone (sombre)", { ...devices["iPhone 13"], colorScheme: "dark" }],
  ]) {
    const ctx = await browser.newContext({ ...opts, locale: "fr-FR", serviceWorkers: "block", acceptDownloads: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    const axe = async (what) => {
      await page.evaluate(AXE);
      const violations = await page.evaluate(async () =>
        (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => `${v.id} (${v.nodes.length}) : ${v.nodes[0]?.target.join(" ")}`),
      );
      for (const v of violations) fail(`OCR ${name} ${what} : accessibilité ${v}`);
    };
    try {
      await page.goto(BASE + "#/lire/BIB-005");
      await page.waitForSelector(".lecteur-ocr", { timeout: 15000 }).catch(() => fail(`OCR ${name} : pas d'avis « PDF scanné »`));
      if (!(await page.locator(".lecteur-ocr").innerText()).includes("Ce PDF est une image")) fail(`OCR ${name} : texte de l'avis`);
      if ((await page.inputValue(".lecteur-ocr select")) !== "fra") fail(`OCR ${name} : langue proposée (titre français)`);
      if (await page.locator('.pdf-page[data-page="1"] .textLayer span').count()) fail(`OCR ${name} : du texte avant la reconnaissance`);
      await axe("avis");
      const started = Date.now();
      await page.click(".lecteur-ocr >> text=Reconnaître le texte (OCR)");
      const progress = await page.waitForSelector(".lecteur-ocr.en-cours progress", { timeout: 10000 }).catch(() => null);
      if (!progress) fail(`OCR ${name} : pas de barre d'avancement`);
      if (!(await page.waitForSelector(".lecteur-ocr.en-cours >> text=/Reconnaissance du texte : page [12] \\/ 2/", { timeout: 60000 }).catch(() => null))) fail(`OCR ${name} : « page n / 2 »`);
      if (!(await page.waitForSelector(".lecteur-ocr.fait", { timeout: 120000 }).catch(() => null))) fail(`OCR ${name} : la reconnaissance ne finit pas`);
      console.log(`  OCR ${name} : 2 pages en ${((Date.now() - started) / 1000).toFixed(1)} s (moteur compris)`);
      if (!(await page.locator(".lecteur-ocr").innerText()).includes("Texte reconnu sur 2 pages")) fail(`OCR ${name} : bilan`);
      await page.waitForSelector('.pdf-page[data-page="1"] .textLayer span', { timeout: 8000 }).catch(() => fail(`OCR ${name} : pas de calque de texte après la reconnaissance`));
      await axe("texte reconnu");
      // Ctrl+F finds the words read.
      await page.keyboard.press("Control+f");
      await page.fill(".lecteur-chercher input", "fissures transversales");
      await page.waitForFunction(() => /^1 \/ 2$/.test(document.querySelector(".lecteur-chercher-compte")?.textContent ?? ""), null, { timeout: 8000 }).catch(() => fail(`OCR ${name} : recherche Ctrl+F dans le texte reconnu`));
      if (!(await page.waitForSelector(".pdf-page .trouve.courant", { timeout: 5000 }).catch(() => null))) fail(`OCR ${name} : passage trouvé non surligné`);
      await page.keyboard.press("Escape");
      // A passage of the recognised text selected and highlighted.
      const picked = await page.evaluate(() => {
        const spans = [...document.querySelectorAll('.pdf-page[data-page="1"] .textLayer span')];
        const i = spans.findIndex((x) => x.textContent === "fissuration");
        const a = spans[i];
        const b = spans[i + 2];
        if (!a || !b) return null;
        a.scrollIntoView({ block: "center" });
        const r = document.createRange();
        r.setStart(a.firstChild, 0);
        r.setEnd(b.firstChild, b.textContent.length);
        getSelection().removeAllRanges();
        getSelection().addRange(r);
        return getSelection().toString();
      });
      if (picked !== "fissuration thermique") fail(`OCR ${name} : sélection ${JSON.stringify(picked)}`);
      await page.waitForSelector(".selection-barre", { timeout: 3000 }).catch(() => fail(`OCR ${name} : barre de surlignage absente`));
      await page.click('.selection-barre [aria-label="Surligner : À citer"]').catch(() => fail(`OCR ${name} : surligner`));
      if (!(await page.waitForSelector('.pdf-page[data-page="1"] .surligne', { timeout: 3000 }).catch(() => null))) fail(`OCR ${name} : surlignage affiché`);
      const box = await page.evaluate(() => {
        const s = document.querySelector('.pdf-page[data-page="1"] .surligne')?.getBoundingClientRect();
        const w = [...document.querySelectorAll('.pdf-page[data-page="1"] .textLayer span')].find((x) => x.textContent === "fissuration")?.getBoundingClientRect();
        return s && w ? Math.abs(s.left - w.left) + Math.abs(s.top - w.top) : 999;
      });
      if (box > 6) fail(`OCR ${name} : surlignage à côté des mots (${box.toFixed(1)} px)`);
      if (name === "PC") {
        // Among the PDFs of the device: the recognised text is searched too.
        await page.goto(BASE + "#/recherche?q=" + encodeURIComponent("fissures transversales"));
        await page.click("text=/dans le texte des \\d+ PDF de cet appareil/").catch(() => fail("OCR : recherche dans les PDF non proposée"));
        if (!(await page.waitForSelector(".pdf-resultat >> text=Fournier", { timeout: 15000 }).catch(() => null))) fail("OCR : le texte reconnu n'est pas cherché avec les autres PDF");
        // The copy with its text: same pages, same fingerprint; opened instead of the scan.
        await page.goto(BASE + "#/lire/BIB-005");
        await page.waitForSelector(".lecteur-ocr.fait", { timeout: 15000 });
        const [download] = await Promise.all([page.waitForEvent("download", { timeout: 20000 }), page.click("text=Enregistrer le PDF avec son texte")]);
        if (download.suggestedFilename() !== "Fournier1988 (texte reconnu).pdf") fail(`OCR : nom de la copie ${download.suggestedFilename()}`);
        const copy = readFileSync(await download.path());
        if (strFromU8(copy.slice(0, 5)) !== "%PDF-") fail("OCR : la copie n'est pas un PDF");
        await page.click("text=l'oublier ici");
        await page.setInputFiles(".lecteur-ouvrir input[type=file]", { name: "Fournier1988 (texte reconnu).pdf", mimeType: "application/pdf", buffer: copy });
        await page.waitForSelector('.pdf-page[data-page="1"] .textLayer span', { timeout: 15000 }).catch(() => fail("OCR : la copie n'a pas de texte"));
        await page.waitForTimeout(1500);
        if (await page.isVisible(".lecteur-ocr")) fail("OCR : avis de scan sur la copie avec son texte");
        if (await page.isVisible(".lecteur-alerte")) fail("OCR : la copie passe pour un autre PDF");
        if (!(await page.locator('.pdf-page[data-page="1"] .surligne').count())) fail("OCR : surlignage perdu sur la copie");
        if (!(await page.locator('.pdf-page[data-page="1"] .textLayer span', { hasText: "fissuration" }).count())) fail("OCR : texte de la copie");
      }
    } catch (e) {
      fail(`OCR ${name} : ${e}`);
    }
    for (const e of errors) fail(`OCR ${name} : ${e}`);
    await ctx.close();
  }

  // The year in review: every card, the count-up reaches its value, the poster downloads as a PNG.
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block", acceptDownloads: true });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => fail(`ta thèse cette année : ${e.message}`));
    await page.clock.install({ time: new Date("2026-12-10T09:00:00") });
    await page.goto(BASE + "#/tableau");
    await page.click("text=Ta thèse en 2026");
    await page.waitForSelector(".annee-ouverture >> text=Ta thèse en 2026");
    for (const t of ["jours de travail", "jours d'affilée", "Ton jour", "Ton meilleur mois"]) if (!(await page.isVisible(`main >> text=${t}`))) fail(`ta thèse cette année : « ${t} »`);
    await page.locator(".annee-fin").scrollIntoViewIfNeeded();
    await page.clock.runFor(3000);
    const days = await page.locator(".annee-creme .annee-nombre").first().innerText();
    if (!/^\d+$/.test(days.trim()) || days.trim() === "0") fail(`ta thèse cette année : le compteur arrive à sa valeur (${days})`);
    const [img] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }), page.click("text=Télécharger l'image")]);
    if (!img.suggestedFilename().endsWith(".png")) fail(`ta thèse cette année : image PNG (${img.suggestedFilename()})`);
    await ctx.close();
  }

  // Three years of data (?demo=grand): every main page within a (generous) time budget.
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => fail(`trois ans de données : ${e}`));
    await page.goto(`http://localhost:${PORT}/?demo=grand#/`);
    await page.waitForSelector("main .page", { timeout: 60000 });
    for (const hash of ["#/", "#/semaine", "#/frise", "#/tableau", "#/rapport", "#/lectures", "#/etat-de-l-art", "#/campagnes", "#/journal", "#/recherche?q=rupture", "#/bilan"]) {
      const ms = await page.evaluate(async (h) => {
        const start = performance.now();
        location.hash = h.slice(1);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        for (let i = 0; i < 100 && !document.querySelector("main .page"); i++) await new Promise((r) => setTimeout(r, 20));
        return performance.now() - start;
      }, hash);
      if (ms > 2000) fail(`trois ans de données : ${hash} met ${Math.round(ms)} ms à s'afficher`);
    }
    await ctx.close();
  }

  // Deleting (0.84.0): a manuscript, a campaign and a reference, in a fresh demo (its own
  // context); the confirmation says what goes and what still points to it; « Annuler » and
  // « Supprimés récemment » put everything back (the demo has no repository: `.supprimes`).
  for (const [name, opts] of [
    ["PC", { viewport: { width: 1366, height: 860 } }],
    ["téléphone (sombre)", { ...devices["iPhone 13"], colorScheme: "dark" }],
  ]) {
    const ctx = await browser.newContext({ ...opts, locale: "fr-FR", timezoneId: "Europe/Paris", serviceWorkers: "block" });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    const where = `supprimer ${name}`;
    const axe = async (what) => {
      await page.evaluate(AXE);
      const violations = await page.evaluate(async () =>
        (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => `${v.id} (${v.nodes.length}) : ${v.nodes[0]?.target.join(" ")}`),
      );
      for (const v of violations) fail(`${where} ${what} : accessibilité ${v}`);
    };
    const sheet = () => page.locator(".feuille").last();
    const confirmIt = () => page.click(".feuille .danger-plein");
    const hash = (h) => page.waitForFunction((x) => location.hash === x, h, { timeout: 5000 }).then(
      () => true,
      () => false,
    );
    try {
      // A manuscript: the whole folder, then « Annuler » at once.
      await page.goto(BASE + "#/manuscrits/these");
      await page.click("text=Supprimer le manuscrit…");
      const ms = await sheet().innerText();
      if (!ms.includes("Ce qui part : le plan") || !ms.includes("7 fichiers") || !ms.includes("Supprimés récemment")) fail(`${where} : confirmation du manuscrit (${JSON.stringify(ms.slice(0, 160))})`);
      if (!(await page.isVisible('.feuille button:has-text("Supprimer le manuscrit « Thèse (démonstration) »")'))) fail(`${where} : le bouton ne nomme pas le manuscrit`);
      await axe("confirmation");
      await confirmIt();
      if (!(await hash("#/manuscrits"))) fail(`${where} : pas de retour à la liste des manuscrits`);
      if (await page.isVisible("main >> text=Thèse (démonstration)")) fail(`${where} : le manuscrit est encore dans la liste`);
      await page.waitForSelector(".toast >> text=supprimé", { timeout: 3000 }).catch(() => fail(`${where} : pas de message après la suppression`));
      await axe("message Annuler");
      await page.click(".toast >> text=Annuler");
      if (!(await hash("#/manuscrits/these"))) fail(`${where} : « Annuler » ne rouvre pas le manuscrit`);
      if (!(await page.waitForSelector("h1 >> text=Thèse (démonstration)", { timeout: 5000 }).catch(() => null))) fail(`${where} : « Annuler » ne remet pas le manuscrit`);
      // The same from the list of manuscripts (its bin at the end of the line): « Annuler » stays on the list.
      await page.goto(BASE + "#/manuscrits");
      await page.click('button[aria-label="Supprimer le manuscrit Thèse (démonstration)…"]');
      if (!(await page.isVisible('.feuille button:has-text("Supprimer le manuscrit « Thèse (démonstration) »")'))) fail(`${where} : confirmation depuis la liste des manuscrits`);
      await confirmIt();
      if (!(await page.waitForSelector("main >> text=Thèse (démonstration)", { state: "detached", timeout: 3000 }).then(() => true, () => false))) fail(`${where} : supprimé depuis la liste, le manuscrit y est encore`);
      await page.click(".toast >> text=Annuler");
      if (!(await page.waitForSelector("main .ms-ligne >> text=Thèse (démonstration)", { timeout: 5000 }).catch(() => null))) fail(`${where} : « Annuler » ne remet pas le manuscrit dans la liste`);
      if (!(await hash("#/manuscrits"))) fail(`${where} : « Annuler » depuis la liste quitte la liste`);

      // A campaign: hypotheses and a manuscript figure still point to it.
      await page.goto(BASE + "#/campagnes/serie-a");
      await page.click("text=Supprimer la campagne…");
      const cs = await sheet().innerText();
      if (!/mentionnée dans 2 hypothèses, 1 figure de manuscrit et 1 note/.test(cs) || !cs.includes("Hypothèse H1.1")) fail(`${where} : dépendances de la campagne (${JSON.stringify(cs.slice(0, 240))})`);
      await confirmIt();
      if (!(await hash("#/campagnes"))) fail(`${where} : pas de retour aux campagnes`);
      if (await page.isVisible("main >> text=Série A")) fail(`${where} : la campagne est encore dans la liste`);

      // A reference: cited in a paragraph, hypotheses, a comparison, a manuscript.
      await page.goto(BASE + "#/lectures/BIB-001");
      await page.click("text=Supprimer la référence…");
      const rs = await sheet().innerText();
      if (!/Elle est citée dans 1 paragraphe d'état de l'art, 2 hypothèses, 1 comparaison, 1 bibliographie de manuscrit/.test(rs)) fail(`${where} : dépendances de la référence (${JSON.stringify(rs.slice(0, 300))})`);
      if (!(await page.isVisible('.feuille a:has-text("Comparaison « Protocole")'))) fail(`${where} : lien vers la comparaison`);
      await axe("confirmation avec dépendances");
      await confirmIt();
      if (!(await hash("#/lectures"))) fail(`${where} : pas de retour aux lectures`);
      // What pointed to it does not break: « supprimée », and « Remettre » from there.
      await page.goto(BASE + "#/questions/HYP-001");
      await page.waitForSelector(".piece >> text=supprimée", { timeout: 5000 }).catch(() => fail(`${where} : la pièce ne dit pas « supprimée »`));
      await axe("pièce supprimée");
      await page.goto(BASE + "#/lectures/BIB-001");
      if (!(await page.waitForSelector("text=Cette référence a été supprimée", { timeout: 5000 }).catch(() => null))) fail(`${where} : ancienne adresse de la référence`);

      // « Supprimés récemment »: one line per deletion; « Remettre » puts every file back.
      await page.goto(BASE + "#/a-regler");
      await page.waitForSelector(".corbeille-ligne", { timeout: 5000 });
      const lines = await page.locator(".corbeille .corbeille-ligne").allInnerTexts();
      if (lines.length !== 2 || !lines.some((l) => l.includes("Campagne « Série A »") && l.includes("12 fichiers")) || !lines.some((l) => l.includes("Référence « Bernard & Moreau (2017) »")))
        fail(`${where} : « Supprimés récemment » (${JSON.stringify(lines)})`);
      if (!(await page.isVisible("text=rangé dans le dossier .supprimes"))) fail(`${where} : sans dépôt, le dossier .supprimes n'est pas dit`);
      await axe("supprimés récemment");
      for (const t of ["Série A", "Bernard & Moreau"]) await page.locator(".corbeille-ligne", { hasText: t }).locator("text=Remettre").click();
      await page.waitForFunction(() => !document.querySelector(".corbeille .corbeille-ligne"), null, { timeout: 5000 }).catch(() => fail(`${where} : les lignes restent après « Remettre »`));
      await page.goto(BASE + "#/campagnes");
      if (!(await page.waitForSelector("main >> text=Série A", { timeout: 5000 }).catch(() => null))) fail(`${where} : campagne non remise`);
      await page.goto(BASE + "#/campagnes/serie-a");
      if ((await page.locator(".figures img").count()) !== 3) fail(`${where} : les figures de la campagne ne sont pas toutes remises`);
      await page.goto(BASE + "#/questions/HYP-001");
      await page.waitForTimeout(300);
      if (await page.isVisible(".piece >> text=supprimée")) fail(`${where} : la pièce reste « supprimée » après « Remettre »`);
    } catch (e) {
      fail(`${where} : ${e}`);
    }
    for (const e of errors) fail(`${where} : ${e}`);
    await ctx.close();
  }

  // Deleting with a repository linked: the files sent are deleted (git keeps them); another
  // device sees the deletion in « Supprimés récemment » and puts the whole folder back.
  {
    const gh = new FakeGitHub();
    const plan = JSON.stringify({ titre: "Article test", type: "article", parties: [] }, null, 2) + "\n";
    gh.push({ ".carnet.json": "{}\n", "manuscrits/article/manuscrit.json": plan, "manuscrits/article/progression.json": "[]\n" }, "Carnet : manuscrit (PC)", "2026-12-01T09:00:00Z");
    const device = async (d) => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: "fr-FR", timezoneId: "Europe/Paris", serviceWorkers: "block" });
      await ctx.addInitScript((x) => localStorage.setItem("carnet.reglages", JSON.stringify({ owner: "lucas", repo: "donnees", branch: "main", token: "jeton-de-test", device: x })), d);
      await ctx.route("https://api.github.com/**", (r) => gh.handle(r));
      const page = await ctx.newPage();
      page.on("pageerror", (e) => fail(`supprimer, dépôt relié (${d}) : ${e}`));
      return { ctx, page };
    };
    const pc = await device("PC");
    await pc.page.goto(`http://localhost:${PORT}/#/manuscrits/article`);
    if (!(await pc.page.waitForSelector("h1 >> text=Article test", { timeout: 8000 }).catch(() => null))) fail("supprimer, dépôt relié : le manuscrit du dépôt n'arrive pas");
    await pc.page.click("text=Supprimer le manuscrit…");
    await pc.page.click(".feuille .danger-plein");
    for (let i = 0; i < 50 && gh.content("manuscrits/article/manuscrit.json") !== undefined; i++) await pc.page.waitForTimeout(200);
    if (gh.content("manuscrits/article/manuscrit.json") !== undefined) fail("supprimer, dépôt relié : suppression non envoyée");
    if ([...(gh.head?.files.keys() ?? [])].some((p) => p.startsWith(".supprimes/2"))) fail("supprimer, dépôt relié : copie dans .supprimes alors que l'historique la garde");
    if (!gh.content(".supprimes/journal.json")?.includes("Article test")) fail("supprimer, dépôt relié : journal des suppressions");
    await pc.ctx.close();
    const tel = await device("TEL");
    await tel.page.goto(`http://localhost:${PORT}/#/a-regler`);
    const line = tel.page.locator(".corbeille-ligne", { hasText: "Manuscrit « Article test »" });
    if (!(await line.waitFor({ timeout: 8000 }).then(() => true, () => false))) fail("supprimer, dépôt relié : l'autre appareil ne voit pas la suppression");
    else {
      if (!(await line.innerText()).includes("2 fichiers")) fail("supprimer, dépôt relié : nombre de fichiers");
      await line.locator("text=Remettre").click();
      for (let i = 0; i < 50 && gh.content("manuscrits/article/progression.json") === undefined; i++) await tel.page.waitForTimeout(200);
      if (gh.content("manuscrits/article/manuscrit.json") !== plan || gh.content("manuscrits/article/progression.json") !== "[]\n") fail("supprimer, dépôt relié : le dossier n'est pas remis depuis l'historique");
    }
    await tel.ctx.close();
  }

  // Connected to a repository (a fake GitHub): sync, earlier versions of a note, deleted files.
  {
    const gh = new FakeGitHub();
    const day = "2026-11-20";
    const note = (t) => `# vendredi 20 novembre 2026\n\n## À faire\n\n## Notes\n\n${t}\n`;
    gh.push({ ".carnet.json": "{}\n", [`journal/${day}.md`]: note("Première version de la note.") }, "Carnet : journal (PC)", "2026-11-20T09:00:00Z");
    gh.push({ [`journal/${day}.md`]: note("Deuxième version, réécrite."), "boite/2026-11-20-100000.md": "Capture à ne pas perdre\n" }, "Carnet : journal, boîte (téléphone)", "2026-11-20T12:00:00Z");
    gh.push({ "boite/2026-11-20-100000.md": null }, "Carnet : boîte (PC)", "2026-11-20T18:00:00Z");
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: "fr-FR", timezoneId: "Europe/Paris", serviceWorkers: "block" });
    await ctx.addInitScript(() => localStorage.setItem("carnet.reglages", JSON.stringify({ owner: "lucas", repo: "donnees", branch: "main", token: "jeton-de-test", device: "PC-TEST" })));
    await ctx.route("https://api.github.com/**", (r) => gh.handle(r));
    const page = await ctx.newPage();
    page.on("pageerror", (e) => fail(`dépôt relié : ${e}`));
    page.on("dialog", (d) => void d.accept());
    await page.goto(`http://localhost:${PORT}/#/jour/${day}`);
    if (!(await page.waitForSelector("text=Deuxième version, réécrite.", { timeout: 8000 }).catch(() => null))) fail("dépôt relié : la note du dépôt n'arrive pas");
    await page.click("text=Versions");
    await page.click(".versions-liste li:nth-child(2) button");
    if (!(await page.waitForSelector("text=Première version de la note.", { timeout: 5000 }).catch(() => null))) fail("dépôt relié : version précédente");
    await page.click("text=Remettre cette version");
    for (let i = 0; i < 50 && !gh.content(`journal/${day}`.concat(".md"))?.includes("Première"); i++) await page.waitForTimeout(200);
    if (!gh.content(`journal/${day}.md`)?.includes("Première version")) fail("dépôt relié : version remise non envoyée");
    await page.goto(`http://localhost:${PORT}/#/a-regler`);
    await page.click("text=Chercher dans les 30 derniers envois");
    await page.click(".liste >> text=Remettre");
    for (let i = 0; i < 50 && gh.content("boite/2026-11-20-100000.md") === undefined; i++) await page.waitForTimeout(200);
    if (gh.content("boite/2026-11-20-100000.md") !== "Capture à ne pas perdre\n") fail("dépôt relié : fichier supprimé non remis");
    // The real bibliography workbook, imported and sent in one commit.
    await page.goto(`http://localhost:${PORT}/#/reglages`);
    await page.setInputFiles(".import-classeur input[type=file]", new URL("../src/core/biblio/ancien/tests/fixtures/Biblio_These_Lucas_MAITRE.xlsx", import.meta.url).pathname);
    await page.click(".import-classeur >> text=/Importer \\d+ fichiers/");
    for (let i = 0; i < 60 && !gh.content("bibliotheque/references/BIB-179.json"); i++) await page.waitForTimeout(250);
    if (!gh.content("bibliotheque/references/BIB-179.json")) fail("dépôt relié : classeur de bibliographie non importé");
    await ctx.close();
  }

  // Two devices change the same note before syncing: one version kept, the other set aside
  // in « À régler », nothing lost.
  {
    const gh = new FakeGitHub();
    const day = "2026-11-21";
    const note = (t) => `# samedi 21 novembre 2026\n\n## À faire\n\n## Notes\n\n${t}\n`;
    gh.push({ ".carnet.json": "{}\n", [`journal/${day}.md`]: note("Base.") }, "Carnet : journal", "2026-11-21T09:00:00Z");
    const device = async (name, size) => {
      const ctx = await browser.newContext({ ...size, locale: "fr-FR", timezoneId: "Europe/Paris", serviceWorkers: "block" });
      await ctx.addInitScript((d) => localStorage.setItem("carnet.reglages", JSON.stringify({ owner: "lucas", repo: "donnees", branch: "main", token: "jeton-de-test", device: d })), name);
      await ctx.route("https://api.github.com/**", (r) => gh.handle(r));
      const page = await ctx.newPage();
      page.on("pageerror", (e) => fail(`deux appareils (${name}) : ${e}`));
      await page.goto(`http://localhost:${PORT}/#/jour/${day}`);
      if (!(await page.waitForSelector("text=Base.", { timeout: 8000 }).catch(() => null))) fail(`deux appareils (${name}) : première synchronisation`);
      return { ctx, page };
    };
    const pc = await device("PC", { viewport: { width: 1280, height: 860 } });
    const tel = await device("TEL", devices["iPhone 13"]);
    gh.down = true;
    for (const [d, text] of [
      [pc, "Version écrite sur le PC."],
      [tel, "Version écrite sur le téléphone."],
    ]) {
      await d.page.click(".zone-notes >> text=Écrire");
      await d.page.fill(".zone-notes textarea", text);
      await d.page.click(".zone-notes >> text=Enregistrer");
    }
    await pc.page.waitForTimeout(3000); // their automatic sync fails: no network
    gh.down = false;
    const syncNow = (d) => d.page.evaluate(() => window.dispatchEvent(new Event("online")));
    await syncNow(pc);
    for (let i = 0; i < 50 && !gh.content(`journal/${day}.md`)?.includes("PC"); i++) await pc.page.waitForTimeout(200);
    await syncNow(tel);
    const copy = () => [...(gh.head?.files.keys() ?? [])].find((p) => p.startsWith(".conflits/"));
    for (let i = 0; i < 50 && !copy(); i++) await tel.page.waitForTimeout(200);
    const kept = gh.content(`journal/${day}.md`) ?? "";
    const other = copy() ? gh.content(copy()) : "";
    if (!(kept.includes("téléphone") && other.includes("PC")))
      fail(`deux appareils : attendu la version du téléphone gardée et celle du PC mise de côté (gardée : ${JSON.stringify(kept.slice(-40))}, copie : ${copy() ?? "aucune"})`);
    await tel.page.goto(`http://localhost:${PORT}/#/a-regler`);
    if (!(await tel.page.waitForSelector("text=Deux versions d'un même fichier", { timeout: 5000 }).catch(() => null))) fail("deux appareils : la copie n'apparaît pas dans « À régler »");
    await tel.page.click('button:has-text("Comparer")');
    if (!(await tel.page.isVisible(".diff-add >> text=Version écrite sur le PC."))) fail("deux appareils : différences");
    await tel.page.click('button:has-text("Fusionner")');
    for (let i = 0; i < 50 && copy(); i++) await tel.page.waitForTimeout(200);
    const merged = gh.content(`journal/${day}.md`) ?? "";
    if (copy() || !(merged.includes("téléphone") && merged.includes("PC"))) fail(`deux appareils : fusion (${JSON.stringify(merged.slice(-80))})`);
    await syncNow(pc);
    if (!(await pc.page.waitForSelector("text=Version écrite sur le téléphone.", { timeout: 8000 }).catch(() => null))) fail("deux appareils : le PC ne reçoit pas la version fusionnée");
    await pc.ctx.close();
    await tel.ctx.close();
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
console.log(
  `✓ ${PAGES.length} pages × 2 appareils (thèmes clair et sombre, accessibilité WCAG AA), les actions du quotidien, le hors connexion, trois ans de données, supprimer et remettre (avec et sans dépôt), un dépôt relié (historique) et deux appareils en conflit, sans erreur`,
);
