import { writeFileSync } from 'node:fs';
import { type Frame, mirror, noise, type Palette, type Rows, sheet } from './pixels.ts';

/**
 * Draws content/sprites/props.png, works.png, heron.png and duck.png: the
 * built things of a tenancy and the water works, one frame each, and the birds.
 *   node tools/props.ts
 */
const INK = '#33241a';
const DARK = '#573c28';
const WOOD = '#86603e';
const LIGHT = '#b08455';
const PALE = '#d3b07c';
const STONE = '#a5a298';
const STONE_DARK = '#75726a';
const STONE_LIGHT = '#c7c4b8';
const LEAF = '#4f8a3c';
const LEAF_DARK = '#38682d';
const LEAF_LIGHT = '#77b04f';
const STRAW = '#dcb75e';
const STRAW_DARK = '#b48f40';
const STRAW_LIGHT = '#f0d587';
const TILE = '#a4553c';
const TILE_LIGHT = '#c06f50';
const TILE_DARK = '#7f3d2c';
const BLUE = '#4a78b0';
const WATER = '#5aaee0';
const PAPER = '#efe5c8';
const RED = '#c9523f';

type Draw = (f: Frame) => void;
const post = (f: Frame, x: number, y: number, h: number, w = 2): void => {
  f.rect(x, y, w, h, WOOD);
  f.rect(x, y, 1, h, LIGHT);
  f.rect(x, y, w, 1, PALE);
};
const rail = (f: Frame, y: number, x = 0, w = 16): void => {
  f.rect(x, y, w, 2, WOOD);
  f.rect(x, y, w, 1, LIGHT);
};
const boards = (f: Frame, x: number, y: number, w: number, h: number): void => {
  f.rect(x, y, w, h, WOOD);
  for (let i = x; i < x + w; i += 3) f.rect(i, y, 1, h, LIGHT);
  for (let i = x + 2; i < x + w; i += 3) f.rect(i, y, 1, h, DARK);
};
const gable = (f: Frame, x: number, y: number, w: number, h: number, [base, light, dark]: readonly [string, string, string]): void => {
  for (let j = 0; j < h; j++) {
    const inset = Math.max(0, 2 - j);
    f.rect(x + inset, y + j, w - inset * 2, 1, j === 0 ? light : j % 3 === 2 ? dark : base);
  }
};
const leaves = (f: Frame, x0: number, y0: number, w: number, h: number, seed: number): void => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if ((x === 0 || x === w - 1) && (y === 0 || y === h - 1)) continue;
      const n = noise(x, y, seed);
      f.set(x0 + x, y0 + y, n < 0.25 ? LEAF_DARK : n > 0.78 ? LEAF_LIGHT : LEAF);
    }
};
const ROOF = [TILE, TILE_LIGHT, TILE_DARK] as const;

const PROPS: Readonly<Record<string, Draw>> = {
  wattle_fence: (f) => {
    for (let y = 5; y < 13; y++) for (let x = 0; x < 16; x++) f.set(x, y, (Math.floor(x / 4) + y) % 2 === 0 ? LIGHT : (x + y) % 3 === 0 ? DARK : WOOD);
    for (const x of [1, 7, 13]) post(f, x, 3, 12);
  },
  post_rail: (f) => {
    rail(f, 5);
    rail(f, 10);
    for (const x of [1, 13]) post(f, x, 3, 12);
  },
  hedge: (f) => {
    leaves(f, 0, 3, 16, 12, 5);
    f.rect(1, 14, 14, 1, '#2c5224');
    for (const [x, y] of [[4, 6], [11, 9]] as const) f.set(x, y, '#e8dff0');
  },
  field_gate: (f) => {
    for (const y of [5, 8, 11]) rail(f, y, 2, 12);
    for (let k = 0; k < 8; k++) f.set(3 + k + (k >> 2), 12 - k, PALE);
    for (const x of [0, 14]) post(f, x, 3, 12);
  },
  tool_shed: (f) => {
    boards(f, 1, 7, 14, 8);
    gable(f, 0, 1, 16, 7, ROOF);
    f.rect(6, 9, 4, 6, INK);
    f.rect(7, 10, 2, 5, DARK);
    f.rect(11, 9, 3, 3, BLUE);
    f.set(11, 9, '#a9cfe0');
  },
  seed_bin: (f) => {
    boards(f, 2, 7, 12, 8);
    f.rect(1, 4, 14, 3, LIGHT);
    f.rect(1, 4, 14, 1, PALE);
    f.rect(1, 7, 14, 1, DARK);
    f.rect(2, 11, 12, 1, DARK);
    f.rect(7, 7, 2, 2, STONE);
  },
  scarecrow: (f) => {
    f.rect(7, 4, 2, 11, DARK);
    rail(f, 7, 1, 14);
    f.rect(4, 7, 8, 5, BLUE);
    f.rect(4, 7, 8, 1, '#6f9ad0');
    f.set(6, 10, RED);
    for (const x of [0, 1, 14, 15]) f.set(x, 8, STRAW);
    f.rect(6, 3, 4, 4, STRAW_LIGHT);
    f.set(7, 4, INK);
    f.set(9, 4, INK);
    f.rect(4, 2, 8, 1, STRAW_DARK);
    f.rect(6, 0, 4, 2, STRAW);
  },
  hop_poles: (f) => {
    for (const x of [2, 7, 12]) {
      post(f, x, 0, 15);
      for (let y = 3; y < 14; y += 2) {
        f.rect(x - 1 + ((y >> 1) % 2) * 2, y, 2, 2, y % 4 === 1 ? LEAF_LIGHT : LEAF);
      }
    }
    f.rect(1, 1, 14, 1, PALE);
  },
  bench: (f) => {
    rail(f, 6, 1, 14);
    f.rect(1, 9, 14, 2, LIGHT);
    f.rect(1, 9, 14, 1, PALE);
    for (const x of [2, 12]) f.rect(x, 11, 2, 4, DARK);
    for (const x of [2, 12]) f.rect(x, 8, 2, 1, DARK);
  },
  table: (f) => {
    f.rect(1, 4, 14, 6, LIGHT);
    f.rect(1, 4, 14, 1, PALE);
    f.rect(1, 7, 14, 1, WOOD);
    f.rect(1, 10, 14, 1, DARK);
    for (const x of [2, 12]) f.rect(x, 11, 2, 4, DARK);
    f.rect(6, 4, 3, 2, PAPER);
    f.set(11, 5, RED);
  },
  well_head: (f) => {
    f.ellipse(8, 11, 6, 3.5, STONE_DARK);
    f.ellipse(8, 10, 6, 3, STONE);
    f.ellipse(8, 10, 4, 1.6, '#26415c');
    for (const x of [2, 4, 11, 13]) f.set(x, 12, STONE_LIGHT);
    f.rect(2, 3, 1, 7, DARK);
    f.rect(13, 3, 1, 7, DARK);
    gable(f, 1, 0, 14, 4, ROOF);
    f.rect(8, 4, 1, 4, PALE);
    f.rect(7, 8, 3, 2, WOOD);
  },
  hay_rick: (f) => {
    f.ellipse(8, 9, 6.5, 6, STRAW);
    f.rect(2, 9, 13, 5, STRAW);
    for (let n = 0; n < 22; n++) f.rect(3 + Math.floor(noise(n, 0, 9) * 11), 5 + Math.floor(noise(n, 1, 9) * 9), 1, 2, n % 2 === 0 ? STRAW_DARK : STRAW_LIGHT);
    f.rect(5, 3, 7, 1, STRAW_LIGHT);
    f.rect(2, 14, 13, 1, STRAW_DARK);
    f.rect(8, 1, 1, 3, DARK);
  },
  bee_skep: (f) => {
    f.ellipse(8, 8, 5, 5.5, STRAW);
    f.rect(3, 8, 11, 4, STRAW);
    for (const y of [4, 6, 8, 10]) f.rect(y < 5 ? 5 : 3, y, y < 5 ? 7 : 11, 1, STRAW_DARK);
    f.rect(7, 10, 3, 2, INK);
    f.rect(1, 12, 14, 1, PALE);
    f.rect(1, 13, 14, 1, WOOD);
    f.rect(3, 14, 1, 1, DARK);
    f.rect(12, 14, 1, 1, DARK);
    for (const [x, y] of [[13, 3], [1, 6]] as const) f.set(x, y, '#f4c430');
  },
  drying_rack: (f) => {
    rail(f, 3, 1, 14);
    for (const [x, h, a, b] of [[3, 7, LEAF, LEAF_LIGHT], [7, 6, STRAW, STRAW_LIGHT], [11, 7, LEAF_DARK, LEAF]] as const) {
      f.rect(x, 5, 2, h, a);
      f.rect(x - 1, 7, 1, h - 2, b);
      f.rect(x + 2, 7, 1, h - 3, a);
    }
    for (const x of [0, 14]) post(f, x, 2, 13);
  },
  hand_cart: (f) => {
    boards(f, 1, 5, 10, 5);
    f.rect(1, 5, 10, 1, PALE);
    f.rect(2, 3, 8, 2, STRAW);
    f.rect(3, 2, 5, 1, STRAW_LIGHT);
    rail(f, 8, 11, 5);
    f.ellipse(6, 11, 3.4, 3.4, INK);
    f.ellipse(6, 11, 2.2, 2.2, LIGHT);
    f.rect(6, 9, 1, 5, DARK);
    f.rect(4, 11, 5, 1, DARK);
    f.rect(13, 10, 1, 4, DARK);
  },
  way_post: (f) => {
    post(f, 7, 1, 14);
    f.rect(3, 3, 10, 3, LIGHT);
    f.set(13, 4, LIGHT);
    f.rect(3, 3, 10, 1, PALE);
    f.rect(2, 7, 9, 3, LIGHT);
    f.set(1, 8, LIGHT);
    f.rect(2, 7, 9, 1, PALE);
    f.rect(5, 4, 6, 1, DARK);
    f.rect(4, 8, 5, 1, DARK);
  },
  mill_house: (f) => {
    f.rect(1, 7, 14, 8, STONE);
    for (const [x, y] of [[2, 8], [6, 8], [11, 8], [4, 10], [13, 11], [2, 13], [10, 13]] as const) f.rect(x, y, 2, 1, STONE_LIGHT);
    f.rect(1, 14, 14, 1, STONE_DARK);
    gable(f, 0, 1, 16, 7, ROOF);
    f.rect(6, 9, 4, 6, INK);
    f.rect(7, 10, 2, 5, WOOD);
    f.rect(2, 10, 2, 2, BLUE);
    f.rect(12, 10, 2, 2, BLUE);
    f.rect(11, 0, 2, 3, STONE_DARK);
  },
  granary: (f) => {
    boards(f, 2, 7, 12, 6);
    gable(f, 0, 0, 16, 8, [STRAW, STRAW_LIGHT, STRAW_DARK]);
    f.rect(6, 8, 4, 5, INK);
    f.rect(7, 9, 2, 4, DARK);
    for (const x of [2, 11]) {
      f.rect(x, 13, 3, 1, STONE_LIGHT);
      f.rect(x + 1, 14, 1, 1, STONE_DARK);
    }
  },
  boundary_stone: (f) => {
    f.rect(5, 3, 6, 12, STONE);
    f.rect(6, 2, 4, 1, STONE);
    f.rect(5, 3, 1, 11, STONE_LIGHT);
    f.rect(10, 3, 1, 12, STONE_DARK);
    f.rect(6, 6, 4, 1, STONE_DARK);
    f.rect(7, 5, 1, 4, STONE_DARK);
    f.rect(4, 14, 8, 1, LEAF_DARK);
  },
};

const wheel = (turn: number): Draw => (f) => {
  f.ellipse(8, 8, 7, 7, WOOD);
  f.ellipse(8, 8, 5, 5, '#3c5a6c');
  for (let r = -6; r <= 6; r++)
    for (const a of [0, 1, 2, 3]) {
      const angle = (a * Math.PI) / 4 + (turn * Math.PI) / 16;
      f.set(Math.round(8 + r * Math.cos(angle)), Math.round(8 + r * Math.sin(angle)), a % 2 === 0 ? LIGHT : WOOD);
    }
  // Paddles on the rim.
  for (let p = 0; p < 8; p++) {
    const angle = (p * Math.PI) / 4 + (turn * Math.PI) / 16;
    f.rect(Math.round(7.5 + 6.6 * Math.cos(angle)), Math.round(7.5 + 6.6 * Math.sin(angle)), 2, 2, DARK);
  }
  f.rect(7, 7, 3, 3, STONE_DARK);
  f.set(8, 8, STONE_LIGHT);
};
/** Two posts and a beam; `up` is how far the board is raised. */
const sluice = (up: boolean): Draw => (f) => {
  if (up) {
    f.rect(3, 11, 10, 3, WATER);
    f.rect(4, 12, 3, 1, '#d6eef8');
    f.rect(9, 13, 3, 1, '#d6eef8');
  }
  boards(f, 3, up ? 3 : 7, 10, up ? 4 : 7);
  f.rect(3, up ? 6 : 13, 10, 1, INK);
  f.rect(7, 0, 2, up ? 4 : 8, STONE_DARK);
  f.rect(7, 0, 1, up ? 4 : 8, STONE_LIGHT);
  for (const x of [1, 13]) post(f, x, 1, 14);
  rail(f, 2, 0, 16);
};
const WORKS: Readonly<Record<string, Draw>> = {
  sluice_open: sluice(true),
  sluice_closed: sluice(false),
  weir: (f) => {
    f.rect(0, 5, 16, 8, STONE_DARK);
    for (const [x, y, w] of [[0, 5, 4], [5, 5, 2], [9, 5, 3], [13, 5, 3], [0, 8, 2], [3, 8, 3], [10, 8, 4], [0, 11, 4], [10, 11, 2], [13, 11, 3]] as const) {
      f.rect(x, y, w, 2, STONE);
      f.rect(x, y, w, 1, STONE_LIGHT);
    }
    f.rect(6, 5, 4, 8, WATER);
    f.rect(6, 5, 4, 1, '#a9dcf0');
    for (const [x, y, h] of [[6, 7, 3], [8, 6, 4], [9, 9, 3]] as const) f.rect(x, y, 1, h, '#eef9ff');
    f.rect(5, 13, 6, 1, '#eef9ff');
  },
  wheel: wheel(0),
  wheel_1: wheel(1),
  wheel_2: wheel(2),
  wheel_3: wheel(3),
  stew_stake: (f) => {
    post(f, 7, 2, 13);
    f.rect(9, 3, 5, 4, RED);
    f.rect(9, 3, 5, 1, '#e08a72');
    f.set(13, 6, '#00000000');
    f.set(10, 5, PAPER);
    f.set(11, 4, PAPER);
    f.set(12, 5, PAPER);
    f.rect(6, 1, 4, 1, STRAW);
  },
  eel_trap: (f) => {
    f.ellipse(7, 9, 6, 4, LIGHT);
    for (let x = 2; x < 13; x += 2) f.rect(x, 6, 1, 7, WOOD);
    for (const y of [7, 11]) f.rect(2, y, 11, 1, PALE);
    f.rect(12, 7, 3, 5, INK);
    f.rect(12, 7, 1, 5, DARK);
    f.rect(6, 3, 1, 3, STRAW);
    f.rect(7, 3, 3, 1, STRAW);
  },
  gauge: (f) => {
    f.rect(6, 1, 4, 14, PAPER);
    f.rect(9, 1, 1, 14, '#c2b48f');
    for (let y = 2; y < 15; y += 2) f.rect(6, y, y % 4 === 2 ? 3 : 2, 1, INK);
    f.rect(6, 5, 4, 1, RED);
    f.rect(6, 11, 4, 1, BLUE);
  },
};

/** The heron, looking west: standing, and with a leg up. */
const HERON: Palette = { k: '#2c3038', g: '#93a2b4', d: '#66758a', w: '#eef2f4', y: '#e8b040', l: '#8a6a3c' };
const BODY: Rows = [
  '................',
  '...www..........',
  '.yywkwkk........',
  '....ww..k.......',
  '....ww..........',
  '....ww..........',
  '.....ww.gg......',
  '.....wgggggg....',
  '.....ggggggdd...',
  '.....gggdddddd..',
  '......gggddd.dk.',
];
const STAND: Rows = [...BODY, '.......l.l......', '.......l.l......', '.......l.l......', '......ll.l......', '........ll......'];
const STEP: Rows = [...BODY, '.......l.l......', '......l..l......', '......ll.l......', '.........l......', '........ll......'];

function draw(file: string, frames: Readonly<Record<string, Draw>>, more: Record<string, { frames: number[]; ms: number }> = {}, outline = true): void {
  const names = Object.keys(frames);
  const art = sheet(names.length);
  names.forEach((name, n) => {
    const f = art.frame(n);
    frames[name]?.(f);
    if (outline) f.outline(INK);
  });
  art.save(`content/sprites/${file}.png`);
  const animations = { idle: { frames: [0], ms: 1000 }, ...Object.fromEntries(names.map((n, i) => [n, { frames: [i], ms: 1000 }])), ...more };
  writeFileSync(`content/sprites/${file}.sprite.json`, `${JSON.stringify({ image: `${file}.png`, frameWidth: 32, frameHeight: 32, animations }, null, 2)}\n`);
}
draw('props', PROPS);
const first = Object.keys(WORKS).indexOf('wheel');
draw('works', WORKS, { wheel_turning: { frames: [0, 1, 2, 3].map((n) => first + n), ms: 140 } });
/** The duck, looking west: two steps of a waddle. */
const DUCK: Palette = { k: '#1f2a22', g: '#2f7d4c', w: '#f2f0e6', b: '#9a7148', d: '#6f4f33', l: '#c7a477', y: '#e8a93a' };
const FLOAT: Rows = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '...ggg..........',
  '..gkggg.........',
  'yyggggg.........',
  '...wwww.....d...',
  '...bbbbbbbbdd...',
  '...bbllllbbb....',
  '...bbbllllb.....',
  '....bbbbbb......',
];
const heron = (rows: Rows): Draw => (f) => f.art(rows, HERON);
const duck = (rows: Rows): Draw => (f) => f.art(rows, DUCK);
const WADDLE: readonly Rows[] = [[...FLOAT, '.....y..y.......', '....yy.yy.......'], [...FLOAT, '......yy........', '.....yyy........']];
const ways = { south: 0, east: 0, north: 2, west: 2 };
const walks = (ms: number) => ({
  walk: { frames: [0, 1], ms },
  ...Object.fromEntries(Object.entries(ways).flatMap(([way, n]) => [[`idle_${way}`, { frames: [n], ms: 1000 }], [`walk_${way}`, { frames: [n, n + 1], ms }]])),
});
draw('heron', { stand: heron(mirror(STAND)), step: heron(mirror(STEP)), stand_west: heron(STAND), step_west: heron(STEP) }, walks(350));
const [one = FLOAT, two = FLOAT] = WADDLE;
draw('duck', { stand: duck(mirror(one)), step: duck(mirror(two)), stand_west: duck(one), step_west: duck(two) }, walks(200));
