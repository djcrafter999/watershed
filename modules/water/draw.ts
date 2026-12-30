import type { EffectItem } from '@flagstone-engine/client';
import { type Bounds, COVERED } from '../ground/draw.ts';
import { DIRECTIONS, type TileWater } from './shared.ts';

export interface WaterView {
  /** The tile's water; undefined where it is dry or not known. */
  water(x: number, y: number): TileWater | undefined;
  height(x: number, y: number): number | undefined;
  covered(x: number, y: number): boolean;
}

/** Film, shallow, deep and very deep: each clearly darker than the last, so that lightness alone tells them apart. */
export const DEPTHS = [
  { color: 0xb4e2f3, alpha: 0.72 },
  { color: 0x5aaee0, alpha: 0.82 },
  { color: 0x2b76bd, alpha: 0.88 },
  { color: 0x123568, alpha: 0.93 },
] as const;
/** 0 for a film under 8 pails, 1 to 15, 2 to 31, 3 beyond. */
export const depthOf = (pails: number): number => (pails < 8 ? 0 : pails < 16 ? 1 : pails < 32 ? 2 : 3);

/** The sheet of marks, foam and edges (tools/water.ts), in rows of the four ways. */
export const WATER_SPRITE = 'watershed:water';
const FOAM_ROW = 3;
const EDGE_ROW = 7;
const lying = (row: number, way: number, x: number, y: number, alpha: number): EffectItem => ({
  kind: 'sprite',
  sprite: WATER_SPRITE,
  frame: row * 4 + way,
  x,
  y,
  alpha,
});
// A tile that just passed on all it had is still part of a running stream: a film.
const wet = (w: TileWater | undefined): w is TileWater => w !== undefined && (w.pails > 0 || w.flow > 0);

/** The water itself, with a soft edge to the land. Changes only when the water does. */
export function waterItems(view: WaterView, b: Bounds): EffectItem[] {
  const out: EffectItem[] = [];
  const edges: EffectItem[] = [];
  for (let y = b.y0; y < b.y1; y++) {
    let from = b.x0;
    let key = -1;
    // One rectangle for each run of tiles of one depth: 0 to 3, and 4 to 7 where somebody stands.
    for (let x = b.x0; x <= b.x1; x++) {
      const w = x === b.x1 ? undefined : view.water(x, y);
      const next = wet(w) ? depthOf(w.pails) + (view.covered(x, y) ? 4 : 0) : -1;
      if (next !== key) {
        const shade = DEPTHS[key & 3];
        if (key >= 0 && shade !== undefined)
          out.push({ kind: 'rect', x: from, y, w: x - from, h: 1, color: shade.color, alpha: shade.alpha * (key > 3 ? COVERED : 1) });
        from = x;
        key = next;
      }
      if (next === -1) continue;
      DIRECTIONS.forEach(({ dx, dy }, way) => {
        // Land that is not known yet has no edge, or one would flash at the rim of the view.
        if (view.height(x + dx, y + dy) !== undefined && !wet(view.water(x + dx, y + dy)))
          edges.push(lying(EDGE_ROW + ((x + y) & 1), way, x + 0.5, y + 0.5, next > 3 ? COVERED : 1));
      });
    }
  }
  return [...out, ...edges];
}

/** What moves on the water: pale marks that drift the way it runs, quicker with more flow and doubled above 8, and foam below each drop of 2 spits or more. */
export function flowMarks(view: WaterView, b: Bounds, ms: number): EffectItem[] {
  const out: EffectItem[] = [];
  const foam: EffectItem[] = [];
  for (let y = b.y0; y < b.y1; y++)
    for (let x = b.x0; x < b.x1; x++) {
      const w = view.water(x, y);
      if (w === undefined || w.flow === 0) continue;
      const { dx, dy } = DIRECTIONS[w.dir as 0 | 1 | 2 | 3];
      const alpha = view.covered(x, y) ? COVERED : 1;
      const speed = w.flow <= 3 ? 0 : w.flow <= 8 ? 1 : 2;
      const tilesPerSecond = [0.5, 1, 2][speed] ?? 1;
      // Neighbours in a stream start apart, so the marks do not march in step.
      const along = ((ms / 1000) * tilesPerSecond + ((x * 7 + y * 3) % 10) / 10) % 1;
      for (const start of speed === 2 ? [0, 0.5] : [0]) {
        const t = ((along + start) % 1) - 0.5;
        out.push(lying(speed, w.dir, x + 0.5 + dx * t, y + 0.5 + dy * t, alpha));
      }
      const drop = (view.height(x, y) ?? 0) - (view.height(x + dx, y + dy) ?? 48);
      if (drop >= 2) foam.push(lying(FOAM_ROW + ((Math.floor(ms / 140) + x + y) % 4), w.dir, x + dx + 0.5, y + dy + 0.5, alpha));
    }
  return [...out, ...foam];
}
