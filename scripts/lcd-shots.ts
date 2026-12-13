/**
 * Dev aid: render key scripts to LCD ASCII art (one file per case) so the
 * screens can be turned into pictures and checked by eye.
 * Usage: npx vite-node scripts/lcd-shots.ts <outdir> 'name|settings-json|keys' ...
 */
import { writeFileSync } from 'node:fs';
import { INITIAL_STATE, press } from '../src/machine/machine';
import { screenOf } from '../src/machine/view';
import { renderScreen } from '../src/lcd/render';
import { seq } from '../tests/golden/seq';

const [out, ...cases] = process.argv.slice(2);
for (const c of cases) {
  const [name, settings, keys] = c.split('|');
  let s = INITIAL_STATE;
  s = { ...s, settings: { ...s.settings, ...(settings ? JSON.parse(settings) : {}) } };
  s = seq(keys ?? '').reduce(press, s);
  writeFileSync(`${out}/${name}.txt`, renderScreen(screenOf(s), { cursorOn: true }).toAscii());
}
