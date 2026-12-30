import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MAX_HEIGHT } from '../modules/ground/shared.ts';
import { encode, type Image } from './png.ts';

/**
 * Draws the survey overlay's numbers: one row of frames, 0 to 48, light
 * with a dark edge. From the game's folder:
 *   node tools/survey-digits.ts
 * It prints the `flagstone art` line that imports the sheet.
 */
const W = 20;
const H = 16;
// Each digit is 3 by 5, a row to three bits.
const SHAPES = [
  [7, 5, 5, 5, 7],
  [2, 6, 2, 2, 7],
  [7, 1, 7, 4, 7],
  [7, 1, 7, 1, 7],
  [5, 5, 7, 1, 1],
  [7, 4, 7, 1, 7],
  [7, 4, 7, 5, 7],
  [7, 1, 1, 1, 1],
  [7, 5, 7, 5, 7],
  [7, 5, 7, 1, 7],
];

const sheet: Image = { width: W * (MAX_HEIGHT + 1), height: H, data: new Uint8Array(W * (MAX_HEIGHT + 1) * H * 4) };
const put = (x: number, y: number, rgb: readonly number[]): void => sheet.data.set([...rgb, 255], (y * sheet.width + x) * 4);
for (let n = 0; n <= MAX_HEIGHT; n++) {
  const digits = [...String(n)].map(Number);
  // Dots of 2 by 2 pixels, a digit 8 pixels on from the last.
  const x0 = n * W + (W - (digits.length * 8 - 2)) / 2;
  const dots: [number, number][] = digits.flatMap((d, k) =>
    (SHAPES[d] ?? []).flatMap((row, j) =>
      [0, 1, 2].flatMap((i): [number, number][] => ((row >> (2 - i)) & 1 ? [[x0 + k * 8 + i * 2, 3 + j * 2]] : [])),
    ),
  );
  for (const [x, y] of dots) for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) put(x + i, y + j, [24, 20, 14]);
  for (const [x, y] of dots) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) put(x + i, y + j, [255, 250, 230]);
}
const file = join(mkdtempSync(join(tmpdir(), 'watershed-')), 'survey_digits.png');
writeFileSync(file, encode(sheet));
console.log(`npx flagstone art sprite ${file} --name survey_digits --frame ${W}x${H} --anims 'idle=0' --anchor 0.5,0.5 --force`);
