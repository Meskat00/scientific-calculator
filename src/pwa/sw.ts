/**
 * Builds the service worker's source for the static build. The
 * worker keeps every built file in a cache named after the build, so the
 * calculator opens and runs offline after its first load. It answers only
 * this site's own GET requests and never contacts any other host.
 */

/** Files every build serves besides Vite's own output. */
export const STATIC_FILES: readonly string[] = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png'];

/** A short, stable name for a build, from its file names (which carry content hashes). */
export function buildVersion(files: readonly string[]): string {
  let h = 0x811c9dc5;
  for (const ch of [...files].sort().join('|')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** Which built files the worker keeps: everything but source maps and itself. */
export function precacheList(bundleFiles: readonly string[]): string[] {
  const own = bundleFiles.filter((f) => !f.endsWith('.map') && f !== 'sw.js' && f !== 'index.html').map((f) => `./${f}`);
  return [...new Set([...STATIC_FILES, ...own])];
}

export function swSource(files: readonly string[]): string {
  const version = buildVersion(files);
  return `// Scientific calculator offline cache. Generated at build time; do not edit.
const CACHE = ${JSON.stringify(`apcalc-${version}`)};
const FILES = ${JSON.stringify(files)};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('apcalc-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // The page itself: the newest copy when online, the kept copy when not.
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put('./', copy));
          }
          return res;
        })
        .catch(() => caches.match('./').then((hit) => hit || caches.match('./index.html'))),
    );
    return;
  }
  event.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req)));
});
`;
}
