import type { Bot } from '@flagstone-engine/bots';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { leftText } from '../modules/board/client.ts';
import { AwayEvent } from '../modules/away/shared.ts';
import { plots } from '../tools/wend.ts';
import { give, idOf, openGame, sounds, startMap } from './support/game.ts';

const no = (code: string) => ({ ok: false, code });
const OK = { ok: true };
const homes = plots() as readonly { x: number; y: number }[];
/** Common land by the mill, dry and level. */
const X = 250;
const Y = 200;
const DAY = 24;

const use = (world: TestWorld) => {
  const m = world.server.modules;
  return { map: startMap(world), board: m.use('board'), flags: m.use('flags'), ground: m.use('ground'), clock: m.use('valleyclock'), away: m.use('away'), tenancy: m.use('tenancy'), inventory: m.use('inventory') };
};
const go = async (world: TestWorld, bot: string, x: number, y: number): Promise<void> => {
  world.command(`teleport ${bot} ${x} ${y}`);
  await world.advance({ ticks: 2 });
};
/** A tenant with a spade, on the tenancy with this number, then on the common land. */
async function tenant(world: TestWorld, name: string, home: number): Promise<Bot> {
  const bot = await world.bot(name);
  use(world).flags.set(idOf(bot), 'watershed:lessons_done', 2);
  give(world, bot, { spade: 1, hand_barrow: 1 });
  const p = homes[home] as { x: number; y: number };
  await go(world, name, p.x + 5, p.y + 5);
  expect(world.command(`tenancy:claim ${name}`).ok).toBe(true);
  await go(world, name, X, Y);
  return bot;
}
const work = async (world: TestWorld, bot: Bot, what: string, x: number, y: number) => {
  const r = await bot.intent(what, { x, y });
  await world.advance({ ticks: 31 });
  return r;
};
const pass = async (world: TestWorld, hours: number): Promise<void> => {
  use(world).clock.pass(hours);
  await world.advance({ ticks: 2 });
};
const character = (world: TestWorld, name: string): string => use(world).away.characterOf(name) ?? '';
const list = (world: TestWorld, name: string): string[] => use(world).away.list(character(world, name)).map((e) => e.text);
/** Digs as if this character had: for ground worked in quantity. */
const worked = (world: TestWorld, name: string, x: number, y: number, by: number): void => {
  const { ground, map } = use(world);
  expect(ground.setHeight(map, x, y, (ground.height(map, x, y) ?? 0) + by, name)).toBe(true);
};
const change = (world: TestWorld, x: number, y: number): number => {
  const { ground, map } = use(world);
  const f = ground.field(map);
  return (ground.height(map, x, y) ?? 0) - (f?.original[y * f.width + x] ?? 0);
};

scenario('a notice is for worked common land and for tenants, and its maker is told at once or at the next login', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await tenant(world, 'alice', 0);
  const bob = await tenant(world, 'bob', 1);
  const stranger = await world.bot('carol');
  const { board, flags } = use(world);
  expect(await work(world, bob, 'ground:dig', X + 1, Y)).toEqual(OK);
  await go(world, 'carol', X, Y);
  const pin = (bot: Bot, x: number, y: number) => bot.intent('board:pin', { x, y });
  expect(await pin(stranger, X + 1, Y)).toEqual(no('no_tenancy'));
  expect(await pin(bob, X + 1, Y)).toEqual(no('your_own_work'));
  expect(await pin(alice, X, Y + 1)).toEqual(no('not_worked'));
  expect(await pin(alice, X + 2, Y)).toEqual(no('too_far'));
  expect((await alice.intent('board:pin', { x: 'here' })).ok).toBe(false);
  // Work on a tenancy is its holder's own business.
  const home = homes[1] as { x: number; y: number };
  await go(world, 'bob', home.x + 5, home.y + 5);
  expect(await work(world, bob, 'ground:dig', home.x + 5, home.y + 5)).toEqual(OK);
  await go(world, 'alice', home.x + 5, home.y + 4);
  expect(await pin(alice, home.x + 5, home.y + 5)).toEqual(no('not_common'));
  await go(world, 'alice', X, Y);

  expect(await pin(alice, X + 1, Y)).toEqual(OK);
  await world.advance({ ticks: 2 });
  const lists = bob.events().filter((e) => e.name === AwayEvent.name).map((e) => e.data as { live: boolean; fresh: number; entries: { text: string }[] });
  expect(lists.at(-1)).toMatchObject({ live: true });
  expect(lists.at(-1)?.entries.at(-1)?.text).toContain("is said to spoil alice's land. You have 6 days");
  expect(flags.get(idOf(bob), 'watershed:notice_against')).toBe(1);

  // An offline maker finds it at login.
  await bob.intent('away:seen', {});
  await world.advance({ seconds: 12 });
  await bob.close();
  const dave = await tenant(world, 'dave', 2);
  expect(await pin(dave, X + 1, Y)).toEqual(OK);
  world.restart();
  const back = await world.bot('bob');
  await world.advance({ ticks: 4 });
  const got = back.events().filter((e) => e.name === AwayEvent.name).at(-1)?.data as { live: boolean; fresh: number; entries: { text: string }[] };
  expect(got).toMatchObject({ live: false, fresh: 1 });
  expect(got.entries.at(-1)?.text).toContain("dave's land");
  expect(use(world).flags.get(idOf(back), 'watershed:notice_against')).toBe(2);
  expect(use(world).board.notices()).toHaveLength(2);
  expect(board.config.maxAgainst).toBe(3);
});

scenario('the maker answers by changing work of theirs within 6 tiles, not 7, and not with a new hole', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await tenant(world, 'alice', 0);
  const bob = await tenant(world, 'bob', 1);
  for (const x of [X + 1, X + 6, X + 8]) worked(world, 'bob', x, Y, -1);
  const open = () => use(world).board.notices().length;
  expect(await alice.intent('board:pin', { x: X + 1, y: Y })).toEqual(OK);
  await go(world, 'bob', X + 7, Y);
  expect(await work(world, bob, 'ground:dig', X + 8, Y)).toEqual(OK);
  expect(await work(world, bob, 'ground:dig', X + 6, Y + 1)).toEqual(OK);
  expect(open()).toBe(1);
  expect(await work(world, bob, 'ground:dig', X + 6, Y)).toEqual(OK);
  expect(open()).toBe(0);
  expect(use(world).flags.get(idOf(bob), 'watershed:notice_against')).toBe(0);
  expect(list(world, 'alice').at(-1)).toContain('Your notice is answered');
});

scenario('a notice closes when both sign it off, at the board', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await tenant(world, 'alice', 0);
  const bob = await tenant(world, 'bob', 1);
  worked(world, 'bob', X + 1, Y, -1);
  expect(await alice.intent('board:pin', { x: X + 1, y: Y })).toEqual(OK);
  const notice = use(world).board.notices()[0]?.id ?? 0;
  const sign = (bot: Bot) => bot.intent('board:sign', { notice });
  expect(await sign(alice)).toEqual(no('not_at_board'));
  for (const name of ['alice', 'bob']) await go(world, name, 260, 199);
  const carol = await world.bot('carol');
  expect(await sign(carol)).toEqual(no('not_your_notice'));
  expect(await sign(alice)).toEqual(OK);
  expect(await sign(alice)).toEqual(no('signed_already'));
  expect(use(world).board.notices()).toHaveLength(1);
  expect(await sign(bob)).toEqual(OK);
  // One pin for the notice and one for each that signed; who may not sign hears none.
  expect([alice, bob, carol].map((b) => sounds(b).filter((s) => s === 'watershed:snd_notice_pin').length)).toEqual([2, 1, 0]);
  expect(use(world).board.notices()).toEqual([]);
  expect(await sign(bob)).toEqual(no('no_notice'));
  await pass(world, 7 * DAY);
  expect(use(world).board.writs()).toEqual([]);
});

scenario('an unanswered notice is a writ: 24 tiles of that hand, at no wind, never past the original, for 6 days', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await tenant(world, 'alice', 0);
  const bob = await tenant(world, 'bob', 1);
  await go(world, 'bob', X, Y + 20);
  // Twenty-six tiles of bob's, two spits up; one of carol's.
  const tiles = Array.from({ length: 26 }, (_, n) => ({ x: X - 3 + (n % 7), y: Y + ([1, 4, 5, 3][Math.floor(n / 7)] ?? 0) }));
  for (const { x, y } of tiles) worked(world, 'bob', x, y, n1(x, y));
  worked(world, 'carol', X, Y - 1, 1);
  worked(world, 'bob', X + 9, Y + 2, 1);
  await go(world, 'alice', X, Y + 2);
  expect(await alice.intent('board:pin', { x: X, y: Y + 1 })).toEqual(OK);
  const restore = (x: number, y: number) => work(world, alice, 'board:restore', x, y);
  expect(await restore(X, Y + 1)).toEqual(no('no_writ'));
  await pass(world, 6 * DAY - 1);
  expect(use(world).board.writs()).toEqual([]);
  await pass(world, 1);
  const { flags, tenancy } = use(world);
  expect(use(world).board.writs()).toHaveLength(1);
  expect(use(world).board.notices()).toEqual([]);
  expect(flags.is(idOf(alice), 'watershed:writ_held')).toBe(true);
  expect(list(world, 'alice').at(-1)).toContain('You have a writ');
  expect(list(world, 'bob').at(-1)).toContain('unanswered');

  // Out of wind: only the writ's work is free.
  flags.set(idOf(alice), 'watershed:wind', 0);
  flags.set(idOf(alice), 'watershed:wind_stamp', Math.floor(use(world).clock.now() / 240_000) + 1);
  expect(await work(world, alice, 'ground:dig', X, Y + 1)).toEqual(no('no_wind'));
  const empty = () => use(world).inventory.take(idOf(alice), 'watershed:earth', use(world).inventory.count(idOf(alice), 'watershed:earth'));
  // The first tile is two spits up: two moves, and one tile of the 24.
  expect(change(world, X, Y + 1)).toBe(2);
  expect(await restore(X, Y + 1)).toEqual(OK);
  expect(change(world, X, Y + 1)).toBe(1);
  expect(await restore(X, Y + 1)).toEqual(OK);
  expect(change(world, X, Y + 1)).toBe(0);
  expect(await restore(X, Y + 1)).toEqual(no('not_worked'));
  expect(use(world).inventory.count(idOf(alice), 'watershed:earth')).toBe(2);
  expect(use(world).board.writs()[0]?.tiles).toHaveLength(1);
  await go(world, 'alice', X, Y);
  expect(await restore(X, Y - 1)).toEqual(no('not_their_work'));
  await go(world, 'alice', X + 8, Y + 2);
  expect(await restore(X + 9, Y + 2)).toEqual(no('no_writ'));
  const rest = tiles.filter((at) => at.x !== X || at.y !== Y + 1);
  for (const [n, { x, y }] of rest.entries()) {
    empty();
    await go(world, 'alice', x, y);
    expect(await restore(x, y)).toEqual(n < 23 ? OK : no('writ_spent'));
    expect(change(world, x, y)).toBe(n < 23 ? 0 : 1);
  }
  expect(tenancy.wind(idOf(alice))).toBeLessThanOrEqual(1);

  // No second complaint against bob until 12 days after the writ ran out, which it does in 6.
  await go(world, 'alice', X + 2, Y + 3);
  expect(await alice.intent('board:pin', { x: X + 1, y: Y + 3 })).toEqual(no('writ_rests'));
  await pass(world, 6 * DAY);
  expect(use(world).board.writs()).toEqual([]);
  expect(use(world).flags.is(idOf(alice), 'watershed:writ_held')).toBe(false);
  expect(await restore(X + 1, Y + 3)).toEqual(no('no_writ'));
  expect(await alice.intent('board:pin', { x: X + 1, y: Y + 3 })).toEqual(no('writ_rests'));
  await pass(world, 12 * DAY);
  expect(await alice.intent('board:pin', { x: X + 1, y: Y + 3 })).toEqual(OK);
  /** The named tile is two spits up, the others one. */
  function n1(x: number, y: number): number {
    return x === X && y === Y + 1 ? 2 : 1;
  }
}, 60_000);

scenario('one open notice for each complainant, and three against one character', async (t) => {
  const world = await t.startGame(await openGame());
  const bots: Bot[] = [];
  for (const [n, name] of ['alice', 'carol', 'dave', 'erin'].entries()) bots.push(await tenant(world, name, n));
  await tenant(world, 'bob', 5);
  await tenant(world, 'frank', 6);
  worked(world, 'bob', X + 1, Y, -1);
  worked(world, 'frank', X, Y + 1, -1);
  const pin = (n: number, x = X + 1, y = Y) => (bots[n] as Bot).intent('board:pin', { x, y });
  for (const n of [0, 1, 2]) expect(await pin(n)).toEqual(OK);
  expect(await pin(0, X, Y + 1)).toEqual(no('one_notice'));
  expect(await pin(3)).toEqual(no('enough_notices'));
  expect(await pin(3, X, Y + 1)).toEqual(OK);
});

scenario('a tenant hears of the first ripe and the first dead plant of a crop, once a day', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await tenant(world, 'alice', 0);
  give(world, alice, { barley_seed: 4 });
  const home = homes[0] as { x: number; y: number };
  await go(world, 'alice', home.x + 5, home.y + 5);
  const plant = (x: number, y: number) => alice.intent('crops:plant', { x, y, seed: 'watershed:barley_seed' });
  expect(await plant(home.x + 5, home.y + 5)).toEqual(OK);
  expect(await plant(home.x + 4, home.y + 5)).toEqual(OK);
  const wet = () => world.server.modules.use('water').setPails(startMap(world), home.x + 5, home.y + 7, 16);
  wet();
  expect(world.command('crops:hours 80').ok).toBe(true);
  const said = () => list(world, 'alice').filter((s) => s.includes('barley'));
  expect(said()).toHaveLength(1);
  expect(world.command('crops:hours 300').ok).toBe(true);
  expect(said().at(-1)).toContain('You are losing your barley');
  expect(said()).toHaveLength(2);
  expect([leftText(60, 0), leftText(24, 0), leftText(25, 2), leftText(1, 5)]).toEqual(['2 days left', '1 day left', '23 hours left', '0 hours left']);
});
