// Offline cache of the app itself (never of the data, which lives in IndexedDB).
// Written at build time (vite.config.ts), which fills in the version and the list of files.
// - Install: every file of this version is downloaded (pages opened later work offline too),
//   except the PDF reader (big, used on the PC only): cached the first time it is used.
// - Activate: the caches of older versions are deleted.
// - Pages: network first (a new version shows up at once when online), cache if offline.
// - Built files (names with a hash): cache first. Other sites (GitHub API): not touched.
// - Python (pyodide/<version>/…, ≈ 45 Mo): never at installation; kept at first use in its own
//   cache « carnet-pyodide-<version> », which outlives the updates of the app (no new download).
// - The OCR engine and its languages (`ocr/<version>/`, 4 to 7 MB): never downloaded at
//   installation, only when « Reconnaître le texte » is first used; then kept in a cache of their
//   own that new versions of the app keep (only an engine of another version is let go).
const CACHE = "carnet-__VERSION__";
const PRECACHE = __PRECACHE__;
const OCR_CACHE = "moteur-ocr";
const OCR_DIR = "__OCR_DIR__";

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then(async (c) => {
      // One by one: a file that fails does not cancel the others.
      await Promise.all(PRECACHE.map((u) => c.add(u).catch(() => undefined)));
    }),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("carnet-") && !k.startsWith("carnet-pyodide-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(async () => {
        if (!(await caches.has(OCR_CACHE))) return;
        const c = await caches.open(OCR_CACHE);
        await Promise.all((await c.keys()).filter((r) => !new URL(r.url).pathname.includes(`/${OCR_DIR}`)).map((r) => c.delete(r)));
      })
      .then(() => self.clients.claim()),
  );
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (err) => {
        clearTimeout(t);
        reject(err);
      },
    );
  });
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const py = /\/pyodide\/([^/]+)\//.exec(url.pathname);
  if (py) {
    const name = `carnet-pyodide-${py[1]}`;
    e.respondWith(
      caches.open(name).then(async (c) => {
        // The manifest may change with the build (network first); the rest is named after its version.
        if (url.pathname.endsWith("/carnet-pyodide.json")) {
          try {
            const res = await withTimeout(fetch(req), 4000);
            if (res.ok) c.put(req, res.clone()).catch(() => undefined);
            return res;
          } catch {
            return (await c.match(req, { ignoreSearch: true })) || Response.error();
          }
        }
        const hit = await c.match(req, { ignoreSearch: true, ignoreVary: true });
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone()).catch(() => undefined);
        return res;
      }),
    );
    return;
  }

  if (req.mode === "navigate") {
    e.respondWith(
      withTimeout(fetch(req), 4000)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put("./index.html", copy));
          }
          return res;
        })
        .catch(() => caches.match("./index.html", { ignoreVary: true }).then((hit) => hit || Response.error())),
    );
    return;
  }

  if (url.pathname.includes("/ocr/")) {
    e.respondWith(
      caches.open(OCR_CACHE).then(async (c) => {
        const hit = await c.match(req, { ignoreSearch: true, ignoreVary: true });
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) await c.put(req, res.clone()).catch(() => undefined);
        return res;
      }),
    );
    return;
  }

  e.respondWith(
    // ignoreVary: a module script is requested with an Origin header the precache request had not.
    caches.match(req, { ignoreSearch: true, ignoreVary: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
