import type { Bot } from '@flagstone-engine/bots';
import { Rng } from '@flagstone-engine/sim';
import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { Field } from '../modules/ground/field.ts';
import { DIGITS } from '../modules/ground/shared.ts';
import { Water } from '../modules/water/flow.ts';
import { PAILS_PER_SPIT } from '../modules/water/shared.ts';
import { give, onSlope, slope } from './support/game.ts';

/** A field of the given heights, with no spring and no outfall. */
function fieldOf(size: number, height: (x: number, y: number) => number): Field {
  const rows = Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => DIGITS.charAt(height(x, y))).join(''),
  );
  return new Field({ width: size, height: size, rows, springs: [], outfall: [], bed: [], becks: [], quarry: [] });
}
/** A randomly dug slope behind a wall no water climbs, so none is lost at the edges. */
function walledSlope(seed: number, size = 40): Water {
  const rng = new Rng(seed);
  const edge = (v: number) => v === 0 || v === size - 1;
  const water = new Water(
    fieldOf(size, (x, y) => (edge(x) || edge(y) ? 48 : 16 - Math.floor(y / 4) + rng.int(-4, 4))),
  );
  for (let n = 0; n < 300; n++)
    water.set(rng.int(1, size - 2) * size + rng.int(1, size - 2), rng.int(1, 60));
  return water;
}

test('over 1,000 steps on dug slopes no water moves to an equal or higher surface', () => {
  const water = walledSlope(3, 24);
  const n = water.pails.length;
  let moves = 0;
  for (let step = 0; step < 1000; step++)
    for (let i = 0; i < n; i++) {
      // One tile at a time: whatever this tile sends shows as one tile down and one up.
      const near = [i, i - 24, i + 24, i - 1, i + 1].filter((j) => j >= 0 && j < n);
      const pails = near.map((j) => water.pails[j] ?? 0);
      const surface = near.map((j) => water.surface(j));
      water.part(i, n);
      const sent = (pails[0] ?? 0) - (water.pails[i] ?? 0);
      expect(sent).toBe(water.flow[i]);
      if (sent === 0) continue;
      moves++;
      const to = near.findIndex((j, k) => k > 0 && (water.pails[j] ?? 0) > (pails[k] ?? 0));
      const lowest = Math.min(...surface.slice(1));
      expect(surface[to]).toBe(lowest);
      expect(surface[to]).toBeLessThan(surface[0] ?? 0);
      expect(sent).toBeLessThanOrEqual(Math.floor(((surface[0] ?? 0) - lowest) / 2));
    }
  expect(moves).toBeGreaterThan(100);
});

test('with no spring and no outfall the total stays the same, no tile passes 255 and flow stays 0 to 16', () => {
  for (const seed of [1, 2, 3]) {
    const water = walledSlope(seed);
    const before = water.totals().pails;
    for (let step = 0; step < 1000; step++) {
      water.step();
      if (step % 50 === 0) expect(Math.max(...water.flow)).toBeLessThanOrEqual(16);
    }
    expect(water.totals().pails).toBe(before);
    expect(before).toBeGreaterThan(0);
  }
  // A pit that more water runs to than a tile can hold.
  const pit = new Water(fieldOf(9, (x, y) => (x === 4 && y === 4 ? 0 : x % 8 === 0 || y % 8 === 0 ? 48 : 40)));
  for (let i = 0; i < 81; i++) if ((pit.field.heights[i] ?? 0) < 48) pit.set(i, 40);
  const total = pit.totals().pails;
  let most = 0;
  for (let step = 0; step < 200; step++) {
    pit.step();
    most = Math.max(most, pit.pails[4 * 9 + 4] ?? 0);
  }
  expect(most).toBe(255);
  expect(pit.totals().pails).toBe(total);
});

test('a flat pond comes to rest within 200 steps', () => {
  const pond = new Water(fieldOf(14, (x, y) => (x === 0 || y === 0 || x === 13 || y === 13 ? 10 : 6)));
  for (let x = 1; x < 7; x++) for (let y = 1; y < 13; y++) pond.set(y * 14 + x, 24);
  let steps = 0;
  do {
    pond.step();
    steps++;
  } while (pond.flow.some((f) => f > 0) && steps < 500);
  expect(steps).toBeLessThanOrEqual(200);
  const surfaces = [...pond.pails.keys()].filter((i) => pond.field.heights[i] === 6).map((i) => pond.surface(i));
  expect(Math.min(...surfaces)).toBeGreaterThan(6 * PAILS_PER_SPIT);
});

test('water travels one tile a step, also when the tiles are worked through downhill', () => {
  const water = new Water(fieldOf(20, (_x, y) => 40 - y));
  water.set(2 * 20 + 10, 40);
  for (let step = 1; step <= 10; step++) {
    water.step();
    const rows = [...water.pails.keys()].filter((i) => (water.pails[i] ?? 0) > 0).map((i) => Math.floor(i / 20));
    expect(Math.max(...rows)).toBe(2 + step);
  }
});

scenario(
  "the spring gives 8 pails a step, and the total settles once water reaches the south edge",
  async (t) => {
    const world = await t.startGame(await onSlope());
    const water = world.server.modules.use('water');
    const map = slope(world);
    await world.advance({ seconds: 20 });
    const early = water.totals(map);
    expect(early).toMatchObject({ steps: 10, given: 80, taken: 0 });
    expect(early.pails + early.seeped).toBe(80);
    // On to where the water leaves as fast as it comes.
    let at = water.totals(map);
    for (let minutes = 0; minutes < 60; minutes += 5) {
      await world.advance({ seconds: 300 });
      const next = water.totals(map);
      expect(next.given - next.taken - next.seeped).toBe(next.pails);
      if (next.taken + next.seeped - at.taken - at.seeped >= (next.given - at.given) * 0.98) return;
      at = next;
    }
    throw new Error(`The slope did not settle: ${JSON.stringify(at)}`);
  },
  120_000,
);

scenario('water on an edge tile is gone after the next step', async (t) => {
  const world = await t.startGame(await onSlope());
  await world.advance({ ticks: 40 });
  const water = world.server.modules.use('water');
  const map = slope(world);
  const edge = [[0, 40], [127, 70], [30, 0], [90, 127]] as const;
  for (const [x, y] of edge) water.setPails(map, x, y, 50);
  await world.advance({ ticks: 40 });
  for (const [x, y] of edge) expect(water.pails(map, x, y)).toBe(0);
});

scenario('a walker goes through a tile holding 255 pails', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  const water = world.server.modules.use('water');
  const { x, y } = alice.self();
  water.setPails(slope(world), x - 2, y, 255);
  expect(await alice.moveTo(x - 4, y)).toEqual({ ok: true });
});

const events = (bot: Bot, name: string) => bot.events().filter((e) => e.name === name);

scenario('a dig is seen by a second player nearby within one flow step, and so is the water it lets in', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  give(world, alice, { spade: 1 });
  await alice.moveTo(64, 7);
  const before = events(bob, 'ground:changed').length;
  expect(await alice.intent('ground:dig', { x: 64, y: 6 })).toEqual({ ok: true });
  await world.advance({ ticks: 30 });
  const dug = events(bob, 'ground:changed');
  expect(dug.length).toBe(before + 1);
  expect(dug.at(-1)?.data).toMatchObject({ x: 64, y: 6 });
  await world.advance({ ticks: 40 });
  expect(events(bob, 'water:changes').length).toBeGreaterThan(0);
});

scenario('a player far away gets nothing for a change here', async (t) => {
  const world = await t.startGame(await onSlope());
  const carol = await world.bot('carol');
  world.command('teleport carol 20 110');
  await world.advance({ seconds: 6 });
  const heard = () => events(carol, 'water:changes').length + events(carol, 'ground:changed').length;
  const before = heard();
  world.server.modules.use('ground').setHeight(slope(world), 64, 6, 20);
  await world.advance({ seconds: 6 });
  expect(heard()).toBe(before);
});

scenario('six tiles dug down from the spring hold water within 30 seconds', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  const water = world.server.modules.use('water');
  const map = slope(world);
  give(world, alice, { spade: 1, hand_barrow: 1 });
  const start = world.tick;
  for (const [stand, tiles] of [[6, [5, 6, 7]], [9, [8, 9, 10]]] as const) {
    await alice.moveTo(65, stand);
    for (const y of tiles) {
      expect(await alice.intent('ground:dig', { x: 64, y })).toEqual({ ok: true });
      await world.advance({ ticks: 30 });
    }
  }
  await world.advance({ ticks: 600 - (world.tick - start) });
  for (let y = 5; y <= 10; y++) expect(water.pails(map, 64, y)).toBeGreaterThan(0);
});
