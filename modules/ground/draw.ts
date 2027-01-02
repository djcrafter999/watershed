import type { EffectItem } from '@flagstone-engine/client';
import { LOOKS } from './shared.ts';

/** What the drawing reads of a tile; undefined where nothing is known yet. */
export interface GroundView {
  height(x: number, y: number): number | undefined;
  look(x: number, y: number): number;
  /** Somebody stands there: draw thinly, so they stay in sight. */
  covered(x: number, y: number): boolean;
}
export interface Bounds {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** Five shades by height, low to high: dark meadow green to pale hill lime. */
const BANDS = [
  { color: 0x0c2a14, alpha: 0.42 },
  { color: 0x0c2a14, alpha: 0.24 },
  { color: 0x0c2a14, alpha: 0.08 },
  { color: 0xf0ffb0, alpha: 0.14 },
  { color: 0xf0ffb0, alpha: 0.32 },
] as const;
/** The sheet of worked ground (tools/worked.ts): a row for each look code from 1, of this many frames. */
export const WORKED_SPRITE = 'watershed:worked';
const VARIANTS = 3;
/** The frame of a look on a tile: always the same there, and mixed without a pattern over a stretch of ground. */
export const workedFrame = (look: number, x: number, y: number): number => {
  const n = Math.imul(Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263), 1274126177);
  return (look - 1) * VARIANTS + (((n ^ (n >>> 15)) >>> 0) % VARIANTS);
};
/** Effects are drawn over people (docs/engine-notes.md), so where somebody stands they are this much thinner. */
export const COVERED = 0.35;
const STEP_COLOR = 0x1c160c;

/** The shade band of a height: 0 to 4. */
export const band = (height: number): number => Math.min(4, Math.floor(height / 10));

/** Height shades, worked ground and step lines of the tiles in view. */
export function groundItems(view: GroundView, b: Bounds): EffectItem[] {
  const out: EffectItem[] = [];
  const worked: EffectItem[] = [];
  const lines: EffectItem[] = [];
  /** One rectangle for each run of like tiles in a row. */
  const run = (y: number, styleOf: (x: number) => { color: number; alpha: number } | undefined): void => {
    let from = b.x0;
    let style = styleOf(from);
    for (let x = b.x0 + 1; x <= b.x1; x++) {
      const next = x === b.x1 ? undefined : styleOf(x);
      if (x < b.x1 && next?.color === style?.color && next?.alpha === style?.alpha) continue;
      if (style !== undefined) out.push({ kind: 'rect', x: from, y, w: x - from, h: 1, ...style });
      from = x;
      style = next;
    }
  };
  for (let y = b.y0; y < b.y1; y++) {
    run(y, (x) => {
      const h = view.height(x, y);
      if (h === undefined) return undefined;
      const look = view.look(x, y);
      if (look < 1 || look >= LOOKS.length) return BANDS[band(h)];
      worked.push({ kind: 'sprite', sprite: WORKED_SPRITE, frame: workedFrame(look, x, y), x: x + 0.5, y: y + 0.5, alpha: view.covered(x, y) ? COVERED : 1 });
      return undefined;
    });
    for (let x = b.x0; x < b.x1; x++) {
      const h = view.height(x, y);
      if (h === undefined) continue;
      // A line on the low side of each step: this tile is the low one.
      for (const [dx, dy] of SIDES) {
        const drop = (view.height(x + dx, y + dy) ?? h) - h;
        if (drop <= 0) continue;
        const steep = drop >= 3;
        // A line, and a fainter shadow below it.
        for (const [w, alpha] of steep ? [[0.125, 0.75], [0.3125, 0.25]] as const : [[0.0625, 0.45], [0.1875, 0.14]] as const)
          lines.push({
            kind: 'rect',
            x: dx === 1 ? x + 1 - w : x,
            y: dy === 1 ? y + 1 - w : y,
            w: dx === 0 ? 1 : w,
            h: dy === 0 ? 1 : w,
            color: STEP_COLOR,
            alpha,
          });
      }
    }
  }
  return [...out, ...worked, ...lines];
}
const SIDES = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;
