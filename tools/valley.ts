import { MapBuilder, type Project } from '@flagstone-engine/schema';
import { DIGITS, type Shape } from '../modules/ground/shared.ts';

/**
 * A first crude valley at full size, made in memory for the load figures
 * (tools/load.ts) and their test: a trough tilted from west to east with
 * hills to both sides and a broad river. It is not the Wend valley, which
 * an earlier issue makes.
 */
export const VALLEY = 'watershed:load_valley';
export const WIDTH = 512;
export const HEIGHT = 384;
/** Half the river's width: 39 tiles across, about 20,000 wet tiles in all. */
const HALF = 19;

/** The river's middle row at a column: it swings 40 tiles to each side. */
export const riverRow = (x: number): number => Math.round(HEIGHT / 2 + 40 * Math.sin(x / 60));

export function crudeValley(): Shape {
  const rows: string[] = [];
  for (let y = 0; y < HEIGHT; y++) {
    let row = '';
    for (let x = 0; x < WIDTH; x++) {
      const bed = 40 - Math.floor((x * 37) / WIDTH);
      const out = Math.abs(y - riverRow(x)) - HALF;
      // A bank of 4 spits, then a spit up every 12 tiles. The west edge is closed, or the spring would run out there.
      const h = x < 2 ? 48 : out <= 0 ? bed : bed + 4 + Math.floor(out / 12);
      row += DIGITS.charAt(Math.min(48, h));
    }
    rows.push(row);
  }
  // The Wend's 24 pails and the five becks' 4 each (docs/design.md), spread down the river.
  const springs = [0, 1, 2].map((n) => ({ x: 3, y: riverRow(3) + n - 1, pails: 8 }));
  for (const x of [80, 160, 240, 320, 400]) springs.push({ x, y: riverRow(x), pails: 4 });
  return { width: WIDTH, height: HEIGHT, rows, springs, outfall: [{ x: WIDTH - 1, y: 0, w: 1, h: HEIGHT }], bed: [], becks: [], quarry: [] };
}

/** Puts the crude valley into an opened project, as the map the game starts on. */
export function addValley(project: Project): void {
  const heightmap = crudeValley();
  const entry = { id: VALLEY, value: heightmap, raw: heightmap, file: '', path: '' };
  const all = new Map(project.content.get('heightmaps'));
  project.content.set('heightmaps', all.set(VALLEY, entry));
  const map = new MapBuilder(project).newMap(VALLEY, {
    width: WIDTH,
    height: HEIGHT,
    tilesets: ['watershed:meadow'],
    layers: [{ id: 'ground', pass: 'ground' }],
  });
  map.props({ persistence: { tiles: true, entities: true }, properties: { heightmap: VALLEY, weather: 'clear' } });
  map.fill(1);
  project.config = { ...project.config, startMap: VALLEY as never, startPosition: { x: 256, y: riverRow(256) + HALF + 3, floor: 0 } };
}

/** Fills the river to 24 pails, so nothing waits for it to run down the valley. */
export function fillRiver(set: (x: number, y: number, pails: number) => void): void {
  for (let x = 2; x < WIDTH - 1; x++)
    for (let y = riverRow(x) - HALF; y <= riverRow(x) + HALF; y++) set(x, y, 24);
}
