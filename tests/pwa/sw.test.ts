import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { STATIC_FILES, buildVersion, precacheList, swSource } from '../../src/pwa/sw';
import { registerOffline } from '../../src/pwa/register';

const ORIGIN = 'https://calc.example';
const BASE = `${ORIGIN}/cw/`;

type Listener = (e: { request?: Request; waitUntil: (p: Promise<unknown>) => void; respondWith: (p: Promise<Response>) => void }) => void;

/** Runs the generated worker against an in-memory cache and a switchable network. */
function runWorker(files: readonly string[]) {
  const listeners: Record<string, Listener> = {};
  const stores = new Map<string, Map<string, Response>>();
  let online = true;
  const fetched: string[] = [];
  const abs = (r: RequestInfo | URL): string => new URL(typeof r === 'string' ? r : r instanceof URL ? r.href : r.url, BASE).href.split('?')[0] ?? '';
  const store = (name: string) => {
    let m = stores.get(name);
    if (!m) stores.set(name, (m = new Map()));
    const cache = {
      addAll: async (urls: string[]) => {
        for (const u of urls) m?.set(abs(u), new Response(`body of ${abs(u)}`));
      },
      put: async (r: RequestInfo, res: Response) => {
        m?.set(abs(r), res);
      },
      match: async (r: RequestInfo) => m?.get(abs(r))?.clone(),
    };
    return cache;
  };
  const caches = {
    open: async (name: string) => store(name),
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    match: async (r: RequestInfo) => {
      for (const m of stores.values()) {
        const hit = m.get(abs(r));
        if (hit) return hit.clone();
      }
      return undefined;
    },
  };
  const fetchFn = async (r: RequestInfo) => {
    fetched.push(abs(r));
    if (!online) throw new TypeError('offline');
    return new Response(`fresh ${abs(r)}`);
  };
  const self = {
    location: new URL(`${BASE}sw.js`),
    addEventListener: (t: string, f: Listener) => { listeners[t] = f; },
    skipWaiting: async () => undefined,
    clients: { claim: async () => undefined },
  };
  new Function('self', 'caches', 'fetch', swSource(files))(self, caches, fetchFn);

  const lifecycle = async (type: string) => {
    let wait: Promise<unknown> = Promise.resolve();
    listeners[type]?.({ waitUntil: (p) => { wait = p; }, respondWith: () => undefined });
    await wait;
  };
  const request = async (url: string, mode: RequestMode = 'no-cors', method = 'GET') => {
    let res: Promise<Response> | null = null;
    const req = { url: new URL(url, BASE).href, method, mode } as unknown as Request;
    listeners.fetch?.({ request: req, waitUntil: () => undefined, respondWith: (p) => { res = p; } });
    return res ? await (res as Promise<Response>).then((r) => r.text()) : null;
  };
  return { lifecycle, request, stores, fetched, setOnline: (on: boolean) => { online = on; } };
}

describe('offline use (M12)', () => {
  const bundle = ['index.html', 'assets/index-abc.js', 'assets/index-abc.js.map', 'assets/index-x.css', 'assets/press.worker-q.js'];

  it('keeps every built file and the static ones, without source maps', () => {
    const list = precacheList(bundle);
    expect(list).toEqual([...STATIC_FILES, './assets/index-abc.js', './assets/index-x.css', './assets/press.worker-q.js']);
    expect(buildVersion(list)).toBe(buildVersion([...list].reverse()));
    expect(buildVersion(list)).not.toBe(buildVersion(precacheList(['assets/index-def.js'])));
  });

  it('caches the app on install and serves it with the network off', async () => {
    const w = runWorker(precacheList(bundle));
    await w.lifecycle('install');
    await w.lifecycle('activate');
    w.setOnline(false);
    expect(await w.request('assets/index-abc.js')).toBe(`body of ${BASE}assets/index-abc.js`);
    expect(await w.request('assets/press.worker-q.js?x=1')).toBe(`body of ${BASE}assets/press.worker-q.js`);
    expect(await w.request(`${BASE}?anything`, 'navigate')).toBe(`body of ${BASE}`);
  });

  it('loads the newest page when online and keeps it for later', async () => {
    const w = runWorker(precacheList(bundle));
    await w.lifecycle('install');
    expect(await w.request(BASE, 'navigate')).toBe(`fresh ${BASE}`);
    await new Promise((r) => setTimeout(r, 0));
    w.setOnline(false);
    expect(await w.request(BASE, 'navigate')).toBe(`fresh ${BASE}`);
  });

  it('drops the caches of older builds when a new one takes over', async () => {
    const old = runWorker(precacheList(['assets/index-old.js']));
    await old.lifecycle('install');
    const w = runWorker(precacheList(bundle));
    for (const [k, v] of old.stores) w.stores.set(k, v);
    await w.lifecycle('install');
    await w.lifecycle('activate');
    expect([...w.stores.keys()]).toEqual([`apcalc-${buildVersion(precacheList(bundle))}`]);
  });

  it('leaves other sites and non-GET requests alone', async () => {
    const w = runWorker(precacheList(bundle));
    expect(await w.request('https://elsewhere.example/x.js')).toBeNull();
    expect(await w.request('assets/index-abc.js', 'no-cors', 'POST')).toBeNull();
  });

  it('registers only in the built app, over http(s), and quietly', () => {
    const register = vi.fn(() => Promise.reject(new Error('refused')));
    const nav = { serviceWorker: { register } } as unknown as Navigator;
    vi.stubGlobal('location', new URL(BASE));
    expect(registerOffline(nav, false)).toBe(false);
    expect(registerOffline(nav, true)).toBe(true);
    expect(register).toHaveBeenCalledWith('./sw.js');
    expect(registerOffline({} as Navigator, true)).toBe(false);
    vi.stubGlobal('location', new URL('file:///tmp/index.html'));
    expect(registerOffline(nav, true)).toBe(false);
    vi.unstubAllGlobals();
  });

  it('the manifest names the app and its own icons', () => {
    const m = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as { name: string; start_url: string; icons: { src: string }[] };
    expect(m.name).toBe("A Physicist's Perspective Scientific Calculator");
    expect(m.start_url).toBe('./');
    for (const icon of m.icons) expect(STATIC_FILES).toContain(`./${icon.src}`);
    expect(readFileSync('index.html', 'utf8')).toContain('rel="manifest"');
  });
});
