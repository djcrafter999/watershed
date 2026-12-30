import { DIGITS, type Shape, MAX_HEIGHT } from '../modules/ground/shared.ts';

/**
 * The Wend valley's shape (docs/content.md, Maps), always the same:
 * the river from Wendhead in the west to the Outfall in the east, five
 * becks down the side hills, the flats, and shelves for the hill crofts.
 */
export const WIDTH = 512;
export const HEIGHT = 384;
/** The bed is this many tiles to each side of the river's middle row: 5 across. */
export const BED = 2;
/** Where the hills begin, in tiles from the river's middle. */
const FLATS = 46;
/** Plots are 16 by 12 (docs/content.md). */
export const PLOT = { w: 16, h: 12 } as const;

/** Tiles between a beck's column at the river and the crofts beside it, which leaves room for its bends. */
const CROFT_GAP = 9;
/** Tiles from the river to the two rows of crofts. */
const CROFT_ROWS = [50, 68];

export const riverRow = (x: number): number => Math.round(HEIGHT / 2 + 14 * Math.sin(x / 70));
/** The bed's height: 40 spits at Wendhead to 4 at the Outfall. */
export const bedHeight = (x: number): number => 40 - Math.floor((Math.max(0, x - 2) * 37) / (WIDTH - 2));

/** The Quarry Face: 12 tiles long on the north side, above the flats and below the crofts. */
export const QUARRY = { x: 300, y: riverRow(306) - 54, w: 12, h: 2 } as const;

export interface Beck {
  readonly name: string;
  /** Its column where it meets the river, and -1 for the north side or 1 for the south. */
  readonly x: number;
  readonly side: -1 | 1;
}
export const BECKS: readonly Beck[] = [
  { name: 'Cold Beck', x: 70, side: -1 },
  { name: 'Alder Beck', x: 150, side: 1 },
  { name: "Nan's Beck", x: 236, side: -1 },
  { name: 'Stony Beck', x: 330, side: 1 },
  { name: 'Lady Beck', x: 420, side: -1 },
];
/** Tiles from the river to a beck's spring. */
const BECK_LENGTH = 84;
/** A beck's middle column at a distance from the river. */
export const beckColumn = (b: Beck, d: number): number => b.x + Math.round(5 * Math.sin(d / 16));

/** Sallow Mill, in the middle of the south side, where no plot is. The start is the doorstep. */
export const MILL = { x: 256, y: 192, w: 10, h: 6, door: { x: 260, y: 197 }, start: { x: 260, y: 198 } } as const;
/** The miller's leat: out of the river, along the back of the mill and home again. */
const LEAT = { from: 246, to: 272, y: 191 } as const;
/** The Lesson Ground: a small slope with a beck of its own. */
export const LESSON = { x: 258, y: 206, w: 24, h: 16 } as const;
/** The hollow lesson one fills: three tiles of ditch away from the brook. */
export const HOLLOW = { x: LESSON.x + 8, y: LESSON.y + 11 } as const;
/** The tile of the brook lesson two holds a pond on. */
export const POND = { x: LESSON.x + 12, y: LESSON.y + 6 } as const;

/** The twelve named places (docs/content.md): markers, with a signpost where one stands clear. */
export function places(): { id: string; name: string; x: number; y: number; radius: number; sign: boolean }[] {
  const by = (x: number, d: number) => ({ x, y: riverRow(x) + d });
  return [
    { id: 'place_wendhead', name: 'Wendhead', ...by(10, 6), radius: 22, sign: true },
    ...BECKS.map((b) => ({
      id: `place_${b.name.toLowerCase().replace("'", '').replace(' ', '_')}`,
      name: b.name,
      x: beckColumn(b, 30) + 3,
      y: riverRow(b.x) + b.side * 30,
      radius: 9,
      sign: true,
    })),
    { id: 'place_sallow_mill', name: 'Sallow Mill', ...MILL.start, radius: 16, sign: false },
    { id: 'place_lesson_ground', name: 'The Lesson Ground', x: LESSON.x + 12, y: LESSON.y + 8, radius: 12, sign: false },
    { id: 'place_flats', name: 'The Flats', ...by(350, 8), radius: 40, sign: true },
    { id: 'place_crofts', name: 'The Crofts', ...by(100, 60), radius: 40, sign: true },
    { id: 'place_quarry_face', name: 'The Quarry Face', x: QUARRY.x + 6, y: QUARRY.y + 4, radius: 9, sign: true },
    { id: 'place_outfall', name: 'The Outfall', ...by(503, 6), radius: 14, sign: true },
  ];
}

/**
 * The north-west corners of the plots: 40 on the flats, 20 on the hills. None
 * lies on a beck. The crofts stand in twos and threes to both sides of a
 * beck, one behind the other, so each can lead water off it.
 */
export function plots(): { x: number; y: number; croft: boolean }[] {
  const out: { x: number; y: number; croft: boolean }[] = [];
  const place = (x: number, side: -1 | 1, from: number, croft: boolean): void => {
    const rows = Array.from({ length: PLOT.w }, (_, k) => riverRow(x + k));
    const y = side === 1 ? Math.max(...rows) + from : Math.min(...rows) - from - PLOT.h + 1;
    out.push({ x, y, croft });
  };
  const free = (x: number, side: -1 | 1): boolean => BECKS.every((b) => b.side !== side || x > b.x + 10 || x + PLOT.w < b.x - 10);
  for (const side of [-1, 1] as const) {
    let placed = 0;
    for (let x = 8; x + PLOT.w < WIDTH - 6 && placed < 20; x += free(x, side) ? 18 : 2) {
      // The middle of the south side is kept for the mill.
      if (!free(x, side) || (side === 1 && x > 236 && x < 296)) continue;
      place(x, side, 14, false);
      placed++;
    }
  }
  for (const b of BECKS)
    for (const x of [b.x - CROFT_GAP - PLOT.w, b.x + CROFT_GAP]) for (const from of CROFT_ROWS) place(x, b.side, from, true);
  return out;
}

/** Smooth noise from -1 to 1, the same on every run. */
function noise(x: number, y: number): number {
  const at = (i: number, j: number): number => {
    let n = Math.imul(i * 374761393 + j * 668265263, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1103515245);
    return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1;
  };
  const [i, j] = [Math.floor(x / 18), Math.floor(y / 18)];
  const ease = (t: number): number => t * t * (3 - 2 * t);
  const [u, v] = [ease(x / 18 - i), ease(y / 18 - j)];
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}

export function wendValley(): Shape {
  const heights = new Uint8Array(WIDTH * HEIGHT);
  const land = (x: number, y: number): number => {
    const d = Math.abs(y - riverRow(x)) - BED;
    const hill = Math.max(0, d - FLATS);
    const h = bedHeight(x) + 4 + d / 16 + hill / 5 + noise(x, y) * Math.min(1.6, hill / 12);
    return Math.max(0, Math.min(MAX_HEIGHT, Math.floor(h)));
  };
  for (let y = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH; x++)
      // The west edge is closed, or the river would run out there.
      heights[y * WIDTH + x] =
        Math.abs(y - riverRow(x)) <= BED ? (x < 2 ? MAX_HEIGHT : bedHeight(x)) : land(x, y);

  // Crofts are level shelves, with a level tile round them.
  for (const p of plots().filter((q) => q.croft)) {
    const level = heights[(p.y + PLOT.h / 2) * WIDTH + p.x + PLOT.w / 2] ?? 0;
    for (let y = p.y - 1; y <= p.y + PLOT.h; y++)
      for (let x = p.x - 1; x <= p.x + PLOT.w; x++) heights[y * WIDTH + x] = level;
  }

  const springs: { x: number; y: number; pails: number }[] = [];
  const middle = riverRow(3);
  // The Wend's 24 pails, over the width of the bed.
  for (const [k, pails] of [[-2, 4], [-1, 5], [0, 6], [1, 5], [2, 4]] as const) springs.push({ x: 3, y: middle + k, pails });

  const becks: Shape['becks'] = [];
  for (const b of BECKS) {
    // Cut from the river up the hill, so its bed never rises on the way down.
    // One tile of running water between edges a spit higher: a wider one would seep away before it reached the river.
    let bed = bedHeight(b.x);
    let last = beckColumn(b, BED + 1);
    for (let d = BED + 1; d <= BECK_LENGTH; d++) {
      const c = beckColumn(b, d);
      const y = riverRow(b.x) + b.side * d;
      bed = Math.max(bed, Math.min(land(c, y) - 3, bedHeight(b.x) + Math.floor((d - BED) / 4)));
      // Where it bends it also takes the tile beside, so the water never has to go round a corner.
      const [from, to] = [Math.min(c, last), Math.max(c, last)];
      for (let x = from - 1; x <= to + 1; x++)
        if (Math.abs(y - riverRow(x)) > BED) heights[y * WIDTH + x] = x >= from && x <= to ? bed : bed + 1;
      becks.push({ x: from, y, w: to - from + 1, h: 1 });
      last = c;
    }
    springs.push({ x: beckColumn(b, BECK_LENGTH), y: riverRow(b.x) + b.side * BECK_LENGTH, pails: 4 });
  }

  // The mill and its yards stand level.
  const level = land(MILL.start.x, MILL.start.y);
  for (let y = MILL.y; y < LESSON.y - 2; y++) for (let x = 253; x < 283; x++) heights[y * WIDTH + x] = level;
  // The leat falls with the river beside it. Its first tile is no stream, or the current would run back up it.
  const leat = (x: number, y: number, stream = true): void => {
    heights[y * WIDTH + x] = bedHeight(x);
    if (stream) becks.push({ x, y, w: 1, h: 1 });
  };
  for (let y = riverRow(LEAT.from) + BED + 1; y < LEAT.y; y++) leat(LEAT.from, y, false);
  for (let x = LEAT.from; x <= LEAT.to; x++) leat(x, LEAT.y);
  for (let y = LEAT.y - 1; y > riverRow(LEAT.to) + BED; y--) leat(LEAT.to, y);
  // The Lesson Ground rises 3 spits to the south; its beck runs down the middle to a hollow.
  for (let y = LESSON.y; y < LESSON.y + LESSON.h; y++)
    for (let x = LESSON.x; x < LESSON.x + LESSON.w; x++) heights[y * WIDTH + x] = level + Math.floor((y - LESSON.y) / 4);
  const brook = LESSON.x + 12;
  for (let y = LESSON.y + 2; y < LESSON.y + 14; y++) heights[y * WIDTH + brook] = (heights[y * WIDTH + brook] ?? 1) - 1;
  for (let y = LESSON.y + 2; y < LESSON.y + 5; y++) for (let x = brook - 1; x <= brook + 1; x++) heights[y * WIDTH + x] = level - 1;
  heights[HOLLOW.y * WIDTH + HOLLOW.x] = (heights[HOLLOW.y * WIDTH + HOLLOW.x] ?? 2) - 2;
  springs.push({ x: brook, y: LESSON.y + 13, pails: 1 });

  const rows = Array.from({ length: HEIGHT }, (_, y) =>
    Array.from({ length: WIDTH }, (_, x) => DIGITS.charAt(heights[y * WIDTH + x] ?? 0)).join(''),
  );
  // The bed as one area for each stretch of columns with the same middle row.
  const bed: Shape['bed'] = [];
  for (let x = 2; x < WIDTH; x++) {
    const last = bed.at(-1);
    if (last !== undefined && last.y === riverRow(x) - BED) last.w++;
    else bed.push({ x, y: riverRow(x) - BED, w: 1, h: 2 * BED + 1 });
  }
  return {
    width: WIDTH,
    height: HEIGHT,
    rows,
    springs,
    outfall: [{ x: WIDTH - 1, y: riverRow(WIDTH - 1) - BED, w: 1, h: 2 * BED + 1 }],
    bed,
    becks,
    quarry: [QUARRY], lesson: [LESSON],
  };
}
