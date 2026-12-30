import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DIGITS, type Shape } from '../modules/ground/shared.ts';
import { Field } from '../modules/ground/field.ts';
import { Water } from '../modules/water/flow.ts';
import { wendValley } from './wend.ts';

/**
 * Writes content/heightmaps/: the original heights, springs and outfall of
 * the maps. Run it from the game's folder after a change here:
 *   node tools/heightmaps.ts
 */

/** The proving slope: 24 spits in the north to 4 in the south, a spring at the top, an outfall along the south edge. */
export function provingSlope(): Shape {
  const size = 128;
  return {
    width: size,
    height: size,
    rows: Array.from({ length: size }, (_, y) => DIGITS.charAt(24 - Math.floor((y * 21) / size)).repeat(size)),
    springs: [{ x: 64, y: 4, pails: 8 }],
    outfall: [{ x: 0, y: size - 1, w: size, h: 1 }],
    bed: [],
    becks: [],
    quarry: [],
  };
}

/** The map with the water that stands and runs on it after a valley day of clear weather. */
export function settled(map: Shape): Shape {
  const water = new Water(new Field(map));
  water.sky = { springs: 1, becks: 1, seepage: 1 };
  for (let step = 0; step < 24 * 10 * 30; step++) water.step();
  return { ...map, water: Array.from({ length: water.field.chunks }, (_, chunk) => water.picture(chunk)) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync('content/heightmaps', { recursive: true });
  for (const [name, map] of [['proving_slope', provingSlope()], ['wend_valley', settled(wendValley())]] as const) {
    writeFileSync(`content/heightmaps/${name}.json`, `${JSON.stringify(map, null, 2)}\n`);
    console.log(`Wrote content/heightmaps/${name}.json`);
  }
}
