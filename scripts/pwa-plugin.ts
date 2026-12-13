/** Vite plugin: writes sw.js after the bundle, listing the build's own files. */
import type { Plugin } from 'vite';
import { precacheList, swSource } from '../src/pwa/sw.ts';

export function pwa(): Plugin {
  return {
    name: 'apcalc-pwa',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const files = precacheList(Object.keys(bundle));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: swSource(files) });
    },
  };
}
