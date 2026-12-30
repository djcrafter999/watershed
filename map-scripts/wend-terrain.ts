import type { MapBuilder } from '@flagstone-engine/schema';
import { type Terrain, terrain } from '../tools/meadow.ts';
import { noise } from '../tools/pixels.ts';
import { type Hamlet, hamlet } from '../tools/hamlet.ts';
import { BED, HEIGHT, MILL, QUARRY, riverRow, wendValley, WIDTH } from '../tools/wend.ts';

/**
 * Lays the final ground over the Wend valley's bare grass: deeper green on
 * the Flats, dry grass on the side hills, gravel in the beds, rushes by the
 * river and rock round the Quarry Face. It also gives the mill its roof,
 * windows and footing. Only plain grass and the mill change, so what is
 * done by hand elsewhere stays, and running it again changes nothing.
 *   npx flagstone map script map-scripts/wend-terrain.ts
 */
const GRASS = 4;

export default (b: MapBuilder): string => {
  const map = b.map('wend_valley');
  const kinds = new Map<number, { x: number; y: number }[]>();
  const lay = (x: number, y: number, kind: Terrain, n: number): void => {
    const at = terrain(kind, n);
    const cells = kinds.get(at) ?? [];
    cells.push({ x, y });
    kinds.set(at, cells);
  };
  const beds = new Set<number>();
  for (const { x, y, w, h } of [...wendValley().bed, ...wendValley().becks]) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) beds.add(j * WIDTH + i);
  /** Broad patches, so that one kind of ground runs into the next without a line. */
  const patch = (x: number, y: number): number => (noise(x >> 2, y >> 2, 61) + noise(x >> 1, y >> 1, 62) + noise(x, y, 63)) / 3;
  for (let y = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH; x++) {
      if (map.get(x, y) > GRASS) continue;
      // Flowers and stones are the rare ones of the four.
      const roll = noise(x, y, 64);
      const n = roll < 0.45 ? 0 : roll < 0.9 ? 2 : roll < 0.95 ? 1 : 3;
      const out = Math.abs(y - riverRow(x)) - BED;
      const quarry = Math.hypot(Math.max(QUARRY.x - x, 0, x - QUARRY.x - QUARRY.w + 1), Math.max(QUARRY.y - y, 0, y - QUARRY.y - QUARRY.h + 1));
      const p = patch(x, y);
      if (beds.has(y * WIDTH + x)) lay(x, y, 'bed', Math.floor(roll * 4));
      else if (quarry < 1 + p * 5) lay(x, y, 'rock', Math.floor(roll * 4));
      else if (out <= 2 && noise(x, y, 65) < (out === 1 ? 0.3 : 0.12)) lay(x, y, 'reeds', Math.floor(roll * 4));
      else if (out < 24 + p * 16) lay(x, y, 'lush', n);
      else if (out > 52 + p * 40) lay(x, y, 'hill', [0, 2, 1, 3][n] ?? 0);
    }
  for (const [at, cells] of kinds) map.cells(cells, `watershed:terrain/${at}`);

  const put = (name: Hamlet, x: number, y: number, w = 1, h = 1): void => void map.rect(x, y, w, h, `watershed:hamlet/${hamlet(name)}`);
  const { x, y, w, h, door } = MILL;
  put('ridge', x, y, w);
  put('verge_west', x, y + 1, 1, h - 3);
  put('verge_east', x + w - 1, y + 1, 1, h - 3);
  put('wheel', x + 2, y + 1);
  put('chimney', x + 7, y + 1);
  put('wall', x, y + h - 2, w);
  for (const at of [x + 1, x + 3, x + 6, x + 8]) put('window', at, y + h - 2);
  put('footing', x, y + h - 1, w);
  put('door', door.x, door.y);
  return `Laid ${[...kinds.values()].reduce((sum, c) => sum + c.length, 0)} tiles of ground.`;
};
