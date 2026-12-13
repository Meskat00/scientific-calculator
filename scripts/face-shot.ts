/**
 * Dev aid: writes the faceplate drawing (face.svg) and the LCD pixels for a
 * key script (lcd.rgba, with lcd.json giving its size and where it goes), so
 * the whole calculator can be rendered to a picture and checked by eye.
 * Usage: npx vite-node scripts/face-shot.ts <outdir> 'settings-json|keys' [scale]
 */
import { writeFileSync } from 'node:fs';
import { INITIAL_STATE, press } from '../src/machine/machine';
import { screenOf } from '../src/machine/view';
import { renderScreen } from '../src/lcd/render';
import { lcdPixels } from '../src/lcd/canvas';
import { FACE_H, FACE_W, LCD_BOX, faceSvg } from '../src/ui/face-art';
import { seq } from '../tests/golden/seq';

const [out, spec = '|', scaleArg = '5'] = process.argv.slice(2);
if (!out) throw new Error('usage: face-shot <outdir> settings|keys [scale]');
const [settings, keys] = spec.split('|');
let s = { ...INITIAL_STATE, settings: { ...INITIAL_STATE.settings, ...(settings ? JSON.parse(settings) : {}) } };
s = seq(keys ?? '').reduce(press, s);
const scale = Number(scaleArg);
const model = screenOf(s);
const px = lcdPixels(renderScreen(model, { cursorOn: true }), scale, model.contrast, model.body.kind !== 'qr');
writeFileSync(`${out}/face.svg`, faceSvg());
writeFileSync(`${out}/lcd.rgba`, px);
writeFileSync(`${out}/lcd.json`, JSON.stringify({ w: 192 * scale, h: 63 * scale, face: { w: FACE_W, h: FACE_H }, box: LCD_BOX }));
