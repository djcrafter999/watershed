import { Bag } from '@flagstone-engine/inventory/shared';
import { expect, test } from 'vitest';
import { groundItems } from '../modules/ground/draw.ts';
import { GroundConfigSchema } from '../modules/ground/shared.ts';
import { type Tool, toolBar } from '../modules/ground/tools.ts';
import { placeOf } from '../modules/ground/tiles.ts';
import { calmWater, noMeans, settle } from '../modules/water/calm.ts';
import { DEPTHS, depthOf, flowMarks, type WaterView, waterItems } from '../modules/water/draw.ts';
import { packTile, type TileWater, unpackTiles } from '../modules/water/shared.ts';
import { blank } from '../tools/png.ts';
import { drawWorld, expectGolden, pixel } from './support/golden.ts';

test('a film, shallow, deep and very deep tile each draw a different shade', () => {
  // One row of still water at each depth, and a row that runs east over a drop of 3 spits.
  const still = [0, 4, 7, 8, 15, 16, 31, 32];
  const heights = [
    [12, 12, 12, 12, 12, 12, 12, 12],
    [12, 12, 12, 12, 9, 9, 9, 9],
  ];
  const at = (x: number, y: number): TileWater | undefined =>
    y === 0 ? { pails: still[x] ?? 0, flow: 0, dir: 0 } : y === 1 ? { pails: 12, flow: x + 2, dir: 1 } : undefined;
  const view: WaterView = { water: at, height: (x, y) => heights[y]?.[x], covered: () => false };
  const b = { x0: 0, y0: 0, x1: 8, y1: 2 };
  const img = blank(8 * 32, 2 * 32, [116, 164, 88]);
  const world = [
    ...groundItems({ height: view.height, look: () => 0, covered: () => false }, b),
    ...waterItems(view, b),
    ...flowMarks(view, b, 500),
  ];
  drawWorld(img, world);
  const middle = (x: number) => pixel(img, x * 32 + 16, 16);
  expect(new Set([0, 1, 3, 5, 7].map(middle)).size).toBe(5); // dry and the four depths
  expect(middle(1)).toBe(middle(2));
  expect(middle(3)).toBe(middle(4));
  expect(middle(5)).toBe(middle(6));
  expectGolden('water-depths', img);
});

test('lightness alone tells the depths apart, on the darkest ground as on the palest', () => {
  const light = (rgb: readonly number[]): number => 0.2126 * (rgb[0] ?? 0) + 0.7152 * (rgb[1] ?? 0) + 0.0722 * (rgb[2] ?? 0);
  for (const under of [[70, 105, 55], [165, 200, 125]]) {
    const seen = DEPTHS.map(({ color, alpha }) => light([color >> 16, (color >> 8) & 255, color & 255].map((c, i) => c * alpha + (under[i] ?? 0) * (1 - alpha))));
    for (let i = 1; i < seen.length; i++) expect((seen[i - 1] ?? 0) - (seen[i] ?? 0)).toBeGreaterThan(24);
  }
});

test('a tile that just passed all its water on is drawn as a film, so a running stream has no gaps', () => {
  const stream: WaterView = {
    water: (x) => (x === 4 ? undefined : { pails: x % 2 === 0 ? 5 : 0, flow: x % 2 === 0 ? 0 : 5, dir: 1 }),
    height: () => 10,
    covered: () => false,
  };
  expect(waterItems(stream, { x0: 0, y0: 0, x1: 6, y1: 1 }).filter((i) => i.kind === 'rect')).toMatchObject([{ x: 0, w: 4 }, { x: 5, w: 1 }]);
});

test('flow marks move the way the water runs, and move faster with more flow', () => {
  const view = (flow: number, dir: number): WaterView => ({
    water: () => ({ pails: 5, flow, dir }),
    height: () => 10,
    covered: () => false,
  });
  const b = { x0: 0, y0: 0, x1: 1, y1: 1 };
  const moved = (flow: number, dir: number) => {
    const [a, z] = [0, 100].map((ms) => flowMarks(view(flow, dir), b, ms)[0]);
    if (a?.kind !== 'sprite' || z?.kind !== 'sprite') throw new Error('no mark');
    return { x: z.x - a.x, y: z.y - a.y };
  };
  expect(moved(2, 1).x).toBeGreaterThan(0);
  expect(moved(2, 3).x).toBeLessThan(0);
  expect(moved(2, 0).y).toBeGreaterThan(0);
  expect(moved(2, 2).y).toBeLessThan(0);
  expect(moved(6, 1).x).toBeGreaterThan(moved(2, 1).x);
  expect(moved(16, 1).x).toBeGreaterThan(moved(6, 1).x);
});

test('every tile of water comes through the packing as it went in', () => {
  for (const pails of [0, 1, 7, 128, 255])
    for (const flow of [0, 1, 9, 16])
      for (const dir of [0, 1, 2, 3])
        unpackTiles(packTile(1023, pails, flow, dir), (place, w) =>
          expect([place, w]).toEqual([1023, { pails, flow, dir: flow === 0 ? 0 : dir }]),
        );
});

test('a chosen tool is used on the own tile and beside it; other clicks walk', async () => {
  const keys = new Map<string, () => void>();
  let click: (tile: { x: number; y: number; floor: number }, button: 'primary' | 'secondary') => boolean = () => false;
  const said: string[] = [];
  const used: { tool: string; x: number; y: number }[] = [];
  const bar = toolBar(
    {
      bind: (code, _label, press) => void keys.set(code, press),
      onTileClick: (handler) => {
        click = handler;
      },
      panel: () => ({ open() {}, close() {}, toggle() {}, isOpen: true, element: undefined as never }),
      self: () => 1,
      entity: () => ({
        id: 1,
        position: { x: 10, y: 10, floor: 0 },
        get: (def) => (def.id === Bag.id ? ({ slots: [], currency: 0 } as never) : undefined),
      }),
      log: (line) => void said.push(line),
      icon: () => undefined as never,
      onFrame: () => {},
    },
    GroundConfigSchema.parse({}),
    (code) => `told: ${code}`,
  );
  const tool = (slot: Tool['slot'], name: string, code?: string): void =>
    bar.add({
      slot,
      name,
      hint: '',
      icon: { sprite: 's', animation: 'a' },
      use: (at) => {
        used.push({ tool: name, ...at });
        return Promise.resolve(code === undefined ? { ok: true } : { ok: false, code });
      },
    });
  tool(1, 'dig');
  tool(2, 'tip', 'no_earth');
  expect(click({ x: 11, y: 10, floor: 0 }, 'primary')).toBe(false); // nothing chosen: walk
  keys.get('Digit1')?.();
  expect(bar.chosen()).toBe(1);
  expect(click({ x: 11, y: 9, floor: 0 }, 'primary')).toBe(true);
  expect(click({ x: 10, y: 10, floor: 0 }, 'primary')).toBe(true);
  expect(click({ x: 12, y: 10, floor: 0 }, 'primary')).toBe(false);
  expect(click({ x: 11, y: 10, floor: 0 }, 'secondary')).toBe(false);
  keys.get('Digit3')?.(); // no tool there: the spade stays
  keys.get('Digit2')?.();
  expect(click({ x: 9, y: 10, floor: 0 }, 'primary')).toBe(true);
  await Promise.resolve();
  expect(said).toEqual(['told: no_earth']);
  expect(used).toEqual([
    { tool: 'dig', x: 11, y: 9 },
    { tool: 'dig', x: 10, y: 10 },
    { tool: 'tip', x: 9, y: 10 },
  ]);
  keys.get('Digit2')?.();
  expect(bar.chosen()).toBeNull();
});

test('a river that runs in pulses is drawn as one body running one way, and still water at its own depth', () => {
  const [wide, high] = [12, 5];
  const means = noMeans();
  // Water jumps from tile to tile and to the sides, and on the whole runs east.
  const step = (n: number): (TileWater | undefined)[] => {
    const list = new Array<TileWater | undefined>(32 * 32).fill(undefined);
    for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) list[placeOf(x, y)] = (x + y + n) % 2 === 0 ? { pails: 16, flow: 0, dir: 0 } : { pails: 4, flow: 8, dir: (x + n) % 4 === 0 ? 0 : 1 };
    return list;
  };
  settle(means, step(0), 1);
  for (let n = 1; n < 12; n++) settle(means, step(n));
  const at = (x: number, y: number) => ({ pails: means.pails[placeOf(x, y)] ?? 0, east: means.east[placeOf(x, y)] ?? 0, south: means.south[placeOf(x, y)] ?? 0 });
  const seen = Array.from({ length: 30 }, (_, i) => calmWater(at, () => 9, 1 + (i % 10), 1 + Math.floor(i / 10)));
  expect(new Set(seen.map((w) => w?.dir))).toEqual(new Set([1]));
  expect(new Set(seen.map((w) => depthOf(w?.pails ?? 0)))).toEqual(new Set([1]));
  // Dry land stays dry, and a hollow of 7 pails beside a deep pool keeps its own depth.
  expect(calmWater(at, () => 9, 20, 2)).toBeUndefined();
  const two = (x: number) => (x < 2 ? { pails: x === 0 ? 40 : 7, east: 0, south: 0 } : undefined);
  expect(calmWater(two, (x) => x, 1, 0)).toMatchObject({ pails: 7, flow: 0 });
});
