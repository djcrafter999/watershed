import { writeFileSync } from 'node:fs';
import { type Frame, noise, sheet } from './pixels.ts';

/**
 * Draws content/sprites/items.png: one icon for each item, named as in
 * content/items/, and the coin.
 *   node tools/icons.ts
 */
const INK = '#33241a';
const DARK = '#573c28';
const WOOD = '#86603e';
const LIGHT = '#b08455';
const PALE = '#d3b07c';
const STEEL = '#aeb9c3';
const SHINE = '#e4ebf0';
const IRON = '#6f7a85';
const STONE = '#a5a298';
const STONE_DARK = '#75726a';
const STONE_LIGHT = '#c7c4b8';
const EARTH = '#7a5233';
const SACK = ['#cdb48a', '#e8d5ae', '#9c8259'] as const;
const LEAF = '#4f8a3c';
const LEAF_LIGHT = '#7fbb52';
const GOLD = '#e0b13f';
const GOLD_LIGHT = '#f7da80';
const ROPE = '#c7a86a';
type Draw = (f: Frame) => void;
type Spots = readonly (readonly [number, number])[];
const at = (f: Frame, spots: Spots, color: string): void => spots.forEach(([x, y]) => f.set(x, y, color));
const line = (f: Frame, x0: number, y0: number, x1: number, y1: number, color: string, w = 1): void => {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) f.rect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), w, 1, color);
};

/** A small tied bag of seed, with a drawing of what it grows. */
const seeds = (mark: Draw): Draw => (f) => {
  f.ellipse(8, 10, 5, 4.4, SACK[0]);
  f.rect(4, 8, 2, 5, SACK[1]);
  f.rect(11, 8, 2, 5, SACK[2]);
  f.rect(6, 4, 5, 2, SACK[1]);
  f.rect(6, 3, 1, 1, SACK[0]);
  f.rect(10, 3, 1, 1, SACK[0]);
  f.rect(6, 6, 5, 1, '#a4553c');
  mark(f);
};
/** A full sack of what was milled, open at the top. */
const sack = (heap: string, light: string, label: string): Draw => (f) => {
  f.rect(3, 6, 10, 8, SACK[0]);
  f.rect(3, 6, 2, 8, SACK[1]);
  f.rect(11, 6, 2, 8, SACK[2]);
  f.ellipse(8, 5, 5, 2, SACK[2]);
  f.ellipse(8, 4.6, 4, 2, heap);
  at(f, [[6, 4], [8, 3], [10, 4]], light);
  f.rect(6, 9, 4, 3, label);
};
/** A sheaf tied in the middle. */
const sheaf = (stalk: string, shade: string, head: Draw): Draw => (f) => {
  for (const x of [4, 6, 8, 10, 12]) {
    line(f, x, 4, 8 + Math.round((x - 8) / 3), 9, x % 4 === 0 ? stalk : shade);
    line(f, 8 + Math.round((x - 8) / 3), 9, x, 14, x % 4 === 0 ? shade : stalk);
  }
  f.rect(6, 9, 5, 2, ROPE);
  head(f);
};
const ears = (base: string, light: string): Draw => (f) => {
  for (const x of [4, 6, 8, 10, 12]) {
    f.rect(x, 2, 1, 4, base);
    f.set(x - 1, 3, light);
    f.set(x + 1, 4, light);
    f.set(x, 1, light);
  }
};
const spade = (haft: string, blade: string, shine: string, wide: number): Draw => (f) => {
  line(f, 12, 2, 7, 8, haft, 2);
  f.rect(11, 1, 4, 1, haft);
  f.rect(13, 2, 1, 3, haft);
  for (let k = 0; k < 5; k++) f.rect(Math.max(1, 6 - k), 8 + k, wide - (k === 4 ? 2 : 0), 1, blade);
  line(f, 5, 9, 2, 12, shine);
};
const boards = (n: number, tie: boolean): Draw => (f) => {
  for (let k = 0; k < n; k++) {
    f.rect(1 + k, 3 + k * 3, 13, 2, k % 2 === 0 ? LIGHT : WOOD);
    f.rect(1 + k, 3 + k * 3, 13, 1, PALE);
    f.rect(13 + k, 3 + k * 3, 1, 2, DARK);
  }
  if (tie) for (const x of [4, 11]) f.rect(x, 2, 1, n * 3 + 2, ROPE);
};
const fish = (back: string, belly: string, fin: string, small: boolean): Draw => (f) => {
  const [rx, ry, cx] = small ? [3, 1.6, 6] : [5.4, 3.2, 7];
  f.ellipse(cx, 8, rx, ry, back);
  f.ellipse(cx, 9, rx - 1, ry - 1, belly);
  const tail = Math.round(cx + rx);
  for (let k = 0; k < (small ? 2 : 3); k++) f.rect(tail + k, 8 - k, 1, 1 + k * 2, fin);
  f.set(Math.round(cx - rx) + (small ? 1 : 2), small ? 8 : 7, INK);
  if (!small) f.rect(6, 4, 3, 1, fin);
};
const gear = (inside: Draw): Draw => (f) => {
  f.ellipse(8, 8, 5.4, 5.4, STONE);
  f.ellipse(7.6, 7.4, 4, 4, STONE_LIGHT);
  inside(f);
};

const ICONS: Readonly<Record<string, Draw>> = {
  coin: (f) => {
    f.ellipse(8, 8, 5.4, 5.4, GOLD);
    f.ellipse(7.6, 7.6, 3.8, 3.8, GOLD_LIGHT);
    line(f, 5, 7, 8, 9, '#a97a24');
    line(f, 8, 9, 11, 7, '#a97a24');
    line(f, 6, 10, 10, 10, '#a97a24');
  },
  spade: spade(LIGHT, STEEL, SHINE, 5),
  ditching_spade: (f) => {
    spade(DARK, STEEL, SHINE, 6)(f);
    f.rect(6, 7, 3, 2, GOLD);
  },
  hand_barrow: (f) => {
    line(f, 1, 9, 14, 9, PALE);
    f.rect(3, 6, 10, 5, WOOD);
    f.rect(3, 6, 10, 1, LIGHT);
    for (const x of [5, 8, 11]) f.rect(x, 7, 1, 4, DARK);
    f.ellipse(8, 5, 4, 1.8, EARTH);
    f.rect(1, 8, 14, 1, LIGHT);
  },
  wheelbarrow: (f) => {
    f.ellipse(8, 5, 4.5, 2, EARTH);
    f.rect(3, 5, 10, 4, WOOD);
    f.rect(3, 5, 10, 1, PALE);
    f.rect(4, 9, 8, 1, DARK);
    line(f, 12, 7, 15, 6, LIGHT);
    f.rect(11, 10, 1, 4, DARK);
    f.ellipse(4, 12, 2.4, 2.4, IRON);
    f.set(4, 12, SHINE);
  },
  earth: (f) => {
    f.ellipse(8, 11, 6, 4, EARTH);
    f.ellipse(7, 8, 3.4, 2.6, '#8f6440');
    at(f, [[5, 8], [8, 7], [10, 10], [4, 11], [7, 12]], '#b08455');
    at(f, [[9, 9], [11, 12], [6, 10], [3, 12]], DARK);
  },
  survey_staff: (f) => {
    f.rect(7, 1, 3, 14, '#efe5c8');
    for (const y of [1, 5, 9, 13]) f.rect(7, y, 3, 2, '#c9523f');
    f.rect(9, 1, 1, 14, '#a8432f');
    f.rect(3, 4, 4, 1, IRON);
    f.rect(2, 3, 2, 3, STEEL);
  },
  turf: (f) => {
    f.rect(2, 6, 12, 7, EARTH);
    f.rect(2, 4, 12, 4, LEAF);
    for (let x = 2; x < 14; x++) {
      if (noise(x, 1, 5) > 0.5) f.set(x, 3, LEAF_LIGHT);
      if (noise(x, 2, 5) > 0.5) f.set(x, 8, LEAF);
      if (noise(x, 3, 5) > 0.7) f.set(x, 5, LEAF_LIGHT);
    }
    at(f, [[4, 11], [8, 10], [11, 11]], '#a07850');
  },
  stone: (f) => {
    f.ellipse(6, 10, 4.6, 3.6, STONE);
    f.ellipse(11, 11, 3.4, 2.8, STONE_DARK);
    f.ellipse(9, 6, 3.4, 2.6, STONE);
    at(f, [[4, 8], [5, 8], [8, 5], [9, 4], [10, 10]], STONE_LIGHT);
  },
  barley_seed: seeds((f) => at(f, [[8, 8], [7, 9], [9, 9], [8, 10], [7, 11], [9, 11], [8, 12]], '#a97a24')),
  oat_seed: seeds((f) => at(f, [[8, 8], [6, 9], [10, 9], [8, 10], [6, 11], [10, 11], [8, 12]], '#f7f3dc')),
  rice_seed: seeds((f) => {
    line(f, 8, 8, 8, 12, LEAF);
    at(f, [[7, 9], [9, 10], [6, 8], [10, 9]], LEAF_LIGHT);
  }),
  turnip_seed: seeds((f) => {
    f.ellipse(8, 11, 2, 1.8, '#a65fb0');
    at(f, [[8, 8], [7, 8], [9, 8]], LEAF);
  }),
  flax_seed: seeds((f) => {
    at(f, [[8, 8], [7, 9], [9, 9], [8, 10]], '#5a8fe8');
    f.set(8, 9, '#f7da80');
    f.rect(8, 11, 1, 2, LEAF);
  }),
  hop_sets: (f) => {
    line(f, 4, 14, 12, 4, '#8a7a42', 2);
    line(f, 8, 14, 4, 5, '#6d6034', 2);
    at(f, [[12, 3], [13, 3], [3, 4], [4, 4], [11, 7], [5, 8]], LEAF_LIGHT);
    f.rect(6, 10, 4, 2, ROPE);
  },
  cress_slips: (f) => {
    for (const [x, y] of [[4, 5], [8, 3], [12, 6], [6, 8], [10, 9]] as const) {
      line(f, x, y, 8, 14, LEAF);
      f.ellipse(x, y, 1.6, 1.6, '#3da656');
      f.set(x - 1, y - 1, '#7ddb8c');
    }
  },
  osier_setts: (f) => {
    for (const [x, c] of [[4, '#b5713a'], [6, '#d08a48'], [8, '#b5713a'], [10, '#d08a48'], [12, '#b5713a']] as const) {
      line(f, x + 1, 2, x - 1, 14, c);
      f.set(x + 1, 1, PALE);
    }
    f.rect(3, 8, 10, 2, ROPE);
  },
  barley: sheaf('#d9ab42', '#b48628', ears(GOLD, GOLD_LIGHT)),
  oats: sheaf('#cdbb84', '#a4925c', (f) => {
    for (const x of [3, 6, 9, 12]) at(f, [[x, 2], [x + 1, 3], [x - 1, 4], [x + 1, 5]], '#f3ebcd');
  }),
  rice: sheaf('#8fb356', '#6b8f3c', (f) => {
    for (const x of [3, 7, 11]) {
      line(f, x + 1, 2, x - 1, 5, '#f0e6b0');
      line(f, x + 2, 2, x + 3, 5, '#f0e6b0');
    }
  }),
  flax: sheaf('#a9b56a', '#86944a', (f) => {
    for (const [x, y] of [[4, 3], [8, 2], [12, 3], [6, 5], [10, 5]] as const) {
      at(f, [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]], '#6f9ff0');
      f.set(x, y, GOLD_LIGHT);
    }
  }),
  turnip: (f) => {
    f.ellipse(8, 10, 4.6, 4, '#f0e8f2');
    f.rect(4, 7, 9, 3, '#a65fb0');
    f.rect(5, 7, 3, 1, '#c98ad0');
    f.rect(8, 14, 1, 1, '#d8c8dc');
    for (const [x, y] of [[4, 2], [8, 1], [12, 2]] as const) line(f, 8, 6, x, y, x === 8 ? LEAF_LIGHT : LEAF, 2);
  },
  hops: (f) => {
    for (const [x, y] of [[4, 6], [10, 5], [7, 10]] as const) {
      f.ellipse(x + 0.5, y + 1, 2.4, 3, '#a9c85a');
      at(f, [[x - 1, y], [x + 1, y + 1], [x, y + 3]], '#d6ea8c');
      at(f, [[x + 1, y - 1], [x, y + 1], [x + 1, y + 3]], '#7d9c3c');
    }
    line(f, 3, 2, 12, 2, LEAF);
    at(f, [[13, 3], [14, 4], [13, 4]], LEAF);
  },
  watercress: (f) => {
    for (const [x, y] of [[4, 5], [7, 3], [11, 4], [5, 8], [9, 7], [12, 8]] as const) {
      f.ellipse(x, y, 2, 2, x % 2 === 0 ? '#2c8443' : '#3da656');
      f.set(x - 1, y - 1, '#7ddb8c');
    }
    f.rect(6, 10, 5, 4, LEAF);
    f.rect(6, 10, 5, 1, ROPE);
    at(f, [[7, 1], [11, 2]], '#ffffff');
  },
  withies: (f) => {
    for (const [x, c] of [[2, '#c67a3a'], [4, '#dd9450'], [6, '#c67a3a'], [8, '#dd9450'], [10, '#c67a3a']] as const) line(f, x, 13, x + 4, 2, c);
    line(f, 3, 9, 12, 10, ROPE);
    line(f, 5, 5, 13, 6, ROPE);
  },
  plank: boards(3, false),
  weir_boards: (f) => {
    boards(3, true)(f);
    f.rect(1, 13, 14, 2, '#5aaee0');
    at(f, [[3, 13], [8, 13], [12, 14]], '#eef9ff');
  },
  nails: (f) => {
    for (const [x, y] of [[3, 3], [8, 2], [11, 6], [5, 8]] as const) {
      f.rect(x - 1, y, 3, 1, SHINE);
      f.rect(x, y + 1, 1, 5, STEEL);
      f.set(x, y + 6, IRON);
    }
  },
  sluice_kit: (f) => {
    f.rect(2, 2, 2, 12, WOOD);
    f.rect(12, 2, 2, 12, WOOD);
    f.rect(1, 2, 14, 2, LIGHT);
    f.rect(1, 2, 14, 1, PALE);
    f.rect(4, 7, 8, 6, WOOD);
    for (const x of [4, 7, 10]) f.rect(x, 7, 1, 6, LIGHT);
    f.rect(7, 1, 2, 7, IRON);
  },
  wheel_kit: (f) => {
    f.ellipse(8, 8, 6, 6, WOOD);
    f.ellipse(8, 8, 4, 4, '#4c6c7e');
    line(f, 8, 3, 8, 13, LIGHT);
    line(f, 3, 8, 13, 8, LIGHT);
    for (const [x, y] of [[8, 1], [8, 14], [1, 8], [14, 8], [3, 3], [12, 3], [3, 12], [12, 12]] as const) f.rect(x, y, 2, 1, DARK);
    f.rect(7, 7, 3, 3, IRON);
  },
  stew_stake: (f) => {
    f.rect(7, 2, 2, 12, WOOD);
    f.rect(7, 2, 1, 12, LIGHT);
    f.rect(9, 3, 5, 4, '#c9523f');
    at(f, [[10, 5], [11, 4], [12, 5]], '#efe5c8');
    f.rect(3, 13, 10, 1, '#5aaee0');
  },
  eel_trap: (f) => {
    f.ellipse(7, 8, 5.4, 3.6, LIGHT);
    for (let x = 2; x < 12; x += 2) f.rect(x, 5, 1, 7, WOOD);
    f.rect(11, 6, 3, 5, DARK);
    f.rect(2, 8, 10, 1, PALE);
  },
  staff_gauge: (f) => {
    f.rect(6, 1, 5, 14, '#efe5c8');
    for (let y = 2; y < 15; y += 2) f.rect(6, y, y % 4 === 2 ? 3 : 2, 1, INK);
    f.rect(6, 5, 5, 1, '#c9523f');
    f.rect(6, 11, 5, 1, '#4a78b0');
  },
  flour: sack('#faf7ee', '#ffffff', '#d9ab42'),
  oatmeal: sack('#e2d2a4', '#f6ecc9', '#8a7a42'),
  hulled_rice: sack('#fffdf4', '#ffffff', '#6b8f3c'),
  linen: (f) => {
    f.rect(2, 5, 12, 8, '#e9e4d6');
    for (const y of [7, 10]) f.rect(2, y, 12, 1, '#c3bca8');
    f.rect(2, 5, 12, 1, '#ffffff');
    f.ellipse(3, 9, 1.6, 4, '#d6cfbd');
    f.rect(8, 5, 2, 8, '#6f9ff0');
  },
  millstones: gear((f) => {
    f.rect(7, 7, 3, 3, DARK);
    for (const [x, y] of [[8, 3], [8, 13], [3, 8], [13, 8]] as const) line(f, 8, 8, x, y, STONE_DARK);
    f.rect(7, 7, 2, 2, INK);
  }),
  fulling_stocks: (f) => {
    f.rect(1, 12, 14, 2, WOOD);
    for (const x of [3, 9]) {
      f.rect(x, 6, 4, 6, LIGHT);
      f.rect(x, 6, 4, 1, PALE);
      line(f, x + 2, 5, x + 4, 1, DARK, 2);
    }
    f.rect(1, 12, 14, 1, PALE);
  },
  rice_huller: (f) => {
    f.rect(3, 10, 10, 4, WOOD);
    f.rect(3, 10, 10, 1, LIGHT);
    f.ellipse(8, 7, 5, 3, STONE);
    f.ellipse(8, 6, 4, 2, STONE_LIGHT);
    at(f, [[6, 6], [8, 5], [10, 6], [8, 7]], '#f0e6b0');
    f.rect(12, 2, 1, 5, DARK);
  },
  fish_net: (f) => {
    line(f, 14, 1, 9, 6, LIGHT, 2);
    f.ellipse(6, 9, 5, 5, DARK);
    f.ellipse(6, 9, 4, 4, '#dfe6dc');
    for (let k = -4; k <= 4; k += 2) for (let j = -4; j <= 4; j++) if (k * k + j * j < 16) {
      f.set(6 + k, 9 + j, '#7d8f82');
      f.set(6 + j, 9 + k, '#7d8f82');
    }
  },
  carp_fry: (f) => {
    f.rect(2, 4, 11, 9, '#8ccbe8');
    f.rect(2, 3, 11, 1, '#d6eef8');
    f.rect(1, 3, 1, 10, IRON);
    f.rect(13, 3, 1, 10, IRON);
    f.rect(2, 13, 11, 1, IRON);
    for (const [x, y] of [[3, 6], [7, 9], [8, 5]] as const) {
      f.rect(x, y, 3, 1, '#c98a3a');
      f.set(x + 3, y - 1, '#c98a3a');
      f.set(x, y, INK);
    }
  },
  carp: fish('#b98434', '#f0d08a', '#8a5c22', false),
  eel: (f) => {
    const body: Spots = [[2, 4], [3, 3], [4, 3], [5, 4], [6, 5], [7, 6], [8, 6], [9, 5], [10, 4], [11, 4], [12, 5], [13, 6], [13, 7], [12, 8], [11, 9], [10, 10], [9, 11], [8, 12], [7, 12], [6, 12], [5, 11]];
    for (const [x, y] of body) f.rect(x, y, 2, 2, '#4d5f4a');
    for (const [x, y] of body) f.set(x, y + 1, '#8da07a');
    f.set(2, 4, '#f7da80');
  },
};
const names = Object.keys(ICONS);
const art = sheet(names.length, { columns: 11 });
names.forEach((name, n) => {
  const f = art.frame(n);
  ICONS[name]?.(f);
  f.outline(INK);
});
art.save('content/sprites/items.png');
const animations = { idle: { frames: [0], ms: 1000 }, ...Object.fromEntries(names.map((name, n) => [name, { frames: [n], ms: 1000 }])) };
writeFileSync('content/sprites/items.sprite.json', `${JSON.stringify({ image: 'items.png', frameWidth: 32, frameHeight: 32, animations }, null, 2)}\n`);
