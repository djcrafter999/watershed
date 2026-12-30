import type { EffectItem } from '@flagstone-engine/client';
import { DUG, FACED, MADE, TURFED } from './shared.ts';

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
/** Flat colours until the engine draws effect layers in order; the drawn looks wait in content/sprites/worked.png (docs/engine-notes.md). */
const LOOK_COLORS: Readonly<Record<number, { color: number; alpha: number }>> = {
  [DUG]: { color: 0x5a3a20, alpha: 0.82 },
  [MADE]: { color: 0xb98a50, alpha: 0.82 },
  [TURFED]: { color: 0x3f7a3a, alpha: 0.82 },
  [FACED]: { color: 0x9a9a94, alpha: 0.9 },
};
/** Effects are drawn over people (docs/engine-notes.md), so where somebody stands they are this much thinner. */
export const COVERED = 0.35;
const STEP_COLOR = 0x1c160c;

/** The shade band of a height: 0 to 4. */
export const band = (height: number): number => Math.min(4, Math.floor(height / 10));

/** Height shades, worked ground and step lines of the tiles in view. */
export function groundItems(view: GroundView, b: Bounds): EffectItem[] {
  const out: EffectItem[] = [];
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
      const worked = LOOK_COLORS[view.look(x, y)];
      if (worked === undefined) return BANDS[band(h)];
      return view.covered(x, y) ? { color: worked.color, alpha: worked.alpha * COVERED } : worked;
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
  return [...out, ...lines];
}
const SIDES = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;
