import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SqliteStorage } from '@flagstone-engine/server';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { CHUNK } from '../modules/ground/shared.ts';
import { unpackTiles } from '../modules/water/shared.ts';
import { give, idOf, knowsAll, onSlope, slope } from './support/game.ts';

const parts = (world: TestWorld) => ({
  map: slope(world),
  ground: world.server.modules.use('ground'),
  water: world.server.modules.use('water'),
  crops: world.server.modules.use('crops'),
  inventory: world.server.modules.use('inventory'),
});
/** Everything the slope holds: heights, looks, pails, and the crops near (30, 60). */
function state(world: TestWorld) {
  const { map, ground, water, crops } = parts(world);
  const f = ground.field(map);
  const pails = water.tiles(map);
  if (f === undefined || pails === undefined) throw new Error('no ground or no water');
  const planted = [];
  for (let y = 50; y < 70; y++) for (let x = 20; x < 40; x++) planted.push(crops.at(map, x, y) ?? null);
  return { heights: [...f.heights], looks: [...f.looks], pails: [...pails], planted };
}

scenario('after a stop and start, heights, worked tiles, pails and crops are as they were', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  world.command('teleport alice 30 60');
  await world.advance({ ticks: 2 });
  give(world, alice, { spade: 1, barley_seed: 3, rice_seed: 3 });
  knowsAll(world, alice);
  expect(await alice.intent('ground:dig', { x: 31, y: 61 })).toEqual({ ok: true });
  await world.advance({ ticks: 31 });
  for (const [x, seed] of [[29, 'barley_seed'], [30, 'rice_seed']] as const)
    expect(await alice.intent('crops:plant', { x, y: 60, seed: `watershed:${seed}` })).toEqual({ ok: true });
  parts(world).water.setPails(parts(world).map, 31, 61, 6);
  world.command('crops:hours 5');
  await world.advance({ seconds: 25 });
  const before = state(world);
  expect(before.pails.filter((p) => p > 0).length).toBeGreaterThan(5);
  expect(before.looks.filter((l) => l !== 0)).toHaveLength(1);
  expect(before.planted.filter((c) => c !== null)).toHaveLength(2);

  world.restart();
  // The first tick reads everything back. It moves a fortieth of the water, so compare what cannot move.
  await world.advance({ ticks: 1 });
  const after = state(world);
  expect(after.heights).toEqual(before.heights);
  expect(after.looks).toEqual(before.looks);
  expect(after.planted).toEqual(before.planted);
  const sum = (a: number[]) => a.reduce((n, p) => n + p, 0);
  expect(sum(after.pails)).toBe(sum(before.pails) + parts(world).water.totals(slope(world)).given);
  const moved = after.pails.filter((p, i) => p !== before.pails[i]).length;
  expect(moved).toBeLessThanOrEqual(6);
  // And the systems run on.
  await world.advance({ seconds: 4 });
  expect(sum(state(world).pails)).toBeGreaterThan(sum(after.pails));
});

scenario(
  'after a kill, ground, crops and bags are from one save: no earth, seed or harvest is lost or doubled',
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'watershed-'));
    try {
      const live = new SqliteStorage({ path: join(dir, 'live.db') });
      const world = await t.startGame(await onSlope(), { storage: live, seed: 5 });
      const alice = await world.bot('alice');
      world.command('teleport alice 30 60');
      await world.advance({ ticks: 2 });
      give(world, alice, { spade: 1, hand_barrow: 1, barley_seed: 40 });
      const owned = (w: TestWorld, id: ReturnType<typeof idOf>) => {
        const { ground, map, crops } = parts(w);
        const f = ground.field(map);
        if (f === undefined) throw new Error('no ground');
        const count = (item: string) => w.server.modules.use('inventory').count(id, `watershed:${item}`);
        let standing = 0;
        for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) if (crops.at(map, x, y) !== undefined) standing++;
        return {
          earth: count('earth') + f.heights.reduce((n, h, i) => n + h - (f.original[i] ?? 0), 0),
          // One seed gives one crop, and a crop gives 3 barley.
          seeds: count('barley_seed') + standing + count('barley') / 3,
        };
      };
      expect(owned(world, idOf(alice))).toEqual({ earth: 0, seeds: 40 });

      // Work without a break past the first minute, with a copy of the files at odd moments: each is a kill.
      const kills: { tick: number; path: string }[] = [];
      const rng = world.server.world.rng;
      let harvested = 0;
      let done = 0;
      const until = world.server.world.ticksFor(95_000);
      while (world.tick < until) {
        const at = { x: 30 + rng.int(-1, 1), y: 60 + rng.int(-1, 1) };
        const { crops, map, water } = parts(world);
        const c = crops.at(map, at.x, at.y);
        const does = rng.int(0, 3);
        if (does === 0) await alice.intent('ground:dig', at);
        else if (does === 1) await alice.intent('ground:tip', at);
        else if (c === undefined) await alice.intent('crops:plant', { ...at, seed: 'watershed:barley_seed' });
        else {
          // Two to four tiles from every tile of the field: moist or dry, so all of it ripens and nothing dies.
          water.setPails(map, 33, 60, 1);
          crops.passHours(map, 72);
          water.setPails(map, 33, 60, 0);
          // All of it is cut now, before the rooks have a day at it.
          for (let y = 59; y <= 61; y++)
            for (let x = 29; x <= 31; x++) if ((await alice.intent('crops:harvest', { x, y })).ok) harvested++;
        }
        await world.advance({ ticks: rng.int(1, 34) });
        done++;
        if (done % 9 === 0) {
          const path = join(dir, `kill-${world.tick}.db`);
          await SqliteStorage.backupFile(live.path, path);
          kills.push({ tick: world.tick, path });
        }
      }
      expect(harvested).toBeGreaterThan(2);
      expect(kills.length).toBeGreaterThan(5);

      let checked = 0;
      for (const kill of kills) {
        const storage = new SqliteStorage({ path: kill.path });
        const again = await t.startGame(await onSlope(), { storage });
        const back = idOf(await again.bot('alice'));
        if (kill.tick < 200) continue; // killed before the first save: nothing was ever written
        checked++;
        expect(owned(again, back)).toEqual({ earth: 0, seeds: 40 });
      }
      expect(checked).toBeGreaterThan(5);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
  120_000,
);

scenario(
  'after a kill, the water of every chunk is as it was at a moment in the last minute',
  async (t) => {
    const world = await t.startGame(await onSlope());
    await world.advance({ ticks: 1 });
    const { map, ground, water } = parts(world);
    // A ditch from the spring over a chunk's edge, and ponds in other chunks, so several chunks change.
    for (let y = 5; y < 40; y++) ground.setHeight(map, 64, y, (ground.height(map, 64, y) ?? 0) - 3);
    for (const [x, y] of [[20, 20], [100, 50], [40, 100]] as const) water.setPails(map, x, y, 200);
    const minute = world.server.world.ticksFor(60_000);
    const seen = new Map<number, Uint8Array>();
    /** What a kill now would leave of a chunk's water. */
    const saved = (chunk: number): number[] => {
      const out = new Array<number>(CHUNK * CHUNK).fill(0);
      const record = world.storage.kvGet('water', `water:${map.key}:${chunk}`);
      if (typeof record === 'string') unpackTiles(record, (place, w) => (out[place] = w.pails));
      return out;
    };
    const seenThen = (tick: number, chunk: number): number[] => {
      const all = seen.get(tick);
      const [cx, cy] = [(chunk % 4) * CHUNK, Math.floor(chunk / 4) * CHUNK];
      return Array.from({ length: CHUNK * CHUNK }, (_, p) => all?.[(cy + Math.floor(p / CHUNK)) * 128 + cx + (p % CHUNK)] ?? 0);
    };
    let wet = 0;
    for (let n = 0; n < minute * 2.5; n++) {
      await world.advance({ ticks: 1 });
      seen.set(world.tick, Uint8Array.from(water.tiles(map) ?? []));
      if (n < minute || n % 487 !== 0) continue;
      for (let chunk = 0; chunk < 16; chunk++) {
        const now = saved(chunk).join();
        let age = 0;
        while (age <= minute && seenThen(world.tick - age, chunk).join() !== now) age++;
        expect(age, `chunk ${chunk} at tick ${world.tick}`).toBeLessThanOrEqual(minute);
        if (/[1-9]/.test(now)) wet++;
      }
    }
    expect(wet).toBeGreaterThan(10);
  },
  120_000,
);
