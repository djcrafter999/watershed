import type { Bot } from '@flagstone-engine/bots';
import { Built } from '@flagstone-engine/building/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { CELL, readCell } from '../modules/board/shared.ts';
import { Hopper, LOAD_WORK, MILL_HOUSE, Pond } from '../modules/works/shared.ts';
import { plots, riverRow } from '../tools/wend.ts';
import { give, idOf, openFair, openGame, sounds, startMap, taught } from './support/game.ts';

const no = (code: string) => ({ ok: false, code });
const OK = { ok: true };
const DAY = 24;
const homes = plots() as readonly { x: number; y: number }[];
const use = (world: TestWorld) => {
  const m = world.server.modules;
  return { map: startMap(world), board: m.use('board'), works: m.use('works'), water: m.use('water'), clock: m.use('valleyclock'), away: m.use('away'), ground: m.use('ground'), crops: m.use('crops') };
};
const go = async (world: TestWorld, name: string, x: number, y: number): Promise<void> => {
  world.command(`teleport ${name} ${x} ${y}`);
  await world.advance({ ticks: 3 });
};
const pass = async (world: TestWorld, hours: number): Promise<void> => {
  use(world).clock.pass(hours);
  await world.advance({ ticks: 3 });
};
const valley = (bot: Bot) => bot.events().filter((e) => e.name === 'chat:line').map((e) => e.data as { channel: string; from: string; text: string }).filter((l) => l.channel === 'board:valley');
async function tenant(world: TestWorld, name: string, home: number): Promise<Bot> {
  const bot = await world.bot(name);
  taught(world, bot);
  const p = homes[home] as { x: number; y: number };
  await go(world, name, p.x + 5, p.y + 5);
  expect(world.command(`tenancy:claim ${name}`).ok).toBe(true);
  return bot;
}

scenario('the valley map shows the river from end to end and the tenancy of who asks, once in 10 seconds', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await tenant(world, 'alice', 0);
  await tenant(world, 'bob', 1);
  expect(await alice.intent('board:map', {})).toEqual(OK);
  const map = alice.events().filter((e) => e.name === 'board:map').at(-1)?.data as { width: number; height: number; cells: string; plots: { x: number; y: number; state: string }[]; places: { name: string }[] };
  const wide = map.width / CELL;
  expect([wide, map.height / CELL, map.cells.length]).toEqual([128, 96, 128 * 96]);
  for (let x = 0; x < wide; x++) {
    const row = Math.floor(riverRow(x * CELL + 2) / CELL);
    const wet = [row - 1, row, row + 1].some((y) => readCell(map.cells, y * wide + x).water > 0);
    expect(wet, `water in the river at square ${x}`).toBe(true);
  }
  expect(readCell(map.cells, 0).band).toBeGreaterThan(readCell(map.cells, wide * 48 + 127).band);
  expect(map.plots).toHaveLength(60);
  expect(map.plots.filter((p) => p.state === 'mine')).toMatchObject([homes[0] as object].map((h) => ({ x: (h as { x: number }).x, state: 'mine' })));
  expect(map.plots.filter((p) => p.state === 'held')).toHaveLength(1);
  expect(map.places.map((p) => p.name)).toContain('Sallow Mill');
  expect(await alice.intent('board:map', {})).toEqual(no('too_soon'));
  await world.advance({ seconds: 9 });
  expect(await alice.intent('board:map', {})).toEqual(no('too_soon'));
  await world.advance({ seconds: 2 });
  expect(await alice.intent('board:map', {})).toEqual(OK);
});

scenario('the glass tells this weather and the next, and what comes is called once on the valley channel', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await tenant(world, 'alice', 0);
  const carol = await tenant(world, 'carol', 1);
  await world.advance({ seconds: 2 });
  await carol.close();
  await world.advance({ seconds: 12 });
  const { clock, away } = use(world);
  const wanted = async (kind: string): Promise<void> => {
    for (let n = 0; n < 400 && (clock.forecast().next !== kind || clock.forecast().now === kind); n++) await pass(world, 6);
    expect(clock.forecast().next).toBe(kind);
  };
  const before = () => valley(alice).length;
  await wanted('watershed:downpour');
  expect(valley(alice).at(-1)).toMatchObject({ from: 'The glass', text: expect.stringContaining('A downpour with the next watch') as string });
  expect(world.command('board:glass').output).toMatch(/^The glass: [a-z ]+ now, downpour with the next watch\.$/);
  const said = before();
  await world.advance({ seconds: 60 });
  expect(before()).toBe(said);
  // Carol, who is away, has it on her list, and only the last of its kind.
  const listed = () => away.list(away.characterOf('carol') ?? '').filter((e) => e.text.includes('downpour'));
  expect(listed()).toHaveLength(1);
  const first = listed()[0]?.hours ?? 0;
  await pass(world, 6);
  await wanted('watershed:downpour');
  expect(listed()).toHaveLength(1);
  expect(listed()[0]?.hours).toBeGreaterThan(first);
  // Mist is nothing to call, nor weather that only goes on.
  const calls = before();
  await pass(world, 6);
  const { now, next } = clock.forecast();
  expect(before() - calls).toBe(next !== now && ['watershed:rain', 'watershed:downpour', 'watershed:dry_wind'].includes(next) ? 1 : 0);
}, 60_000);

scenario('the Wend over its flood mark at the mill is called once, until it has gone down', async (t) => {
  const world = await t.startGame(await openFair());
  const alice = await world.bot('alice');
  const { map, ground, water, board } = use(world);
  // Away from the ducks: a bot keeps only the last messages it got, and each of their steps is one.
  await go(world, 'alice', 100, 100);
  await world.advance({ seconds: 70 });
  const floods = () => valley(alice).filter((l) => l.from === 'The mill gauge').length;
  expect(floods()).toBe(0);
  const { x: x0, y: y0, w, h } = board.config.gauge;
  const hold = async (pails: number): Promise<void> => {
    const f = ground.field(map);
    for (let n = 0; n < 14; n++) {
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (f?.bed[y * f.width + x] === 1) water.setPails(map, x, y, pails);
      await world.advance({ ticks: 100 });
    }
  };
  await hold(120);
  expect(floods()).toBe(1);
  expect(sounds(alice)).toContain('watershed:snd_flood_bell');
  await hold(120);
  expect(floods()).toBe(1);
  await world.advance({ seconds: 600 });
  await hold(120);
  expect(floods()).toBe(2);
}, 60_000);

scenario("the Miller's Ledger names the right character for each record, and the tally comes once a year", async (t) => {
  const world = await t.startGame(await openFair());
  const [alice, bob, carol, dave] = [await tenant(world, 'alice', 0), await tenant(world, 'bob', 1), await tenant(world, 'carol', 2), await tenant(world, 'dave', 3)];
  const { map, ground, works, water, board } = use(world);
  // Alice digs 9 tiles in one ditch; bob 6 and 5 that do not touch.
  const dig = (name: string, x: number, y: number) => expect(ground.setHeight(map, x, y, (ground.height(map, x, y) ?? 0) - 1, name)).toBe(true);
  for (let n = 0; n < 9; n++) dig('alice', 240 + Math.min(n, 6), 215 + Math.max(0, n - 6));
  for (let n = 0; n < 6; n++) dig('bob', 240 + n, 212);
  for (let n = 0; n < 5; n++) dig('bob', 247 + n, 212);
  dig('alice', 246, 212);
  // Bob has the largest pond.
  const place = async (bot: Bot, name: string, home: number, item: string): Promise<EntityId> => {
    const p = homes[home] as { x: number; y: number };
    give(world, bot, { [item]: 1 });
    await go(world, name, p.x + 6, p.y + 6);
    water.setPails(map, p.x + 5, p.y + 6, 24);
    expect(await bot.intent('works:place', { x: p.x + 5, y: p.y + 6, kit: `watershed:${item}` })).toEqual(OK);
    return works.at(map, p.x + 5, p.y + 6) as EntityId;
  };
  const stake = await place(bob, 'bob', 1, 'stew_stake');
  // Dave cuts three crops, carol one.
  for (const [bot, name, home, n] of [[dave, 'dave', 3, 3], [carol, 'carol', 2, 1]] as const) {
    const p = homes[home] as { x: number; y: number };
    await go(world, name, p.x + 8, p.y + 8);
    give(world, bot, { barley_seed: n });
    for (let i = 0; i < n; i++) expect(await bot.intent('crops:plant', { x: p.x + 7 + i, y: p.y + 8, seed: 'watershed:barley_seed' })).toEqual(OK);
    water.setPails(map, p.x + 8, p.y + 10, 24);
    use(world).crops.passHours(map, 80);
    for (let i = 0; i < n; i++) expect(await bot.intent('crops:harvest', { x: p.x + 7 + i, y: p.y + 8 })).toEqual(OK);
  }
  // Carol grinds: her wheel has one flow step of work left on a load.
  const wheel = await place(carol, 'carol', 2, 'wheel_kit');
  map.entities.set(wheel, Hopper, { gear: 'watershed:millstones', load: 'watershed:barley', loads: 5, products: 0, done: LOAD_WORK - 1 });
  const house = map.entities.create();
  map.entities.set(house, Built, { buildable: MILL_HOUSE } as never);
  map.entities.set(house, Position, { x: (homes[2]?.x ?? 0) + 7, y: (homes[2]?.y ?? 0) + 6, floor: 0, facing: 'south' });
  await turn(world, homes[2] as { x: number; y: number });
  await pass(world, 23);
  await world.advance({ seconds: 3 });
  expect(map.entities.get(wheel, Hopper)?.products).toBeGreaterThan(0);
  map.entities.set(stake, Pond, { deep: 14, carp: 0, fry: 0, hour: 23 });
  await pass(world, 1);
  const book = board.ledger();
  expect(book.ditch).toEqual({ name: 'alice', count: 9 });
  expect(book.crops).toEqual({ name: 'dave', count: 3 });
  expect(book.pond).toEqual({ name: 'bob', count: 14 });
  expect(book.flour).toEqual({ name: 'carol', count: map.entities.get(wheel, Hopper)?.products });
  expect(book.tally).toBeNull();
  expect(alice.events().some((e) => e.name === 'board:ledger')).toBe(true);
  // The tally of the autumn: once, on the first day of winter, of that season's harvest only.
  const tallies = () => valley(alice).filter((l) => l.from === 'The autumn tally').map((l) => l.text);
  await pass(world, 7 * DAY * 2 + DAY);
  expect(tallies()).toEqual([]);
  // The hours that passed reach the crops one chunk a tick.
  await world.advance({ seconds: 12 });
  const q = homes[3] as { x: number; y: number };
  await go(world, 'dave', q.x + 4, q.y + 9);
  give(world, dave, { barley_seed: 1 });
  expect(await dave.intent('crops:plant', { x: q.x + 3, y: q.y + 8, seed: 'watershed:barley_seed' })).toEqual(OK);
  use(world).water.setPails(map, q.x + 3, q.y + 10, 24);
  use(world).crops.passHours(map, 80);
  expect(await dave.intent('crops:harvest', { x: q.x + 3, y: q.y + 8 })).toEqual(OK);
  for (let n = 0; n < 9; n++) await pass(world, DAY);
  expect(tallies()).toHaveLength(1);
  expect(tallies()[0]).toMatch(/^The valley brought in \d+ barley\. dave cut the most crops, 1\.$/);
  expect(board.ledger().tally).toBe(tallies()[0]);
  for (let n = 0; n < 8; n++) await pass(world, DAY);
  expect(tallies()).toHaveLength(1);
  await world.restart();
  expect(use(world).board.ledger().tally).toMatch(/dave cut the most crops/);
}, 60_000);

/** Lets 16 pails a flow step fall over a wheel at (5, 6) of a plot. */
async function turn(world: TestWorld, p: { x: number; y: number }): Promise<void> {
  const { map, water, ground } = use(world);
  const [x, y] = [p.x + 5, p.y + 6];
  const top = ground.height(map, x, y) ?? 0;
  // A walled race: level with the wheel above it, and two lower below.
  for (let j = y - 2; j <= y + 2; j++) for (const i of [x - 1, x, x + 1]) ground.setHeight(map, i, j, i !== x || Math.abs(j - y) === 2 ? top + 5 : j > y ? top - 2 : top);
  for (let n = 0; n < 10; n++) {
    water.setPails(map, x, y - 1, 0);
    water.setPails(map, x, y, 16);
    water.setPails(map, x, y + 1, 0);
    await world.advance({ ticks: 40 });
  }
}
