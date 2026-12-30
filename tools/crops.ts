import { writeFileSync } from 'node:fs';
import { type Frame, noise, sheet } from './pixels.ts';

/**
 * Draws content/sprites/crops.png: a row for each crop (the order of ROWS in
 * modules/crops/draw.ts) with its five stages, then a row with tilled soil
 * and the two looks of a plant that is nearly dead, parched and drowned.
 *   node tools/crops.ts
 */
const STAGES = 5;
const SHADE = '#2f5a28';
const LEAF = ['#5f9a3e', '#7db84f'] as const;

/** Stalks across the tile, back ones first. `tip` draws the head of a tall one. */
function stalks(f: Frame, tall: number, colors: readonly [string, string], tip?: (x: number, y: number, n: number) => void): void {
  for (const [n, [x, foot]] of ([[3, 11], [8, 10], [12, 11], [1, 15], [5, 14], [10, 15], [14, 14]] as const).entries()) {
    const up = Math.max(1, tall - (n % 2));
    f.rect(x, foot - up, 1, up, colors[n % 2] ?? colors[0]);
    if (tall > 3) f.set(x + (n % 2 === 0 ? 1 : -1), foot - Math.floor(up / 2), colors[1]);
    f.set(x, foot, SHADE);
    tip?.(x, foot - up, n);
  }
}
/** Four plants in two rows. */
const four = (draw: (x: number, y: number, n: number) => void): void => [[4, 6], [11, 5], [4, 13], [11, 12]].forEach(([x = 0, y = 0], n) => draw(x, y, n));

type Draw = (f: Frame, stage: number) => void;
const TALL = [2, 4, 7, 9, 9] as const;
const CROPS: readonly Draw[] = [
  // Barley: upright gold ears with long awns.
  (f, s) =>
    stalks(f, TALL[s] ?? 0, s === 4 ? ['#c79a35', '#dcb650'] : LEAF, s < 3 ? undefined : (x, y) => {
      f.rect(x, y - 2, 1, 4, s === 4 ? '#f0cd62' : '#a5c35c');
      f.set(x - 1, y - 3, s === 4 ? '#fbe08c' : '#b9d378');
      f.set(x + 1, y - 3, s === 4 ? '#fbe08c' : '#b9d378');
    }),
  // Rice: thick green clumps, heads that hang over.
  (f, s) =>
    four((x, y, n) => {
      const up = [2, 4, 5, 7, 7][s] ?? 0;
      for (const [k, lean] of [[-2, -1], [-1, 0], [0, 0], [1, 0], [2, 1]] as const) {
        const h = Math.max(1, up - Math.abs(k));
        f.rect(x + k, y - h + 1, 1, h, (k + n) % 2 === 0 ? '#6fae48' : '#8cc75c');
        if (s >= 1) f.set(x + k + lean, y - h, '#a4d870');
      }
      if (s >= 3)
        for (const side of [-1, 1]) {
          const c = s === 4 ? '#ecdc7a' : '#c6e07c';
          f.set(x + side * 2, y - up + 1, c);
          f.rect(x + side * 3, y - up + 2, 1, s === 4 ? 3 : 2, c);
        }
    }),
  // Oats: pale, loose and nodding.
  (f, s) =>
    stalks(f, TALL[s] ?? 0, s === 4 ? ['#bfae6c', '#d5c88c'] : ['#6b9d52', '#8bb868'], s < 3 ? undefined : (x, y, n) => {
      const side = n % 2 === 0 ? 1 : -1;
      const c = s === 4 ? '#f1e8be' : '#c3d692';
      f.set(x + side, y - 1, c);
      f.set(x + side * 2, y, c);
      f.set(x - side, y + 1, c);
      f.set(x + side, y + 2, c);
    }),
  // Turnips: rosettes, and at last the purple shoulder of the root.
  (f, s) =>
    four((x, y) => {
      const r = [0, 1, 2, 2, 2][s] ?? 0;
      if (s >= 3) {
        f.rect(x - 1, y, 3, 2, s === 4 ? '#b76fb4' : '#c9a3c2');
        if (s === 4) {
          f.rect(x - 1, y + 1, 4, 2, '#a65ca4');
          f.rect(x, y + 3, 2, 1, '#f2e6ea');
        }
      }
      for (let k = -r; k <= r; k++) {
        f.set(x + k, y - Math.abs(k) - (s > 1 ? 1 : 0), '#4d8f3a');
        f.set(x + k, y - Math.abs(k) + 1 - (s > 1 ? 1 : 0), '#74b352');
      }
      f.rect(x, y - r - 1, 1, r + 1, '#8cc764');
    }),
  // Flax: thin stems, sky-blue flowers.
  (f, s) =>
    stalks(f, [2, 4, 6, 8, 9][s] ?? 0, s === 4 ? ['#a3a75c', '#bcbc72'] : ['#6ba06a', '#8abc84'], s < 3 ? undefined : (x, y) => {
      f.rect(x - 1, y - 1, 3, 1, '#6f9cf0');
      f.set(x, y - 2, '#8fb4fa');
      f.set(x, y - 1, '#e8f0ff');
      if (s === 4) f.set(x + 1, y + 1, '#8a6a34');
    }),
  // Hops: a bine that climbs its string, with pale cones when ripe.
  (f, s) => {
    const top = 15 - ([2, 5, 9, 14, 14][s] ?? 0);
    for (const x of [4, 11]) {
      f.rect(x, 1, 1, 14, '#c8b48a');
      for (let y = 14; y >= top; y--) {
        const side = (y >> 1) % 2 === 0 ? 1 : -1;
        f.set(x, y, '#4f8a38');
        f.set(x + side, y, '#6bab48');
        if (s >= 2 && y % 2 === 0) f.set(x + side * 2, y, '#7fbf55');
        if (s >= 3 && y % 3 === 0) {
          f.rect(x - side * 2, y - 1, 2, 2, s === 4 ? '#d6ec8c' : '#93c765');
          if (s === 4) f.set(x - side * 2, y + 1, '#b2cf62');
        }
      }
    }
  },
  // Watercress: a mat that spreads over the stream, white flowers when ripe.
  (f, s) => {
    const spread = [6, 14, 24, 38, 46][s] ?? 0;
    for (let n = 0; n < spread; n++) {
      const x = 1 + Math.floor(noise(n, 3, 91) * 13);
      const y = 1 + Math.floor(noise(n, 4, 91) * 13);
      f.rect(x, y, 2, 2, n % 3 === 0 ? '#2c8443' : '#3da656');
      f.set(x, y, '#6cce7c');
      if (s === 4 && n % 4 === 0) f.set(x + 1, y, '#ffffff');
    }
  },
  // Osier: rods from a low stool, orange when they are ready to cut.
  (f, s) => {
    const up = [2, 5, 8, 11, 13][s] ?? 0;
    for (const [k, lean] of [[-3, -2], [-2, -1], [0, 0], [2, 1], [3, 2]] as const)
      for (let h = 0; h < up; h++) {
        const x = 8 + k + Math.round((lean * h) / 7);
        f.set(x, 13 - h, s === 4 ? (k % 2 === 0 ? '#c67a3a' : '#dd9450') : '#8a7a42');
        if (s > 0 && h > 1 && (h + k + 6) % 4 === 0) f.set(x + (k < 0 ? -1 : 1), 13 - h, s === 4 ? '#b9b457' : '#7fae58');
      }
    f.rect(5, 13, 7, 2, '#6b4a2c');
    f.rect(5, 13, 7, 1, '#8b6440');
  },
];
const EXTRA: readonly ((f: Frame) => void)[] = [
  // Soil: thin, so that the survey's tints and what lies under it show through.
  (f) => {
    f.rect(1, 1, 14, 14, '#6f4d31a0');
    for (const y of [2, 6, 10]) {
      f.rect(1, y, 14, 1, '#86613fd0');
      f.rect(1, y + 3, 14, 1, '#553821e0');
    }
    for (const [x, y] of [[0, 3], [15, 7], [4, 0], [10, 15], [15, 12], [0, 11]] as const) f.set(x, y, '#6f4d31a0');
  },
  // Parched: bent, brown and brittle.
  (f) => {
    for (const [x, y, side] of [[3, 9, 1], [9, 8, -1], [13, 10, -1], [5, 14, 1], [11, 14, 1]] as const) {
      f.rect(x, y - 4, 1, 5, '#8c6a3a');
      f.set(x + side, y - 5, '#a98450');
      f.set(x + side * 2, y - 4, '#a98450');
      f.set(x + side * 2, y - 3, '#8c6a3a');
    }
  },
  // Drowned: grey-green, lying in rings of water.
  (f) => {
    for (const [x, y] of [[4, 5], [11, 7], [6, 12]] as const) {
      f.rect(x - 3, y + 1, 7, 1, '#bfe4f2c0');
      f.rect(x - 2, y, 5, 1, '#5f7a5c');
      f.set(x + 2, y - 1, '#7d9674');
      f.set(x - 2, y - 1, '#4a6249');
    }
  },
];
const art = sheet((CROPS.length + 1) * STAGES, { columns: STAGES });
CROPS.forEach((draw, row) => {
  for (let s = 0; s < STAGES; s++) draw(art.frame(row * STAGES + s), s);
});
EXTRA.forEach((draw, n) => draw(art.frame(CROPS.length * STAGES + n)));
art.save('content/sprites/crops.png');
const animations = { idle: { frames: [4], ms: 1000 } };
writeFileSync('content/sprites/crops.sprite.json', `${JSON.stringify({ image: 'crops.png', frameWidth: 32, frameHeight: 32, anchor: { x: 0.5, y: 0.5 }, animations }, null, 2)}\n`);
