/**
 * Registers the offline service worker in the built app. Pages where the
 * browser refuses one (a sandboxed frame, a file:// page, private modes)
 * simply run without it, quietly: nothing is logged.
 */
export function registerOffline(nav: Navigator | undefined = globalThis.navigator, prod: boolean = import.meta.env.PROD): boolean {
  if (!prod || !nav || !('serviceWorker' in nav)) return false;
  const proto = globalThis.location?.protocol;
  if (proto !== 'https:' && proto !== 'http:') return false;
  try {
    nav.serviceWorker.register('./sw.js').catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}
