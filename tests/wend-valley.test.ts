import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { Field } from '../modules/ground/field.ts';
import { DIGITS } from '../modules/ground/shared.ts';
import { Water } from '../modules/water/flow.ts';
import { BoardConfigSchema } from '../modules/board/shared.ts';
import { hamlet, HAMLET_TILES } from '../tools/hamlet.ts';
import { terrain } from '../tools/meadow.ts';
import { BED, plots, PLOT, riverRow, wendValley } from '../tools/wend.ts';
import { give, openGame, startMap, taught } from './support/game.ts';

const minutes = (n: number): number => n * 30; // flow steps

test('from every bed tile the river runs over falling or level bed to the Outfall', () => {
  const field = new Field(wendValley());
  const outfall = new Set(field.outfall);
  // Known to reach the Outfall: a tile whose next one does, and is no higher.
  const reaches = new Set(field.outfall);
  const bed = [...field.bed.keys()].filter((i) => field.bed[i] === 1);
  const follow = (from: number): boolean => {
    const way = [from];
    for (let i = from; !reaches.has(i) && way.length < 1000; ) {
      const next = field.downstream[i] ?? -1;
      if (field.bed[next] !== 1 || (field.heights[next] ?? 99) > (field.heights[i] ?? 0)) return false;
      way.push(next);
      i = next;
    }
    if (way.length >= 1000) return false;
    for (const i of way) reaches.add(i);
    return true;
  };
  expect(outfall.size).toBe(2 * BED + 1);
  expect(bed).toHaveLength(510 * (2 * BED + 1));
  expect(bed.filter((i) => !follow(i))).toEqual([]);
});

test('there are 40 plots on the flats and 20 crofts, apart from each other, the river and the becks', () => {
  const field = new Field(wendValley());
  const all = plots();
  expect(all.filter((p) => !p.croft)).toHaveLength(40);
  expect(all.filter((p) => p.croft)).toHaveLength(20);
  const taken = new Set<number>();
  for (const p of all)
    for (let y = p.y; y < p.y + PLOT.h; y++)
      for (let x = p.x; x < p.x + PLOT.w; x++) {
        const i = y * field.width + x;
        expect(taken.has(i) || (field.downstream[i] ?? 0) >= 0, `${x}, ${y}`).toBe(false);
        taken.add(i);
      }
});

test('from dry the river reaches the Outfall in 10 minutes, then settles inside its banks within a valley day', () => {
  const water = new Water(new Field(wendValley()));
  water.sky = { springs: 1, becks: 1, seepage: 1 }; // clear weather
  for (let n = 0; n < minutes(10); n++) water.step();
  expect(water.totals().taken).toBeGreaterThan(0);
  // An hour in, a quarter of a valley day: under 1% a minute from here.
  for (let n = 0; n < minutes(50); n++) water.step();
  let before = water.totals().pails;
  for (let m = 0; m < 5; m++) {
    for (let n = 0; n < minutes(1); n++) water.step();
    const now = water.totals();
    expect(Math.abs(now.pails - before) / before).toBeLessThan(0.01);
    expect(now.given - now.taken - now.seeped).toBe(now.pails);
    before = now.pails;
  }
  const outside = [...water.pails.keys()].filter((i) => (water.pails[i] ?? 0) > 0 && (water.field.downstream[i] ?? 0) < 0);
  expect(outside.length).toBeLessThan(150);
}, 60_000);

test('a stream sends no water to a higher surface, and makes or loses none', () => {
  const water = new Water(new Field({ ...wendValley(), springs: [], outfall: [{ x: 511, y: riverRow(511) - BED, w: 1, h: 2 * BED + 1 }] }));
  const { downstream } = water.field;
  downstream.forEach((n, i) => {
    if (n >= 0 && i % 512 > 100 && i % 512 < 200) water.set(i, (i * 7) % 60);
  });
  const total = water.totals().pails;
  let moves = 0;
  const size = water.pails.length;
  for (let step = 0; step < 100; step++) {
    if (step < 98) {
      water.step();
      continue;
    }
    for (let i = 0; i < size; i++) {
      const j = downstream[i] ?? -1;
      if (j < 0 || j === i) {
        water.part(i, size);
        continue;
      }
      const lower = water.surface(j) <= water.surface(i);
      const before = water.pails[j] ?? 0;
      water.part(i, size);
      if ((water.pails[j] ?? 0) <= before) continue;
      moves++;
      expect(lower).toBe(true);
    }
  }
  expect(moves).toBeGreaterThan(100);
  expect(water.totals()).toMatchObject({ pails: total, taken: 0 });
}, 30_000);

test('a stream runs on over a level bed, feeds a ditch beside it, and is held up by a dam', () => {
  // A level stream along row 2 to an outfall at the east end, between banks 5 spits high.
  const make = (change: (x: number, y: number) => number | undefined): Water => {
    const rows = Array.from({ length: 12 }, (_, y) =>
      Array.from({ length: 40 }, (_, x) => DIGITS.charAt(change(x, y) ?? (y === 2 && x > 0 ? 10 : 15))).join(''),
    );
    const stream = [{ x: 1, y: 2, w: 39, h: 1 }];
    const springs = [{ x: 1, y: 2, pails: 8 }];
    return new Water(new Field({ width: 40, height: 12, rows, springs, outfall: [{ x: 39, y: 2, w: 1, h: 1 }], bed: [], becks: stream, quarry: [] }));
  };
  const run = (w: Water, steps: number) => {
    for (let n = 0; n < steps; n++) w.step();
    return w.totals();
  };
  const plain = make(() => undefined);
  const before = run(plain, 200);
  expect(run(plain, 100).taken - before.taken).toBe(800); // all of the spring's 8 a step
  const ditch = make((x, y) => (x === 20 && y > 2 && y < 9 ? 10 : undefined));
  const filled = run(ditch, 200);
  expect(ditch.pails[8 * 40 + 20]).toBeGreaterThan(0);
  expect(run(ditch, 100).taken - filled.taken).toBeGreaterThan(700);
  const dam = make((x, y) => (x === 20 && y === 2 ? 15 : undefined));
  const free = make(() => undefined);
  const past = (w: Water) => w.totals().taken + w.pails.reduce((n, p, i) => (i % 40 > 20 ? n + p : n), 0);
  for (const w of [dam, free]) run(w, 40);
  expect(past(dam)).toBeLessThan(past(free) * 0.6);
  // It backs up behind the dam, far deeper than the 8 pails of the running stream, and then runs over.
  for (const x of [17, 18, 19]) expect(dam.pails[2 * 40 + x]).toBeGreaterThan(16);
  expect(run(dam, 200).taken).toBeGreaterThan(0);
});

scenario('the spade and the barrow are refused on the river bed, and not on a beck', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  taught(world, alice);
  give(world, alice, { spade: 1, earth: 1 });
  const y = riverRow(264) + BED;
  world.command(`teleport alice 264 ${y + 1}`);
  await world.advance({ ticks: 2 });
  expect(await alice.intent('ground:dig', { x: 264, y })).toEqual({ ok: false, code: 'river_bed' });
  expect(await alice.intent('ground:tip', { x: 264, y })).toEqual({ ok: false, code: 'river_bed' });
  const beck = world.server.modules.use('ground').field(startMap(world));
  const i = beck?.downstream.findIndex((n, at) => n >= 0 && beck.bed[at] === 0) ?? -1;
  world.command(`teleport alice ${i % 512} ${Math.floor(i / 512)}`);
  await world.advance({ ticks: 2 });
  expect(await alice.intent('ground:dig', { x: i % 512, y: Math.floor(i / 512) })).toEqual({ ok: true });
});

scenario('the valley is laid with its own ground: gravel in the river and the becks, and no placeholder anywhere', async (t) => {
  const { maps } = await openGame();
  for (const map of maps.values()) for (const id of map.meta.tilesets) expect(id).toMatch(/^watershed:(meadow|hamlet|terrain)$/);
  const world = await t.startGame(await openGame());
  const map = startMap(world);
  const field = new Field(wendValley());
  const first = 1 + 4 + HAMLET_TILES + terrain('bed', 0);
  const kindAt = (i: number): number => Math.floor((map.tileAt(i % field.width, Math.floor(i / field.width), 0, 'ground') - first) / 4);
  for (const i of field.bed.keys()) if (field.bed[i] === 1 && i % field.width >= 2) expect(kindAt(i)).toBe(0);
});

scenario('the board and the weather glass are drawn where the browser takes clicks on them', async (t) => {
  const world = await t.startGame(await openGame());
  const { boardAt, glassAt } = BoardConfigSchema.parse({});
  const at = (p: { x: number; y: number }): number => startMap(world).tileAt(p.x, p.y, 0, 'ground');
  expect([at(boardAt), at(glassAt)]).toEqual([5 + hamlet('board'), 5 + hamlet('glass')]);
});
