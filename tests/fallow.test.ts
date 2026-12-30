import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Bot } from '@flagstone-engine/bots';
import { SqliteStorage } from '@flagstone-engine/server';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { plots } from '../tools/wend.ts';
import { give, idOf, openGame, startMap, taught } from './support/game.ts';

const no = (code: string) => ({ ok: false, code });
const OK = { ok: true };
const [home, next] = plots() as unknown as [{ x: number; y: number }, { x: number; y: number }];
const AT = { x: home.x + 5, y: home.y + 5 };
const DAY = 24;
const use = (world: TestWorld) => {
  const m = world.server.modules;
  return {
    map: startMap(world),
    tenancy: m.use('tenancy'),
    works: m.use('works'),
    crops: m.use('crops'),
    clock: m.use('valleyclock'),
    away: m.use('away'),
    flags: m.use('flags'),
    inventory: m.use('inventory'),
    building: m.use('building'),
    board: m.use('board'),
  };
};
const go = async (world: TestWorld, name: string, x: number, y: number): Promise<void> => {
  world.command(`teleport ${name} ${x} ${y}`);
  await world.advance({ ticks: 12 });
};
const pass = async (world: TestWorld, hours: number): Promise<void> => {
  use(world).clock.pass(hours);
  await world.advance({ ticks: 3 });
};
const held = (world: TestWorld, bot: Bot): boolean => use(world).flags.is(idOf(bot), 'watershed:tenancy_held');
const has = (world: TestWorld, bot: Bot, item: string): number => use(world).inventory.count(idOf(bot), `watershed:${item}`);
const list = (world: TestWorld, name: string): string[] => use(world).away.list(use(world).away.characterOf(name) ?? '').map((e) => e.text);
const waiting = (world: TestWorld): string => world.command('tenancy:fallow').output;

/** Alice holds the first tenancy, with a crop, a sluice under agreement with bob and a geared mill, and has left. */
async function left(world: TestWorld): Promise<Bot> {
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  taught(world, alice);
  taught(world, bob);
  give(world, alice, { barley_seed: 1, sluice_kit: 1, staff_gauge: 1 });
  await go(world, 'alice', AT.x, AT.y);
  expect(await alice.intent('building:claim', {})).toEqual(OK);
  await go(world, 'bob', AT.x, AT.y + 1);
  expect(await alice.intent('crops:plant', { x: AT.x, y: AT.y, seed: 'watershed:barley_seed' })).toEqual(OK);
  expect(await alice.intent('works:place', { x: AT.x + 1, y: AT.y, kit: 'watershed:sluice_kit' })).toEqual(OK);
  expect(await alice.intent('works:place', { x: AT.x - 1, y: AT.y, kit: 'watershed:staff_gauge' })).toEqual(OK);
  const deal = { x: AT.x + 1, y: AT.y, open: [true, false, true, false] };
  expect(await alice.intent('board:offer', { ...deal, to: 'bob' })).toEqual(OK);
  expect(await bob.intent('board:agree', deal)).toEqual(OK);
  await alice.close();
  await world.advance({ seconds: 12 });
  return bob;
}

scenario('a tenancy is posted at 120 days unvisited and fallow at 180, and stopped time does not count', async (t) => {
  const world = await t.startGame(await openGame());
  const bob = await left(world);
  const land = () => bob.events().filter((e) => e.name === 'tenancy:land').at(-1)?.data as { going: { name: string; holder: string; days: number }[]; open: { name: string }[] };
  await pass(world, 120 * DAY - 1);
  expect(list(world, 'alice').some((s) => s.includes('was posted'))).toBe(false);
  await pass(world, 1);
  await world.advance({ seconds: 1 });
  expect(list(world, 'alice').at(-1)).toContain('Flat 1 was posted on the board');
  expect(land().going).toEqual([expect.objectContaining({ name: 'Flat 1', holder: 'alice', days: 60 })]);
  // Nothing passes while the server is stopped.
  await world.advance({ seconds: 12 });
  world.restart();
  await world.advance({ ticks: 3 });
  const { map, tenancy, crops, works } = use(world);
  expect(use(world).tenancy.lastVisit(map, 'flat_1')).toBe(0);
  await pass(world, 60 * DAY - 1);
  const character = use(world).away.characterOf('alice');
  expect(tenancy.ownerAt(map, AT.x, AT.y)).toBe(character);
  expect(works.at(map, AT.x + 1, AT.y)).toBeDefined();
  await pass(world, 1);
  expect(tenancy.ownerAt(map, AT.x, AT.y)).toBeUndefined();
  expect(crops.at(map, AT.x, AT.y)).toBeUndefined();
  expect(works.at(map, AT.x + 1, AT.y)).toBeUndefined();
  expect(works.at(map, AT.x - 1, AT.y)).toBeUndefined();
  expect(list(world, 'alice').some((s) => s.includes('it is fallow'))).toBe(true);
  expect(use(world).board.agreements()).toEqual([]);
  expect(waiting(world)).toBe('Flat 1: left by alice');
}, 60_000);

scenario('a visit before 180 days starts the count again', async (t) => {
  const world = await t.startGame(await openGame());
  await left(world);
  await pass(world, 170 * DAY);
  const alice = await world.bot('alice');
  await world.advance({ ticks: 3 });
  expect(held(world, alice)).toBe(true);
  // Who stays online is not away, however long.
  await pass(world, 175 * DAY);
  await alice.close();
  await pass(world, 170 * DAY);
  expect(use(world).tenancy.ownerAt(startMap(world), AT.x, AT.y)).toBe(use(world).away.characterOf('alice'));
}, 60_000);

scenario('the old holder finds the kits at the next login, and has the land back by standing on it', async (t) => {
  const world = await t.startGame(await openGame());
  await left(world);
  await pass(world, 180 * DAY);
  await world.advance({ seconds: 12 });
  world.restart();
  const alice = await world.bot('alice');
  world.command(`teleport alice 250 200`);
  await world.advance({ seconds: 2 });
  expect([has(world, alice, 'sluice_kit'), has(world, alice, 'staff_gauge')]).toEqual([1, 1]);
  await world.advance({ seconds: 2 });
  expect(has(world, alice, 'sluice_kit')).toBe(1);
  expect(use(world).flags.get(idOf(alice), 'watershed:works_owned')).toBe(0);
  await go(world, 'alice', AT.x, AT.y);
  expect(held(world, alice)).toBe(true);
  expect(use(world).tenancy.ownerAt(startMap(world), AT.x, AT.y)).toBe(use(world).away.characterOf('alice'));
  expect(waiting(world)).toBe('No plot is fallow.');
  await pass(world, DAY);
  expect(held(world, alice)).toBe(true);
}, 60_000);

scenario('who holds no tenancy takes a fallow plot up, and plants and builds there at once', async (t) => {
  const world = await t.startGame(await openGame());
  const bob = await left(world);
  await go(world, 'bob', 250, 200);
  await pass(world, 180 * DAY);
  const carol = await world.bot('carol');
  give(world, bob, { barley_seed: 2, spade: 1, plank: 2, withies: 4 });
  expect(await bob.intent('tenancy:take', {})).toEqual(no('not_fallow'));
  await go(world, 'carol', AT.x, AT.y);
  expect(await carol.intent('tenancy:take', {})).toEqual(no('no_lessons'));
  await go(world, 'bob', AT.x, AT.y + 1);
  expect(await bob.intent('building:claim', {})).toEqual(no('take_it_up'));
  expect(await bob.intent('tenancy:take', {})).toEqual(OK);
  expect(held(world, bob)).toBe(true);
  expect(await bob.intent('crops:plant', { x: AT.x, y: AT.y + 1, seed: 'watershed:barley_seed' })).toEqual(OK);
  expect(await bob.intent('ground:dig', { x: AT.x + 1, y: AT.y + 1 })).toEqual(OK);
  await world.advance({ ticks: 31 });
  const buildable = [...(world.project.content.get('buildables')?.keys() ?? [])].find((id) => id.includes('scarecrow')) as string;
  const build = (bot: Bot, x: number, y: number) => bot.intent('building:place', { buildable, x, y, floor: 0 });
  expect(await build(bob, AT.x + 2, AT.y + 2)).toEqual(OK);
  expect(use(world).building.plotOwner(startMap(world).key, 'flat_1')).toBe(use(world).away.characterOf('bob'));
  expect(waiting(world)).toBe('No plot is fallow.');
  // One tenancy each.
  await go(world, 'bob', next.x + 5, next.y + 5);
  expect(await bob.intent('building:claim', {})).toEqual(no('too_many_plots'));

  // Alice comes back: her land is bob's now, and she may not work it.
  await world.advance({ seconds: 12 });
  world.restart();
  const again = await world.bot('bob');
  const alice = await world.bot('alice');
  give(world, alice, { spade: 1 });
  await go(world, 'bob', AT.x, AT.y + 1);
  expect(held(world, alice)).toBe(false);
  await go(world, 'alice', AT.x + 4, AT.y);
  expect(await alice.intent('ground:dig', { x: AT.x + 5, y: AT.y })).toEqual(no('not_yours'));
  await world.advance({ seconds: 2 });
  expect(use(world).building.plotOwner(startMap(world).key, 'flat_1')).toBe(use(world).away.characterOf('bob'));
  expect(list(world, 'alice').some((s) => s.includes('bob took up Flat 1'))).toBe(true);
  expect(await build(again, AT.x + 3, AT.y + 2)).toEqual(OK);
  // She is free to claim another.
  await go(world, 'alice', next.x + 5, next.y + 5);
  expect(await alice.intent('building:claim', {})).toEqual(OK);
}, 60_000);

scenario('a plot taken up can be given up like any other, and is then free and not fallow', async (t) => {
  const world = await t.startGame(await openGame());
  const bob = await left(world);
  await pass(world, 180 * DAY);
  expect(await bob.intent('tenancy:take', {})).toEqual(OK);
  expect(await bob.intent('building:abandon', {})).toEqual(OK);
  await world.advance({ ticks: 2 });
  expect(held(world, bob)).toBe(false);
  expect(waiting(world)).toBe('No plot is fallow.');
  expect(await bob.intent('building:claim', {})).toEqual(OK);
  await world.advance({ ticks: 2 });
  expect(held(world, bob)).toBe(true);
}, 60_000);

scenario('who left a plot fallow may take another, and then does not get the first one back', async (t) => {
  const world = await t.startGame(await openGame());
  await left(world);
  await pass(world, 180 * DAY);
  const alice = await world.bot('alice');
  await go(world, 'alice', next.x + 5, next.y + 5);
  expect(await alice.intent('building:claim', {})).toEqual(OK);
  await go(world, 'alice', AT.x, AT.y);
  await world.advance({ seconds: 1 });
  expect(use(world).tenancy.ownerAt(startMap(world), AT.x, AT.y)).toBeUndefined();
  expect(await alice.intent('tenancy:take', {})).toEqual(no('one_tenancy'));
  expect(use(world).building.plots(use(world).away.characterOf('alice')).map((p) => p.plot)).toEqual(['flat_2']);
}, 60_000);

scenario('a crash takes the plot, its record and the crop back to the same save', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'watershed-'));
  try {
    const live = new SqliteStorage({ path: join(dir, 'live.db') });
    const world = await t.startGame(await openGame(), { storage: live });
    const bob = await left(world);
    await pass(world, 180 * DAY);
    give(world, bob, { barley_seed: 1 });
    expect(world.command('save').ok).toBe(true);
    expect(await bob.intent('tenancy:take', {})).toEqual(OK);
    expect(await bob.intent('crops:plant', { x: AT.x, y: AT.y + 1, seed: 'watershed:barley_seed' })).toEqual(OK);
    // A copy of the files is what a kill leaves: one before the next save, one after it.
    const killed = async (name: string): Promise<TestWorld> => {
      const path = join(dir, name);
      await SqliteStorage.backupFile(live.path, path);
      const again = await t.startGame(await openGame(), { storage: new SqliteStorage({ path }) });
      await again.advance({ ticks: 2 });
      return again;
    };
    const planted = (w: TestWorld): boolean => use(w).crops.at(startMap(w), AT.x, AT.y + 1) !== undefined;
    const before = await killed('before.db');
    expect(waiting(before)).toBe('Flat 1: left by alice');
    expect(planted(before)).toBe(false);
    expect(world.command('save').ok).toBe(true);
    const after = await killed('after.db');
    expect(waiting(after)).toBe('No plot is fallow.');
    expect(use(after).tenancy.ownerAt(startMap(after), AT.x, AT.y)).toBe(use(after).away.characterOf('bob'));
    expect(planted(after)).toBe(true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 60_000);

scenario('in a save from engine 1.3.0 a tenant whose plot had an old claim holds it, and a plot nobody took up is free of its claim', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'watershed-'));
  try {
    const storage = new SqliteStorage({ path: join(dir, 'old.db') });
    const world = await t.startGame(await openGame(), { storage });
    for (const [n, name] of ['alice', 'bob', 'carol'].entries()) {
      const bot = await world.bot(name);
      taught(world, bot);
      if (name !== 'bob') {
        await go(world, name, [home, next][n / 2]!.x + 5, [home, next][n / 2]!.y + 5);
        expect(await bot.intent('building:claim', {})).toEqual(OK);
      }
    }
    await world.advance({ seconds: 12 });
    const who = (name: string) => ({ id: use(world).away.characterOf(name) as string, name });
    const key = startMap(world).key;
    storage.kvSet('tenancy', `fallow:${key}:flat_1`, { last: who('alice'), tenant: who('bob'), claim: who('alice').id });
    storage.kvSet('tenancy', `fallow:${key}:flat_2`, { last: who('carol'), tenant: null, claim: who('carol').id });
    world.restart();
    await world.advance({ ticks: 2 });
    const { building } = use(world);
    expect([building.plotOwner(key, 'flat_1'), building.plotOwner(key, 'flat_2')]).toEqual([who('bob').id, null]);
    expect(waiting(world)).toBe('Flat 2: left by carol');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 60_000);
