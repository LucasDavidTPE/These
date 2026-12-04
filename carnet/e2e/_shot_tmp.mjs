import { spawn } from "node:child_process";
import { chromium, devices } from "playwright";
const PORT = 4189, S = process.argv[2], hashes = process.argv.slice(3);
const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort", "--bypass-lock"], { stdio: "ignore", detached: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch {} await sleep(200); }
const browser = await chromium.launch();
try {
  for (const [name, opts] of [["pc", { viewport: { width: 1366, height: 860 } }], ["tel", { ...devices["iPhone 13"], colorScheme: "dark" }]]) {
    const ctx = await browser.newContext({ ...opts, locale: "fr-FR" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => console.log("ERR", e.message));
    for (const h of hashes) {
      await page.goto(`http://localhost:${PORT}/?demo${h}`);
      await sleep(900);
      await page.screenshot({ path: `${S}/${name}-${h.replace(/[^a-z0-9]+/gi, "_")}.png` });
    }
  }
} finally { await browser.close(); try { process.kill(-server.pid); } catch {} }
