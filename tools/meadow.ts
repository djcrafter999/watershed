import { writeFileSync } from 'node:fs';
import { type Frame, noise, sheet } from './pixels.ts';

/**
 * Draws the ground of the valley, quiet and low in contrast so that height,
 * water and crops stand out (docs/art-and-audio.md): meadow.png, four grass
 * tiles, and terrain.png, four tiles for each of the other kinds.
 *   node tools/meadow.ts
 */
const VARIANTS = 4;
const KINDS = ['lush', 'hill', 'rock', 'bed', 'reeds'] as const;
export type Terrain = (typeof KINDS)[number];
/** A tile's place in terrain.png. */
export const terrain = (kind: Terrain, variant: number): number => KINDS.indexOf(kind) * VARIANTS + (variant % VARIANTS);

/** Small tufts, two to four blades each. */
function tufts(f: Frame, seed: number, count: number, dark: string, light: string): void {
  for (let n = 0; n < count; n++) {
    const x = 1 + Math.floor(noise(n, 0, seed) * 13);
    const y = 2 + Math.floor(noise(n, 1, seed) * 12);
    f.set(x, y, dark);
    f.set(x + 1, y + 1, dark);
    f.set(x + 2, y, dark);
    f.set(x + 1, y, light);
  }
}
export function grass(f: Frame, seed: number, count = 1): void {
  f.speckle('#74a458', '#7aaa5d', '#6d9d53', seed, 0.09);
  tufts(f, seed, count, '#64934c', '#80b062');
}
/** The Flats' own grass, a shade deeper. */
export function lush(f: Frame, seed: number, count = 1): void {
  f.speckle('#6da154', '#74a85a', '#66994e', seed, 0.09);
  tufts(f, seed, count, '#5b8f47', '#7db260');
}
const DRAW: Readonly<Record<Terrain, (f: Frame, seed: number, n: number) => void>> = {
  // The Flats: deeper green, with clover and buttercups.
  lush: (f, seed, n) => {
    lush(f, seed, 1 + (n % 3));
    if (n === 1) for (const [x, y] of [[4, 5], [11, 10]] as const) f.set(x, y, '#e8d566');
    if (n === 3) for (const [x, y] of [[3, 11], [10, 3], [12, 12]] as const) f.set(x, y, '#e9efdc');
  },
  // The side hills: drier, paler and a little yellow.
  hill: (f, seed, n) => {
    f.speckle('#7fa95b', '#88b163', '#77a054', seed, 0.1);
    tufts(f, seed, 1 + (n % 2), '#6e964c', '#97ba6b');
    if (n === 2) f.art(['.ss.', 'sslt', '.tt.'], { s: '#a7a893', l: '#bdbda8', t: '#83866f' }, 9, 9);
  },
  // Bare rock and scree by the Quarry Face.
  rock: (f, seed, n) => {
    f.speckle('#93968a', '#a0a396', '#868a7e', seed, 0.12);
    const cracks = [[[2, 4, 5, 1], [6, 5, 3, 1], [11, 11, 4, 1]], [[9, 2, 1, 4], [10, 6, 4, 1], [1, 12, 5, 1]], [[3, 9, 7, 1], [10, 8, 1, 3]], [[12, 3, 1, 5], [4, 7, 5, 1], [4, 8, 1, 3]]] as const;
    for (const [x, y, w, h] of cracks[n] ?? []) {
      f.rect(x, y, w, h, '#6f736a');
      f.rect(x, y + h, w, 1, '#aaad9f');
    }
  },
  // The bed of the Wend and the becks: gravel, seen where the water is thin or gone.
  bed: (f, seed) => {
    f.speckle('#a08f70', '#ac9c7d', '#948465', seed, 0.14);
    for (let k = 0; k < 7; k++) {
      const x = Math.floor(noise(k, 2, seed) * 14);
      const y = Math.floor(noise(k, 3, seed) * 14);
      f.rect(x, y, 2, 1, '#b9ab8e');
      f.rect(x, y + 1, 2, 1, '#86775b');
    }
  },
  // The river's edge: rushes in wet grass.
  reeds: (f, seed, n) => {
    lush(f, seed, 0);
    const clumps = [[[3, 4], [10, 9]], [[8, 3]], [[2, 9], [12, 4]], [[6, 8]]] as const;
    for (const [x, y] of clumps[n] ?? []) f.art(['b..b.', 'g.bg.', 'gg.gb', '.g.gg', '.gggg', '..gg.'], { b: '#8a6a3c', g: '#4a7c3e' }, x, y);
  },
};

if (process.argv[1]?.endsWith('meadow.ts') === true) {
  const green = sheet(VARIANTS);
  for (let n = 0; n < VARIANTS; n++) grass(green.frame(n), 11 + n, n);
  green.save('content/tilesets/meadow.png');
  const count = KINDS.length * VARIANTS;
  const more = sheet(count, { columns: VARIANTS });
  KINDS.forEach((kind, k) => {
    for (let n = 0; n < VARIANTS; n++) DRAW[kind](more.frame(terrain(kind, n)), 101 + k * 10 + n, n);
  });
  more.save('content/tilesets/terrain.png');
  writeFileSync('content/tilesets/terrain.tileset.json', `${JSON.stringify({ image: 'terrain.png', columns: VARIANTS, count }, null, 2)}\n`);
}
