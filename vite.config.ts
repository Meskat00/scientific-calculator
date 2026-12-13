import { defineConfig } from 'vitest/config';
import { pwa } from './scripts/pwa-plugin.ts';

export default defineConfig({
  // Relative asset paths so the static build works from any folder or host.
  base: './',
  build: { target: 'es2022', sourcemap: true },
  plugins: [pwa()],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
