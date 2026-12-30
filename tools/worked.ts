import { writeFileSync } from 'node:fs';
import { type Frame, noise, sheet } from './pixels.ts';

/**
 * Draws content/sprites/worked.png: ground that somebody worked, three
 * frames for each look, in the order of `LOOK_FRAMES` (modules/ground/draw.ts):
 * dug, made, turfed and stone-faced.
 *   node tools/worked.ts
 */
const VARIANTS = 3;
const LOOKS: readonly ((f: Frame, seed: number) => void)[] = [
  // Dug: damp dark earth with the cuts of the spade.
  (f, seed) => {
    f.speckle('#6d4a2f', '#7b563a', '#5d3e27', seed, 0.14);
    for (let k = 0; k < 4; k++) {
      const x = Math.floor(noise(k, 0, seed) * 11);
      const y = 1 + k * 4;
      f.rect(x, y, 4, 1, '#523521');
      f.rect(x, y + 1, 4, 1, '#84603f');
    }
  },
  // Made: loose, light earth in heaps.
  (f, seed) => {
    f.speckle('#b98d5a', '#c99f6b', '#a67c4b', seed, 0.16);
    for (let k = 0; k < 4; k++) {
      const x = Math.floor(noise(k, 0, seed) * 12);
      const y = Math.floor(noise(k, 1, seed) * 13);
      f.rect(x + 1, y, 2, 1, '#d8b482');
      f.rect(x, y + 1, 4, 1, '#c99f6b');
      f.rect(x, y + 2, 4, 1, '#94693c');
    }
  },
  // Turfed: sods laid side by side, darker than any grass that grew there.
  (f, seed) => {
    f.speckle('#4c8440', '#579249', '#427638', seed, 0.14);
    for (const y of [0, 8]) f.rect(0, y, 16, 1, '#38652f');
    for (const [x, y] of [[4, 0], [12, 0], [0, 8], [8, 8]] as const) f.rect(x, y, 1, 8, '#38652f');
  },
  // Faced with stone.
  (f, seed) => {
    f.rect(0, 0, 16, 16, '#706f69');
    for (let j = 0; j < 4; j++)
      for (let i = -1; i < 3; i++) {
        const x = i * 6 + (j % 2) * 3;
        const c = ['#a3a29a', '#b0aea5', '#989790'][Math.floor(noise((i + 3) % 3, j, seed) * 3)] ?? '#a3a29a';
        f.rect(x, j * 4, 5, 3, c);
        f.rect(x, j * 4, 5, 1, '#c5c3b8');
      }
  },
];
const art = sheet(LOOKS.length * VARIANTS, { columns: VARIANTS });
LOOKS.forEach((draw, look) => {
  for (let n = 0; n < VARIANTS; n++) draw(art.frame(look * VARIANTS + n), 201 + look * 10 + n);
});
art.save('content/sprites/worked.png');
const animations = { idle: { frames: [0], ms: 1000 } };
writeFileSync('content/sprites/worked.sprite.json', `${JSON.stringify({ image: 'worked.png', frameWidth: 32, frameHeight: 32, anchor: { x: 0.5, y: 0.5 }, animations }, null, 2)}\n`);
