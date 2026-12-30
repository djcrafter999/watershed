import type { Bot } from '@flagstone-engine/bots';
import type { EntityId } from '@flagstone-engine/schema';
import { PlayerControlled } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { whenText } from '../modules/away/client.ts';
import { AwayEvent } from '../modules/away/shared.ts';
import { Gauge } from '../modules/works/shared.ts';
import { give, idOf, onSlope, slope } from './support/game.ts';

const no = (code: string) => ({ ok: false, code });
const OK = { ok: true };
const X = 30;
const Y = 60;
const use = (world: TestWorld) => {
  const m = world.server.modules;
  return { works: m.use('works'), water: m.use('water'), ground: m.use('ground'), clock: m.use('valleyclock'), away: m.use('away') };
};
async function gauge(world: TestWorld) {
  const alice = await world.bot('alice');
  await world.advance({ ticks: 2 });
  const map = slope(world);
  const { ground } = use(world);
  for (let y = Y - 1; y <= Y + 1; y++) for (let x = X - 1; x <= X + 1; x++) expect(ground.setHeight(map, x, y, x === X && y === Y ? 12 : 18)).toBe(true);
  give(world, alice, { staff_gauge: 1 });
  world.command(`teleport alice ${X} ${Y}`);
  await world.advance({ ticks: 2 });
  expect(await alice.intent('works:place', { x: X, y: Y, kit: 'watershed:staff_gauge' })).toEqual(OK);
  const id = use(world).works.at(map, X, Y) as EntityId;
  const character = map.entities.get(idOf(alice), PlayerControlled)?.characterId ?? '';
  const pour = async (pails: number): Promise<void> => {
    use(world).water.setPails(slope(world), X, Y, pails);
    await world.advance({ ticks: 40 });
  };
  await pour(10);
  return { alice, map, id, character, pour };
}
const lists = (bot: Bot) => bot.events().filter((e) => e.name === AwayEvent.name).map((e) => e.data as { entries: { hours: number; text: string }[]; fresh: number; live: boolean });

scenario('a flood while the owner is away is one new entry at the next login, with its day and watch', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, map, id, character, pour } = await gauge(world);
  const marks = (high: number | null, low: number | null) => alice.intent('works:marks', { entity: id, high, low });
  expect(await marks(10, 20)).toEqual(no('marks_crossed'));
  expect((await marks(0, null)).ok).toBe(false);
  expect(await marks(24, 4)).toEqual(OK);
  expect(map.entities.get(id, Gauge)).toEqual({ high: 24, low: 4 });
  await world.advance({ seconds: 12 });
  await alice.close();
  use(world).clock.pass(24 * 2 + 7);
  await world.advance({ ticks: 41 });
  await pour(10);
  await pour(30);
  expect(use(world).away.list(character)).toHaveLength(1);
  world.restart();
  const back = await world.bot('alice');
  await world.advance({ seconds: 1 });
  const got = lists(back).at(-1);
  expect(got).toMatchObject({ fresh: 1, live: false });
  expect(got?.entries).toEqual([{ hours: 55, text: `The water at your staff gauge at ${X}, ${Y} rose to its high mark, 24 pails.` }]);
  expect(whenText(got?.entries[0]?.hours ?? 0)).toBe('Spring day 3, watch 2');
  // Seen once: the next login shows it as old.
  expect(await back.intent('away:seen', {})).toEqual(OK);
  await back.close();
  const later = await world.bot('alice');
  await world.advance({ seconds: 1 });
  expect(lists(later).at(-1)).toMatchObject({ fresh: 0, entries: [{ hours: 55 }] });
});

scenario('water bobbing over a mark ten times in a day makes one entry, and another the next day', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, id, character, pour } = await gauge(world);
  expect(await alice.intent('works:marks', { entity: id, high: 24, low: 14 })).toEqual(OK);
  const told = () => use(world).away.list(character).map((e) => (e.text.includes('high') ? 'high' : 'low'));
  for (let n = 0; n < 10; n++) {
    await pour(30);
    await pour(18);
  }
  expect(told()).toEqual(['high']);
  await pour(12);
  expect(told()).toEqual(['high', 'low']);
  // Alice plays: she is told at once.
  expect(lists(alice).filter((l) => l.live)).toHaveLength(2);
  use(world).clock.pass(24);
  await world.advance({ ticks: 41 });
  await pour(30);
  expect(told()).toEqual(['high', 'low', 'high']);
});

scenario('the list keeps the newest 40', async (t) => {
  const world = await t.startGame(await onSlope());
  const { away } = use(world);
  for (let n = 0; n < 45; n++) away.report('char:none', `entry ${n}`);
  expect(away.list('char:none').map((e) => e.text)).toEqual(Array.from({ length: 40 }, (_, n) => `entry ${n + 5}`));
});

scenario("nobody changes another's works through any window", async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, map, id } = await gauge(world);
  const bob = await world.bot('bob');
  world.command(`teleport bob ${X + 1} ${Y}`);
  await world.advance({ ticks: 2 });
  for (const [intent, data] of [
    ['takeUp', {}],
    ['schedule', { open: [true, true, true, true] }],
    ['gear', { gear: 'watershed:millstones' }],
    ['load', { load: 'watershed:barley', count: 1 }],
    ['unload', { what: 'products' }],
    ['stock', { count: 1 }],
    ['net', {}],
    ['takeEels', {}],
    ['marks', { high: 20, low: null }],
  ] as const)
    expect(await bob.intent(`works:${intent}`, { entity: id, ...data }), intent).toEqual(no('not_your_works'));
  // Nor does the owner do with a works what it is not made for.
  for (const [intent, data, code] of [['schedule', { open: [true, true, true, true] }, 'no_gate'], ['gear', { gear: null }, 'no_wheel'], ['net', {}, 'no_pond'], ['takeEels', {}, 'no_eels']] as const)
    expect(await alice.intent(`works:${intent}`, { entity: id, ...data }), intent).toEqual(no(code));
  expect(map.entities.get(id, Gauge)).toEqual({ high: null, low: null });
});
