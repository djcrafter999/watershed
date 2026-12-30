import { writeFileSync } from 'node:fs';
import { lush } from './meadow.ts';
import { type Frame, noise, sheet } from './pixels.ts';

/**
 * Draws content/tilesets/hamlet.png: Sallow Mill and its yards, the pegs of
 * the Lesson Ground, the signposts, the Quarry Face, and the floors and the
 * wall a tenant can build.
 *   node tools/hamlet.ts
 */
const NAMES = [
  'path', 'cobbles', 'wall', 'roof', 'door', 'stall', 'cart', 'board', 'glass', 'fence', 'rock', 'sign', 'wheel', 'peg', 'planks', 'flags', 'drystone', 'mark',
  'ridge', 'verge_west', 'verge_east', 'window', 'footing', 'chimney', 'gravel',
] as const;
export type Hamlet = (typeof NAMES)[number];
export const HAMLET_TILES = NAMES.length;
/** A tile's place in the sheet. */
export const hamlet = (name: Hamlet): number => NAMES.indexOf(name);

const DARK = '#4a3322';
const WOOD = '#80583a';
const LIGHT = '#a87c50';
const PAPER = '#efe5c8';
const TILE = '#a4553c';
const TILE_LIGHT = '#b9684a';
const TILE_DARK = '#7f3d2c';
const LIME = '#d8cba8';
const LIME_DARK = '#c2b48f';

const cobbles = (f: Frame): void => {
  f.rect(0, 0, 16, 16, '#85827a');
  for (let j = 0; j < 4; j++)
    for (let i = -1; i < 4; i++) {
      const x = i * 4 + (j % 2) * 2;
      const c = ['#a19d92', '#a9a599', '#99958a'][Math.floor(noise((i + 4) % 4, j, 5) * 3)] ?? '#a19d92';
      f.rect(x, j * 4, 3, 3, c);
      f.rect(x, j * 4, 2, 1, '#b7b3a7');
    }
  // The course that runs over the edge comes in again on the other side.
  for (const j of [1, 3]) f.rect(14, j * 4, 2, 3, '#a19d92');
};
const roof = (f: Frame): void => {
  f.rect(0, 0, 16, 16, TILE);
  for (let j = 0; j < 4; j++) {
    f.rect(0, j * 4 + 3, 16, 1, TILE_DARK);
    f.rect(0, j * 4, 16, 1, TILE_LIGHT);
    for (let i = 0; i < 4; i++) f.rect(i * 4 + (j % 2) * 2, j * 4 + 1, 1, 2, TILE_DARK);
  }
};
const wall = (f: Frame): void => {
  f.speckle(LIME, '#e2d7b8', LIME_DARK, 31, 0.06);
  f.rect(0, 0, 16, 2, DARK);
  f.rect(0, 0, 2, 16, WOOD);
  f.rect(1, 2, 1, 14, DARK);
};
/** The foot of a wall, in stone. */
const stones = (f: Frame): void => {
  f.rect(0, 12, 16, 4, '#6f6c65');
  for (const [x, y, w] of [[0, 12, 5], [6, 12, 4], [11, 12, 5], [2, 14, 5], [8, 14, 6]] as const) f.rect(x, y, w, 1, '#9a968b');
};

const DRAW: Readonly<Record<Hamlet, (f: Frame) => void>> = {
  path: (f) => {
    f.speckle('#bfa678', '#cbb489', '#b0976a', 41, 0.12);
    f.rect(3, 6, 2, 1, '#a48b60');
    f.rect(10, 12, 2, 1, '#a48b60');
  },
  cobbles,
  wall,
  roof,
  door: (f) => {
    wall(f);
    f.rect(3, 2, 11, 14, DARK);
    f.rect(4, 3, 9, 13, WOOD);
    for (const x of [4, 7, 10]) f.rect(x, 3, 1, 13, LIGHT);
    f.rect(4, 6, 9, 1, DARK);
    f.rect(4, 12, 9, 1, DARK);
    f.set(11, 9, '#e8c85a');
  },
  stall: (f) => {
    cobbles(f);
    for (let i = 0; i < 4; i++) {
      f.rect(i * 4, 1, 4, 6, i % 2 === 0 ? '#c9523f' : PAPER);
      f.rect(i * 4 + 1, 7, 2, 1, i % 2 === 0 ? '#c9523f' : PAPER);
    }
    f.rect(0, 1, 16, 1, '#e08a72');
    f.rect(0, 9, 16, 4, WOOD);
    f.rect(0, 9, 16, 1, LIGHT);
    for (const [x, c] of [[1, '#e6c45a'], [6, '#7da043'], [11, '#d98a3c']] as const) {
      f.rect(x, 8, 4, 2, c);
      f.set(x + 1, 7, c);
    }
    f.rect(1, 13, 1, 3, DARK);
    f.rect(14, 13, 1, 3, DARK);
  },
  cart: (f) => {
    cobbles(f);
    f.rect(1, 3, 14, 8, WOOD);
    f.rect(1, 3, 14, 1, LIGHT);
    f.rect(1, 6, 14, 1, DARK);
    f.rect(1, 9, 14, 1, DARK);
    for (const [x, c] of [[3, '#d8c79a'], [8, '#cbb786']] as const) f.ellipse(x + 1, 3, 2, 2, c);
    for (const x of [4, 11]) {
      f.ellipse(x, 12, 2.6, 2.6, DARK);
      f.rect(x - 1, 11, 3, 3, LIGHT);
      f.set(x, 12, DARK);
    }
  },
  board: (f) => {
    cobbles(f);
    f.rect(2, 3, 1, 13, DARK);
    f.rect(13, 3, 1, 13, DARK);
    f.rect(0, 0, 16, 2, TILE);
    f.rect(0, 0, 16, 1, TILE_LIGHT);
    f.rect(1, 2, 14, 9, WOOD);
    f.rect(1, 10, 14, 1, DARK);
    for (const [x, y, w, h] of [[2, 3, 4, 4], [7, 3, 3, 5], [11, 4, 3, 3], [4, 8, 4, 2]] as const) {
      f.rect(x, y, w, h, PAPER);
      f.rect(x + 1, y + 1, Math.max(1, w - 2), 1, '#8d8468');
      f.set(x + 1, y, '#c9523f');
    }
  },
  glass: (f) => {
    cobbles(f);
    f.rect(7, 10, 2, 6, DARK);
    f.rect(4, 0, 8, 11, DARK);
    f.rect(5, 1, 6, 9, WOOD);
    f.rect(6, 2, 4, 7, '#e6eeee');
    f.rect(7, 5, 2, 4, '#3f7fc4');
    f.rect(6, 2, 1, 6, '#ffffff');
  },
  fence: (f) => {
    lush(f, 12, 0);
    for (const y of [5, 9]) {
      f.rect(0, y, 16, 2, WOOD);
      f.rect(0, y, 16, 1, LIGHT);
    }
    for (const x of [2, 12]) {
      f.rect(x, 3, 2, 11, DARK);
      f.set(x, 3, LIGHT);
      f.rect(x - 1, 14, 4, 1, '#5b8646');
    }
  },
  rock: (f) => {
    f.rect(0, 0, 16, 16, '#6c6f69');
    for (const [x, y, w, h] of [[0, 0, 6, 5], [7, 0, 9, 4], [0, 6, 9, 4], [10, 5, 6, 6], [0, 11, 5, 5], [6, 11, 10, 5]] as const) {
      f.rect(x, y, w, h, '#8b8e86');
      f.rect(x, y, w, 1, '#a8ab9f');
      f.rect(x + w - 1, y + 1, 1, h - 1, '#777a73');
    }
  },
  sign: (f) => {
    lush(f, 13, 1);
    f.rect(7, 6, 2, 10, DARK);
    f.rect(2, 2, 11, 5, WOOD);
    f.rect(13, 3, 1, 3, WOOD);
    f.set(14, 4, WOOD);
    f.rect(2, 2, 11, 1, LIGHT);
    f.rect(4, 4, 7, 1, PAPER);
    f.rect(5, 15, 6, 1, '#5b8646');
  },
  wheel: (f) => {
    roof(f);
    f.ellipse(8, 8, 7, 7, DARK);
    f.ellipse(8, 8, 5, 5, '#6b665c');
    for (let r = -6; r <= 6; r++) {
      f.set(8 + r, 8, LIGHT);
      f.set(8, 8 + r, LIGHT);
      if (Math.abs(r) < 5) {
        f.set(8 + r, 8 + r, WOOD);
        f.set(8 + r, 8 - r, WOOD);
      }
    }
    f.rect(7, 7, 3, 3, DARK);
  },
  peg: (f) => {
    lush(f, 14, 0);
    f.rect(7, 6, 2, 8, WOOD);
    f.rect(7, 6, 1, 8, LIGHT);
    f.rect(7, 4, 2, 3, '#e8653c');
    f.rect(6, 14, 4, 1, '#5b8646');
  },
  planks: (f) => {
    f.rect(0, 0, 16, 16, '#94694a');
    for (let j = 0; j < 4; j++) {
      f.rect(0, j * 4, 16, 1, '#ab7f5b');
      f.rect(0, j * 4 + 3, 16, 1, '#6b4932');
      f.rect([5, 11, 3, 9][j] ?? 0, j * 4, 1, 4, '#6b4932');
    }
  },
  flags: (f) => {
    f.rect(0, 0, 16, 16, '#88857c');
    for (const [x, y, w, h] of [[0, 0, 7, 7], [8, 0, 8, 4], [8, 5, 8, 10], [0, 8, 7, 7]] as const) {
      f.rect(x, y, w, h, '#b6b1a3');
      f.rect(x, y, w, 1, '#c8c3b5');
    }
  },
  drystone: (f) => {
    f.rect(0, 0, 16, 16, '#55554f');
    for (let j = 0; j < 4; j++)
      for (let i = -1; i < 3; i++) {
        const x = i * 6 + (j % 2) * 3;
        f.rect(x, j * 4, 5, 3, ['#93928a', '#a3a198', '#878680'][(i + j + 3) % 3] ?? '#93928a');
        f.rect(x, j * 4, 5, 1, '#b8b6ab');
      }
    f.rect(0, 0, 16, 1, '#c6c4b8');
  },
  mark: (f) => {
    lush(f, 15, 0);
    for (const [x, y] of [[0, 0], [14, 0], [0, 11], [14, 11]] as const) {
      f.rect(x, y, 2, 5, PAPER);
      f.rect(x, y + 1, 2, 2, '#c9523f');
    }
  },
  ridge: (f) => {
    roof(f);
    f.rect(0, 0, 16, 4, TILE_DARK);
    f.rect(0, 0, 16, 1, '#cf8463');
    f.rect(0, 1, 16, 2, TILE_LIGHT);
    for (const x of [3, 11]) f.rect(x, 0, 1, 3, TILE_DARK);
  },
  verge_west: (f) => {
    roof(f);
    f.rect(0, 0, 2, 16, WOOD);
    f.rect(0, 0, 1, 16, LIGHT);
    f.rect(2, 0, 1, 16, TILE_DARK);
  },
  verge_east: (f) => {
    roof(f);
    f.rect(14, 0, 2, 16, WOOD);
    f.rect(15, 0, 1, 16, DARK);
    f.rect(13, 0, 1, 16, TILE_DARK);
  },
  window: (f) => {
    wall(f);
    f.rect(4, 4, 9, 8, DARK);
    f.rect(5, 5, 7, 6, '#5f8fb0');
    f.rect(5, 5, 3, 2, '#a9cfe0');
    f.rect(8, 5, 1, 6, DARK);
    f.rect(5, 8, 7, 1, DARK);
    f.rect(3, 12, 11, 1, LIGHT);
  },
  footing: (f) => {
    wall(f);
    f.rect(0, 0, 16, 2, LIME);
    f.rect(0, 0, 2, 12, WOOD);
    f.rect(1, 0, 1, 12, DARK);
    stones(f);
  },
  chimney: (f) => {
    roof(f);
    f.rect(4, 2, 8, 11, '#5f5c56');
    f.rect(5, 3, 6, 9, '#8f8b81');
    f.rect(6, 4, 4, 4, '#2b2623');
    f.rect(5, 9, 6, 1, '#6f6c65');
  },
  gravel: (f) => {
    f.speckle('#b3aa94', '#c6beaa', '#998f79', 47, 0.2);
  },
};

if (process.argv[1]?.endsWith('hamlet.ts') === true) {
  const art = sheet(NAMES.length);
  NAMES.forEach((name, n) => DRAW[name](art.frame(n)));
  art.save('content/tilesets/hamlet.png');
  // Everything blocks a walker but the ground underfoot, the doorstep and the pegs. None hides what is behind.
  const open: readonly Hamlet[] = ['path', 'cobbles', 'peg', 'planks', 'flags', 'mark', 'gravel'];
  const tiles = Object.fromEntries(NAMES.flatMap((n, i) => (open.includes(n) ? [] : [[String(i), { blocksMove: true }]])));
  writeFileSync('content/tilesets/hamlet.tileset.json', `${JSON.stringify({ image: 'hamlet.png', columns: NAMES.length, count: NAMES.length, tiles }, null, 2)}\n`);
}
