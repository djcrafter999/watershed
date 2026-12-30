import { writeFileSync } from 'node:fs';
import { blank, encode } from './png.ts';

/**
 * What the art scripts in tools/ draw with. Everything is drawn on a grid
 * of 16 pixels to a tile and saved at twice that, so a drawn pixel is the
 * same size all over the game. The same script gives the same file on
 * every run.
 */
export const GRID = 16;
const SCALE = 2;
/** '#rrggbb', or '#rrggbbaa' for one that lets the ground through. */
export type Color = string;
/** Rows of letters, each a colour of the palette; '.' is empty. */
export type Rows = readonly string[];
export type Palette = Readonly<Record<string, Color>>;

/** From 0 to 1, the same for the same place and seed. */
export function noise(x: number, y: number, seed: number): number {
  let n = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(seed + 1, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32;
}
/** Drawn looking west, seen looking east. */
export const mirror = (rows: Rows): Rows => rows.map((r) => [...r].reverse().join(''));

/** One frame of a sheet, in its own coordinates. What falls outside it is cut off. */
export interface Frame {
  set(x: number, y: number, color: Color): void;
  rect(x: number, y: number, w: number, h: number, color: Color): void;
  ellipse(cx: number, cy: number, rx: number, ry: number, color: Color): void;
  art(rows: Rows, palette: Palette, x?: number, y?: number): void;
  /** The base colour with a few lighter and darker specks. */
  speckle(base: Color, light: Color, dark: Color, seed: number, amount?: number): void;
  /** Draws the darkest colour round everything drawn so far. */
  outline(color: Color): void;
}

/** A sheet of `count` frames in rows of `columns`. */
export function sheet(count: number, { w = GRID, h = GRID, columns = count } = {}): { frame(n: number): Frame; save(file: string): void } {
  const wide = w * columns;
  const img = blank(wide * SCALE, h * Math.ceil(count / columns) * SCALE, [0, 0, 0]);
  img.data.fill(0);
  const frame = (n: number): Frame => {
    const x0 = (n % columns) * w;
    const y0 = Math.floor(n / columns) * h;
    const at = (x: number, y: number): number => (y * img.width + x) * 4;
    const set = (x: number, y: number, color: Color): void => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const hex = Number.parseInt(color.slice(1).padEnd(8, 'f'), 16);
      for (let j = 0; j < SCALE; j++)
        for (let i = 0; i < SCALE; i++) img.data.set([hex >>> 24, (hex >> 16) & 255, (hex >> 8) & 255, hex & 255], at((x0 + x) * SCALE + i, (y0 + y) * SCALE + j));
    };
    const drawn = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && (img.data[at((x0 + x) * SCALE, (y0 + y) * SCALE) + 3] ?? 0) > 0;
    const rect = (x: number, y: number, rw: number, rh: number, color: Color): void => {
      for (let j = y; j < y + rh; j++) for (let i = x; i < x + rw; i++) set(i, j, color);
    };
    return {
      set,
      rect,
      ellipse: (cx, cy, rx, ry, color) => {
        for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
          for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) set(x, y, color);
      },
      art: (rows, palette, x = 0, y = 0) =>
        rows.forEach((row, j) => {
          [...row].forEach((c, i) => {
            if (c === '.' || c === ' ') return;
            const color = palette[c];
            if (color === undefined) throw new Error(`No colour '${c}' in the palette.`);
            set(x + i, y + j, color);
          });
        }),
      speckle: (base, light, dark, seed, amount = 0.07) => {
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const n = noise(x, y, seed);
            set(x, y, n < amount ? dark : n > 1 - amount ? light : base);
          }
      },
      outline: (color) => {
        const edge: [number, number][] = [];
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) if (!drawn(x, y) && (drawn(x - 1, y) || drawn(x + 1, y) || drawn(x, y - 1) || drawn(x, y + 1))) edge.push([x, y]);
        for (const [x, y] of edge) set(x, y, color);
      },
    };
  };
  return {
    frame,
    save: (file) => {
      writeFileSync(file, encode(img));
      console.log(`Wrote ${file}`);
    },
  };
}
