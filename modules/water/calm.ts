import { CHUNK } from '../ground/shared.ts';
import { DIRECTIONS, type TileWater } from './shared.ts';

/** How much of what is drawn is what came last. Water runs in pulses, so it goes by the mean of about 4 steps, as the works do. */
const FRESH = 0.3;
/** Less than this is dry, in mean pails and in mean flow. */
const DRY = 0.3;

/** The mean water of one chunk's tiles: pails, and the flow east and south. */
export interface Means {
  readonly pails: Float32Array;
  readonly east: Float32Array;
  readonly south: Float32Array;
}
export const noMeans = (): Means => {
  const some = (): Float32Array => new Float32Array(CHUNK * CHUNK);
  return { pails: some(), east: some(), south: some() };
};
/** Takes the water as it is now into the means; `fresh` is 1 for a chunk just come into sight. */
export function settle(means: Means, now: readonly (TileWater | undefined)[], fresh = FRESH): void {
  for (let i = 0; i < means.pails.length; i++) {
    const w = now[i];
    const way = w === undefined || w.flow === 0 ? undefined : DIRECTIONS[w.dir as 0 | 1 | 2 | 3];
    const to = (list: Float32Array, value: number): void => {
      const was = list[i] ?? 0;
      list[i] = Math.abs(value - was) < 0.05 ? value : was + (value - was) * fresh;
    };
    to(means.pails, w?.pails ?? 0);
    to(means.east, (way?.dx ?? 0) * (w?.flow ?? 0));
    to(means.south, (way?.dy ?? 0) * (w?.flow ?? 0));
  }
}

/** What the drawing needs of a tile's means. */
export type MeanAt = (x: number, y: number) => { readonly pails: number; readonly east: number; readonly south: number } | undefined;

/**
 * A tile's water as it is drawn: the mean of it and the wet tiles beside it
 * at the same height, so that a river reads as one body running one way.
 * Undefined where it is dry.
 */
export function calmWater(at: MeanAt, height: (x: number, y: number) => number | undefined, x: number, y: number): TileWater | undefined {
  const own = at(x, y);
  const wet = (w: ReturnType<MeanAt>): boolean => w !== undefined && (w.pails >= DRY || Math.abs(w.east) + Math.abs(w.south) >= DRY);
  if (own === undefined || !wet(own)) return undefined;
  const level = height(x, y);
  let [n, pails, east, south] = [0, 0, 0, 0];
  for (let j = y - 1; j <= y + 1; j++)
    for (let i = x - 1; i <= x + 1; i++) {
      const w = at(i, j);
      if (w === undefined || !wet(w) || height(i, j) !== level) continue;
      n++;
      pails += w.pails;
      east += w.east;
      south += w.south;
    }
  if (n === 0) return undefined;
  const [e, s] = [east / n, south / n];
  const flow = Math.max(Math.abs(e), Math.abs(s));
  const dir = Math.abs(e) > Math.abs(s) ? (e > 0 ? 1 : 3) : s > 0 ? 0 : 2;
  return { pails: Math.max(1, Math.round(pails / n)), flow: flow < DRY ? 0 : Math.max(1, Math.round(flow)), dir };
}
