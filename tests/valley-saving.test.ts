import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SqliteStorage } from '@flagstone-engine/server';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { MILL } from '../tools/wend.ts';
import { give, openGame, startMap, taught } from './support/game.ts';

const parts = (world: TestWorld) => ({
  map: startMap(world),
  ground: world.server.modules.use('ground'),
  water: world.server.modules.use('water'),
  clock: world.server.modules.use('valleyclock'),
});
const dig = { x: MILL.start.x - 6, y: MILL.start.y };

/** What must be the same after a restart. */
function kept(world: TestWorld) {
  const { map, ground } = parts(world);
  const f = ground.field(map);
  if (f === undefined) throw new Error('no ground');
  const changed = [...f.heights.keys()].filter((i) => f.heights[i] !== f.original[i]);
  return { changed: changed.map((i) => [i, f.heights[i], f.looks[i]]), hand: ground.hand(map, dig.x, dig.y), made: ground.workedBy(map, 'alice') };
}
const forecast = (world: TestWorld): string => /Weather:.*/.exec(world.command('valleyclock:clock').output)?.[0] ?? '';

scenario('a new world opens with the river running: water leaves at the Outfall in the first minute', async (t) => {
  const world = await t.startGame(await openGame());
  await world.advance({ seconds: 60 });
  const { map, water } = parts(world);
  const { taken, pails, wetTiles } = water.totals(map);
  expect(taken).toBeGreaterThan(200);
  expect(pails).toBeGreaterThan(15_000);
  expect(wetTiles).toBeGreaterThan(2000);
});

scenario('a chunk that dried out is still dry after a restart, not as the world began', async (t) => {
  const world = await t.startGame(await openGame());
  await world.advance({ ticks: 1 });
  const { map, water } = parts(world);
  // The Lesson Ground's hollow: standing water in one chunk.
  const wet: [number, number][] = [];
  for (let y = 206; y < 212; y++) for (let x = 268; x < 273; x++) if (water.pails(map, x, y) > 0) wet.push([x, y]);
  expect(wet.length).toBeGreaterThan(5);
  const before = wet.reduce((n, [x, y]) => n + water.pails(map, x, y), 0);
  for (const [x, y] of wet) water.setPails(map, x, y, 0);
  await world.advance({ seconds: 62 });
  world.restart();
  await world.advance({ ticks: 1 });
  const again = parts(world);
  expect(wet.reduce((n, [x, y]) => n + again.water.pails(again.map, x, y), 0)).toBeLessThan(before / 2);
});

scenario('mid-season, a stop and a kill both leave the valley as it was, give or take one save', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'watershed-'));
  try {
    const live = new SqliteStorage({ path: join(dir, 'live.db') });
    const world = await t.startGame(await openGame(), { storage: live });
    // Day 4 of summer, in the third watch.
    expect(world.command(`valleyclock:clock ${(7 + 3) * 24 + 13}`).ok).toBe(true);
    const alice = await world.bot('alice');
  taught(world, alice);
    give(world, alice, { spade: 1 });
    world.command(`teleport alice ${dig.x + 1} ${dig.y}`);
    await world.advance({ ticks: 2 });
    for (let n = 0; n < 2; n++) {
      expect(await alice.intent('ground:dig', dig)).toEqual({ ok: true });
      await world.advance({ ticks: 31 });
    }
    await world.advance({ seconds: 10 });
    // Each chunk of a kill is from some moment of the last minute, so its sums lie between the minute's extremes.
    const minute: { pails: number; wetTiles: number }[] = [];
    for (let s = 0; s < 62; s++) {
      await world.advance({ seconds: 1 });
      minute.push(parts(world).water.totals(parts(world).map));
    }
    const before = kept(world);
    expect(before).toMatchObject({ hand: { name: 'alice' }, made: 1 });
    expect(before.changed).toHaveLength(1);
    const { clock } = parts(world);
    const then = { now: clock.now(), time: clock.time(), forecast: forecast(world) };
    expect(then.time).toMatchObject({ season: 'summer', day: 4, watch: 3 });
    expect(then.forecast).toContain('next watch');

    const same = async (again: TestWorld): Promise<void> => {
      await again.advance({ ticks: 1 });
      const p = parts(again);
      expect(kept(again)).toEqual(before);
      expect(Math.abs(p.clock.now() - then.now)).toBeLessThan(10_100);
      expect(p.clock.time()).toEqual(then.time);
      expect(forecast(again)).toBe(then.forecast);
      const now = p.water.totals(p.map);
      for (const sum of ['pails', 'wetTiles'] as const) {
        const all = minute.map((m) => m[sum]);
        expect(now[sum]).toBeGreaterThan(Math.min(...all) * 0.98);
        expect(now[sum]).toBeLessThan(Math.max(...all) * 1.02);
      }
    };
    // A copy of the files is what a kill leaves.
    const path = join(dir, 'kill.db');
    await SqliteStorage.backupFile(live.path, path);
    await same(await t.startGame(await openGame(), { storage: new SqliteStorage({ path }) }));
    world.restart();
    await same(world);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 60_000);

scenario('water:totals shows the water, the worked ground and what is saved', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  taught(world, alice);
  give(world, alice, { spade: 1 });
  world.command(`teleport alice ${dig.x + 1} ${dig.y}`);
  await world.advance({ ticks: 2 });
  expect(await alice.intent('ground:dig', dig)).toEqual({ ok: true });
  await world.advance({ seconds: 25 });
  const { map, water } = parts(world);
  const { wetTiles, pails } = water.totals(map);
  const { ok, output } = world.command('water:totals');
  expect(ok).toBe(true);
  expect(output).toContain(`watershed:wend_valley: ${wetTiles} wet tiles, ${pails} pails.`);
  expect(output).toMatch(/Flow step: \d+\.\d ms over 40 ticks, \d+\.\d\d ms in the slowest\./);
  expect(output).toContain('Ground: 1 worked tiles.');
  const record = world.storage.loadInstance('watershed:wend_valley', map.instanceKey);
  expect(record?.entities?.length).toBeGreaterThan(0);
  expect(output).toContain(`Saved: ${record?.tiles?.length ?? 0} changed map tiles, ${record?.entities?.length} entities.`);
});
