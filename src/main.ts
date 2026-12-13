import './ui/style.css';
import { mountApp } from './ui/app';
import { renderViewer } from './ui/viewer';
import { parseViewerHash, setViewerBase } from './qr/payload';
import { registerOffline } from './pwa/register';

// QR codes link to this page's own address (never to any outside service).
if (/^https?:$/.test(location.protocol)) setViewerBase(`${location.origin}${location.pathname}`);
else setViewerBase('');

const root = document.getElementById('app');
const viewerRoot = document.getElementById('qr-viewer');
if (root) {
  const app = mountApp(root);
  const storage = ((): Storage | undefined => {
    try {
      return globalThis.localStorage;
    } catch {
      return undefined;
    }
  })();
  const route = (): void => {
    const r = parseViewerHash(location.hash);
    const viewing = r !== null && viewerRoot !== null;
    document.body.classList.toggle('viewing-qr', viewing);
    app.setActive(!viewing);
    if (viewing && viewerRoot) {
      renderViewer(viewerRoot, r, storage);
      window.scrollTo?.(0, 0);
    }
  };
  window.addEventListener('hashchange', route);
  route();
}

// Works offline after the first load where the browser allows a service worker.
registerOffline();
