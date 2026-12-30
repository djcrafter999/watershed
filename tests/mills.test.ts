import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Bot } from '@flagstone-engine/bots';
import { Built } from '@flagstone-engine/building/shared';
import { SqliteStorage } from '@flagstone-engine/server';
import { type MapInstance, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { meanRun, type Run } from '../modules/works/mean.ts';
import { Hopper, MILL_HOUSE, Works } from '../modules/works/shared.ts';
import { plots } from '../tools/wend.ts';
import { give, idOf, onSlope, openGame, slope, startMap, taught } from './support/game.ts';

const no = (code: string) => ({ ok: false, code });
const OK = { ok: true };
const use = (world: TestWorld) => {
  const m = world.server.modules;
  return { works: m.use('works'), water: m.use('water'), ground: m.use('ground'), inventory: m.use('inventory'), flags: m.use('flags') };
};
/** A race from (30, 58) down to a pit, with the wheel at (30, 62) and the drop below it. */
const X = 30;
const WHEEL = 62;
function race(world: TestWorld, map: MapInstance, drop: number): void {
  const { ground } = use(world);
  const at = (y: number) => (y > WHEEL ? 14 - drop : 14);
  for (let y = 60; y <= 64; y++) for (const x of [X - 1, X, X + 1]) expect(ground.setHeight(map, x, y, x === X && y > 60 && y < 64 ? at(y) : 19)).toBe(true);
}
/** Lets this many pails a flow step over the wheel. */
async function run(world: TestWorld, map: MapInstance, flow: number, seconds: number): Promise<void> {
  const { water } = use(world);
  const until = world.tick + seconds * 20;
  while (world.tick < until) {
    if (world.tick % 40 === 0) {
      // Half the difference runs off, and the tile below is emptied for the next step.
      water.setPails(map, X, WHEEL - 1, 0);
      water.setPails(map, X, WHEEL, flow);
      water.setPails(map, X, WHEEL + 1, 0);
    }
    await world.advance({ ticks: Math.min(40 - (world.tick % 40), until - world.tick) });
  }
}
const go = async (world: TestWorld, y = WHEEL): Promise<void> => {
  world.command(`teleport alice ${X} ${y}`);
  await world.advance({ ticks: 2 });
};
function house(map: MapInstance): void {
  const id = map.entities.create();
  map.entities.set(id, Built, { buildable: MILL_HOUSE } as never);
  map.entities.set(id, Position, { x: X + 2, y: WHEEL, floor: 0, facing: 'south' });
}
async function wheel(world: TestWorld, drop = 2) {
  const alice = await world.bot('alice');
  await world.advance({ ticks: 2 });
  const map = slope(world);
  race(world, map, drop);
  give(world, alice, { wheel_kit: 1, millstones: 1, fulling_stocks: 1 });
  await go(world);
  expect(await alice.intent('works:place', { x: X, y: WHEEL, kit: 'watershed:wheel_kit' })).toEqual(OK);
  const id = use(world).works.at(map, X, WHEEL);
  if (id === undefined) throw new Error('no wheel');
  return { alice, map, id };
}
const mill = async (world: TestWorld) => {
  const m = await wheel(world);
  house(m.map);
  expect(await gear(m.alice, m.id, 'millstones')).toEqual(OK);
  return m;
};
const gear = (bot: Bot, entity: number, item: string | null) => bot.intent('works:gear', { entity, gear: item === null ? null : `watershed:${item}` });
const load = (bot: Bot, entity: number, item: string, count: number) => bot.intent('works:load', { entity, load: `watershed:${item}`, count });
const has = (world: TestWorld, bot: Bot, item: string) => use(world).inventory.count(idOf(bot), `watershed:${item}`);
const hopper = (map: MapInstance, id: number) => map.entities.get(id as never, Hopper);

scenario('a wheel at flow 8 with a drop of 2 has power 16, at 1 or without a drop none, and never more than 48', async (t) => {
  const world = await t.startGame(await onSlope());
  const { map, id } = await wheel(world);
  const { works } = use(world);
  const power = async (drop: number, flow: number) => {
    race(world, map, drop);
    await run(world, map, flow, 16);
    return works.wheel(id);
  };
  expect(await power(2, 8)).toEqual({ flow: 8, drop: 2, power: 16 });
  expect(await power(2, 1)).toEqual({ flow: 1, drop: 2, power: 0 });
  expect((await power(4, 16))?.power).toBe(48);
  expect((await power(0, 16))?.power).toBe(0);
});

scenario('on a clear day a beck near a tenancy turns a wheel, and it mills', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  await world.advance({ ticks: 2 });
  world.command('weather:set clear');
  const map = startMap(world);
  const { ground, works, water } = use(world);
  taught(world, alice);
  const field = ground.field(map);
  if (field === undefined) throw new Error('no ground');
  await world.advance({ seconds: 100 });
  while (world.tick % 40 !== 0) await world.advance({ ticks: 1 });
  // The beck tile with the most water within reach of a mill house on a tenancy.
  const near: { x: number; y: number; plot: { x: number; y: number }; runs: Run[] }[] = [];
  field.downstream.forEach((down, i) => {
    const x = i % field.width;
    const y = Math.floor(i / field.width);
    const plot = plots().find((p) => Math.max(p.x - x, x - p.x - 15, p.y - y, y - p.y - 11) <= 11);
    if (down >= 0 && field.bed[i] !== 1 && plot !== undefined) near.push({ x, y, plot, runs: [] });
  });
  for (let n = 0; n < 16; n++) {
    await world.advance({ seconds: 2 });
    for (const s of near) {
      const to = water.to(map, s.x, s.y) ?? s;
      s.runs.push({ flow: water.flow(map, s.x, s.y), dx: to.x - s.x, dy: to.y - s.y });
    }
  }
  const flow = (s: { runs: Run[] }): number => [0, 4, 8, 12].reduce((sum, k) => sum + meanRun(s.runs.slice(k, k + 4)).flow, 0) / 4;
  const best = near.reduce((a, b) => (flow(b) > flow(a) ? b : a));
  expect(flow(best)).toBeGreaterThanOrEqual(2);
  // The tile below is dug a few spits deeper, for the drop.
  const down = field.downstream[best.y * field.width + best.x] ?? 0;
  expect(ground.setHeight(map, down % field.width, Math.floor(down / field.width), (ground.height(map, best.x, best.y) ?? 0) - 4)).toBe(true);
  give(world, alice, { wheel_kit: 1, millstones: 1, barley: 5 });
  world.command(`teleport alice ${best.x + 1} ${best.y}`);
  await world.advance({ ticks: 2 });
  expect(await alice.intent('works:place', { x: best.x, y: best.y, kit: 'watershed:wheel_kit' })).toEqual(OK);
  const id = works.at(map, best.x, best.y) ?? 0;
  expect(await gear(alice, id, 'millstones')).toEqual(no('no_mill_house'));
  const { plot } = best;
  const at = { x: Math.max(plot.x, Math.min(plot.x + 15, best.x)), y: Math.max(plot.y, Math.min(plot.y + 11, best.y)) };
  const built = map.entities.create();
  map.entities.set(built, Built, { buildable: MILL_HOUSE } as never);
  map.entities.set(built, Position, { ...at, floor: 0, facing: 'south' });
  expect(await gear(alice, id, 'millstones')).toEqual(OK);
  expect(await load(alice, id, 'barley', 5)).toEqual(OK);
  // The first load is nearly done; a whole one takes 5 to 10 minutes here.
  map.entities.set(id as never, Hopper, { gear: 'watershed:millstones', load: 'watershed:barley', loads: 5, products: 0, done: 4500 });
  await world.advance({ seconds: 90 });
  await alice.intent('works:look', { entity: id });
  expect(hopper(map, id)?.products).toBeGreaterThanOrEqual(1);
}, 60_000);

scenario('a wheel takes gear only by a mill house, and each gear only its own loads', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, map, id } = await wheel(world);
  give(world, alice, { flax: 1, barley: 60, oats: 2 });
  expect(await gear(alice, id, 'millstones')).toEqual(no('no_mill_house'));
  expect(await load(alice, id, 'barley', 1)).toEqual(no('no_gear'));
  house(map);
  expect(await gear(alice, id, 'millstones')).toEqual(OK);
  expect(use(world).flags.get(idOf(alice), 'watershed:mills_built')).toBe(1);
  expect(await gear(alice, id, 'fulling_stocks')).toEqual(no('has_gear'));
  expect(await load(alice, id, 'flax', 1)).toEqual(no('wrong_load'));
  expect(await load(alice, id, 'oats', 2)).toEqual(OK);
  expect(await load(alice, id, 'barley', 1)).toEqual(no('hopper_in_use'));
  expect(await gear(alice, id, null)).toEqual(no('hopper_in_use'));
  expect(await alice.intent('works:unload', { entity: id, what: 'products' })).toEqual(no('hopper_empty'));
  expect(await alice.intent('works:unload', { entity: id, what: 'loads' })).toEqual(OK);
  expect(has(world, alice, 'oats')).toBe(2);
  expect(await load(alice, id, 'barley', 39)).toEqual(OK);
  expect(await load(alice, id, 'barley', 2)).toEqual(no('hopper_full'));
  expect(await load(alice, id, 'barley', 1)).toEqual(OK);
  expect(await load(alice, id, 'barley', 1)).toEqual(no('hopper_full'));
  expect(await alice.intent('works:takeUp', { entity: id })).toEqual(no('has_gear'));
  const bob = await world.bot('bob');
  world.command(`teleport bob ${X} ${WHEEL + 1}`);
  await world.advance({ ticks: 2 });
  expect(await load(bob, id, 'barley', 1)).toEqual(no('not_your_works'));
  expect(await bob.intent('works:look', { entity: id })).toEqual(OK);
  for (const data of [null, 'x', { entity: id, load: 'watershed:barley', count: -1 }, { entity: id, load: 'watershed:barley', count: 0.5 }])
    expect((await alice.intent('works:load', data)).ok).toBe(false);
  expect(await alice.intent('works:unload', { entity: id, what: 'loads' })).toEqual(OK);
  expect(await gear(alice, id, null)).toEqual(OK);
  expect(has(world, alice, 'millstones')).toBe(1);
  expect(use(world).flags.get(idOf(alice), 'watershed:mills_built')).toBe(0);
  expect(await alice.intent('works:takeUp', { entity: id })).toEqual(OK);
});

scenario('at power 16, 3 barley become 3 flour in 900 seconds with nobody online, and it stops at 40 products', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, map, id } = await mill(world);
  give(world, alice, { barley: 3 });
  await run(world, map, 8, 10);
  expect(await load(alice, id, 'barley', 3)).toEqual(OK);
  await run(world, map, 8, 12);
  await alice.close();
  await run(world, map, 8, 870);
  const back = await world.bot('alice');
  await go(world);
  await back.intent('works:look', { entity: id });
  expect(hopper(map, id)).toMatchObject({ loads: 1, products: 2 });
  await run(world, map, 8, 30);
  expect(await back.intent('works:unload', { entity: id, what: 'products' })).toEqual(OK);
  expect(has(world, back, 'flour')).toBe(3);
  expect(hopper(map, id)).toEqual({ gear: 'watershed:millstones', load: null, loads: 0, products: 0, done: 0 });
  map.entities.set(id, Hopper, { gear: 'watershed:millstones', load: 'watershed:barley', loads: 5, products: 39, done: 4700 });
  await run(world, map, 8, 700);
  await back.intent('works:look', { entity: id });
  expect(hopper(map, id)).toMatchObject({ loads: 4, products: 40, done: 0 });
  const told = world.server.modules.use('away').list(map.entities.get(id, Works)?.owner ?? '').map((e) => e.text);
  expect(told).toContain(`The hopper of your mill at ${X}, ${WHEEL} is full, and it stopped.`);
  map.entities.set(id, Hopper, { gear: 'watershed:millstones', load: 'watershed:barley', loads: 1, products: 0, done: 4700 });
  await run(world, map, 8, 700);
  expect(world.server.modules.use('away').list(map.entities.get(id, Works)?.owner ?? '').at(-1)?.text).toBe(`Your mill at ${X}, ${WHEEL} ran out of loads. 1 products are ready.`);
}, 60_000);

scenario('a restart in the middle of a load neither loses nor doubles it', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, map, id } = await mill(world);
  give(world, alice, { barley: 5 });
  await run(world, map, 8, 10);
  expect(await load(alice, id, 'barley', 5)).toEqual(OK);
  await run(world, map, 8, 450);
  world.restart();
  const again = await world.bot('alice');
  await go(world);
  const after = slope(world);
  const wheelNow = use(world).works.at(after, X, WHEEL) ?? 0;
  const h = hopper(after, wheelNow);
  expect(h).toMatchObject({ loads: 4, products: 1 });
  // Half of the second load is done.
  expect(h?.done).toBeGreaterThan(2000);
  expect(h?.done).toBeLessThan(2800);
  await again.intent('works:unload', { entity: wheelNow, what: 'loads' });
  await again.intent('works:unload', { entity: wheelNow, what: 'products' });
  expect([has(world, again, 'barley'), has(world, again, 'flour')]).toEqual([4, 1]);
}, 60_000);

scenario('after a kill each load is in one place, and at most a valley hour of milling is lost', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'watershed-'));
  try {
    const live = new SqliteStorage({ path: join(dir, 'live.db') });
    const world = await t.startGame(await onSlope(), { storage: live });
    const { alice, map, id } = await mill(world);
    give(world, alice, { barley: 30 });
    const kills: { path: string; milled: number }[] = [];
    const kill = async (milled: number) => {
      const path = join(dir, `kill-${kills.length}.db`);
      await SqliteStorage.backupFile(live.path, path);
      kills.push({ path, milled });
    };
    await run(world, map, 8, 20);
    expect(await load(alice, id, 'barley', 10)).toEqual(OK);
    for (const seconds of [0, 1, 5, 12]) {
      await run(world, map, 8, seconds);
      await kill(0);
    }
    for (let n = 1; n <= 3; n++) {
      await run(world, map, 8, 600);
      await kill(n * 600);
    }
    for (const { path, milled } of kills) {
      const again = await t.startGame(await onSlope(), { storage: new SqliteStorage({ path }) });
      const back = await again.bot('alice');
      await again.advance({ ticks: 2 });
      const there = slope(again);
      const h = hopper(there, use(again).works.at(there, X, WHEEL) ?? 0);
      expect(has(again, back, 'barley') + (h?.loads ?? 0) + (h?.products ?? 0)).toBe(30);
      const work = (h?.products ?? 0) * 4800 + (h?.done ?? 0);
      expect(work).toBeGreaterThanOrEqual((milled - 620) * 16);
      expect(work).toBeLessThanOrEqual((milled + 30) * 16);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 120_000);

scenario('twenty hopper moves in a minute are saved with the bags, by no save of their own', async (t) => {
  const storage = new SqliteStorage({ path: ':memory:' });
  let saves = 0;
  const save = storage.save.bind(storage);
  storage.save = (batch, now) => {
    saves++;
    save(batch, now);
  };
  const world = await t.startGame(await onSlope(), { storage });
  const { alice, map, id } = await mill(world);
  give(world, alice, { barley: 20 });
  // A minute of digging and tipping changes the bag just as often.
  const minute = async (each: () => Promise<unknown>): Promise<number> => {
    const from = saves;
    for (let n = 0; n < 20; n++) {
      await each();
      await run(world, map, 8, 3);
    }
    return saves - from;
  };
  give(world, alice, { spade: 1, wheelbarrow: 1 });
  let n = 0;
  const without = await minute(() => alice.intent(n++ % 2 === 0 ? 'ground:dig' : 'ground:tip', { x: X, y: WHEEL + 1 }));
  const moves = await minute(async () => expect(await load(alice, id, 'barley', 1)).toEqual(OK));
  expect(without).toBeGreaterThan(0);
  expect(moves).toBeLessThanOrEqual(without + 1);
}, 60_000);
