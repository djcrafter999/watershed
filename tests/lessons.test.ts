import type { Bot } from '@flagstone-engine/bots';
import { QuestLog } from '@flagstone-engine/quests/shared';
import { Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { HOLLOW, LESSON, plots, POND } from '../tools/wend.ts';
import { give, idOf, openGame, startMap } from './support/game.ts';
import { type Reading, readingText } from '../modules/survey/shared.ts';

const use = (world: TestWorld) => {
  const m = world.server.modules;
  return {
    map: startMap(world),
    flags: m.use('flags'),
    inventory: m.use('inventory'),
    quests: m.use('quests'),
    ground: m.use('ground'),
    water: m.use('water'),
    clock: m.use('valleyclock'),
    dialogue: m.use('dialogue'),
    npc: m.use('npc'),
  };
};
const go = async (world: TestWorld, x: number, y: number): Promise<void> => {
  world.command(`teleport alice ${x} ${y}`);
  await world.advance({ ticks: 4 });
};
const work = async (world: TestWorld, bot: Bot, what: 'dig' | 'tip', x: number, y: number): Promise<void> => {
  expect(await bot.intent(`ground:${what}`, { x, y })).toEqual({ ok: true });
  await world.advance({ ticks: 31 });
};
async function talk(world: TestWorld, bot: Bot, id: string): Promise<void> {
  const { npc, map } = use(world);
  const who = npc.list(map).find((e) => npc.npcOf(e) === `watershed:${id}`);
  const at = who === undefined ? undefined : map.entities.get(who, Position);
  if (who === undefined || at === undefined) throw new Error(`${id} is not there`);
  await go(world, at.x + 1, at.y);
  expect(await bot.intent('dialogue:talk', { entity: who })).toEqual({ ok: true });
}
/** The answers on show. */
const answers = (world: TestWorld, bot: Bot): readonly string[] =>
  (use(world).dialogue.current(idOf(bot))?.choices ?? []).map((c) => (typeof c === 'string' ? c : JSON.stringify(c)));
async function answer(world: TestWorld, bot: Bot, text: string): Promise<void> {
  const choice = answers(world, bot).findIndex((c) => c.includes(text));
  expect(choice, `"${text}" among ${answers(world, bot).join(' / ')}`).toBeGreaterThanOrEqual(0);
  expect(await bot.intent('dialogue:choose', { choice })).toEqual({ ok: true });
}

scenario('a new character does the three lessons in order, with nothing but what the miller hands over', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  await world.advance({ seconds: 2 });
  const { flags, inventory, quests, water, map } = use(world);
  const id = idOf(alice);
  const bag = (item: string) => inventory.count(id, `watershed:${item}`);
  const lessons = () => flags.get(id, 'watershed:lessons_done');

  // Lesson one: a ditch from the brook to the hollow.
  await talk(world, alice, 'miller_quern');
  await answer(world, alice, 'Teach me');
  await answer(world, alice, 'Give me the spade');
  expect(bag('spade')).toBe(1);
  expect(quests.canStart(id, 'watershed:lesson_bank').ok).toBe(false);
  await go(world, HOLLOW.x + 2, HOLLOW.y + 1);
  await world.advance({ seconds: 2 });
  await world.advance({ seconds: 30 });
  expect(quests.state(id, 'watershed:lesson_level')).toBe('active');
  await work(world, alice, 'dig', HOLLOW.x + 1, HOLLOW.y);
  await work(world, alice, 'dig', HOLLOW.x + 2, HOLLOW.y);
  await work(world, alice, 'tip', HOLLOW.x + 2, HOLLOW.y + 2);
  await work(world, alice, 'dig', HOLLOW.x + 3, HOLLOW.y);
  await world.advance({ seconds: 240 });
  expect(water.pails(map, HOLLOW.x, HOLLOW.y)).toBeGreaterThanOrEqual(6);
  expect(quests.state(id, 'watershed:lesson_level')).toBe('ready');
  const coin = inventory.currency(id);
  await talk(world, alice, 'miller_quern');
  await answer(world, alice, 'About the lessons');
  await answer(world, alice, 'What next');
  expect(lessons()).toBe(1);
  expect(inventory.currency(id)).toBe(coin + 5);

  // Lesson two: a dam across the brook and a bank on each side.
  await answer(world, alice, 'Give me the barrow');
  expect(bag('hand_barrow')).toBe(1);
  await go(world, POND.x + 6, POND.y);
  while (bag('earth') < 6) await work(world, alice, 'dig', POND.x + 5 + (bag('earth') % 3), POND.y + 1);
  await go(world, POND.x, POND.y);
  for (const [dx, dy] of [[0, -1], [0, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] as const) await work(world, alice, 'tip', POND.x + dx, POND.y + dy);
  await world.advance({ seconds: 300 });
  expect(water.pails(map, POND.x, POND.y)).toBeGreaterThanOrEqual(12);
  await talk(world, alice, 'miller_quern');
  await answer(world, alice, 'About the lessons');
  await answer(world, alice, 'What next');
  expect(lessons()).toBe(2);
  expect(bag('osier_setts')).toBe(6);
  expect(flags.is(id, 'watershed:knows_osier')).toBe(true);

  // Lesson three: a tenancy, and four crops of two kinds where they like it.
  await answer(world, alice, 'find some land');
  const home = plots()[0] ?? { x: 0, y: 0 };
  await go(world, home.x + 5, home.y + 5);
  expect(await alice.intent('building:claim', {})).toEqual({ ok: true });
  await world.advance({ ticks: 4 });
  await talk(world, alice, 'seedwife_marle');
  expect([bag('barley_seed'), bag('turnip_seed')]).toEqual([8, 8]);
  await alice.intent('dialogue:close', {});
  await go(world, home.x + 5, home.y + 5);
  water.setPails(map, home.x + 5, home.y + 5, 1);
  const plant = async (seed: string, dx: number, dy: number) =>
    expect(await alice.intent('crops:plant', { x: home.x + 5 + dx, y: home.y + 5 + dy, seed: `watershed:${seed}` })).toEqual({ ok: true });
  // Turnips two tiles from the water, barley four.
  await go(world, home.x + 8, home.y + 5);
  await plant('turnip_seed', 2, 0);
  await plant('barley_seed', 4, -1);
  await plant('barley_seed', 4, 1);
  await world.advance({ seconds: 2 });
  expect(quests.state(id, 'watershed:lesson_wet_dry')).toBe('active');
  await plant('turnip_seed', 2, 1);
  await world.advance({ seconds: 2 });
  expect(quests.state(id, 'watershed:lesson_wet_dry')).toBe('ready');
  await talk(world, alice, 'miller_quern');
  await answer(world, alice, 'About the lessons');
  await answer(world, alice, 'take it');
  expect(lessons()).toBe(3);
}, 120_000);

scenario('lesson two is not offered and cannot start before lesson one is done', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  await world.advance({ seconds: 2 });
  const { quests } = use(world);
  expect(quests.start(idOf(alice), 'watershed:lesson_bank').ok).toBe(false);
  await talk(world, alice, 'miller_quern');
  await answer(world, alice, 'Teach me');
  expect(answers(world, alice).join()).toContain('Give me the spade');
  expect(answers(world, alice).join()).not.toContain('barrow');
});

scenario('a dug-up Lesson Ground is original again after the day turns, but not while a player stands on it', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  await world.advance({ seconds: 2 });
  const { ground, water, clock, inventory, map } = use(world);
  const at = { x: LESSON.x + 3, y: LESSON.y + 3 };
  const height = () => ground.height(map, at.x, at.y);
  const before = height() ?? 0;
  const pond = water.pails(map, POND.x, POND.y);
  give(world, alice, { spade: 1 });
  await go(world, at.x, at.y);
  await work(world, alice, 'dig', at.x, at.y);
  water.setPails(map, at.x, at.y, 40);
  expect(height()).toBe(before - 1);
  expect(inventory.count(idOf(alice), 'watershed:earth')).toBe(1);
  clock.pass(24);
  await world.advance({ seconds: 3 });
  expect(height()).toBe(before - 1);
  await go(world, 262, 200);
  await world.advance({ seconds: 2 });
  expect(height()).toBe(before);
  expect(ground.look(map, at.x, at.y)).toBeNull();
  expect(water.pails(map, at.x, at.y)).toBe(0);
  expect(Math.abs(water.pails(map, POND.x, POND.y) - pond)).toBeLessThanOrEqual(3);
  // Once a day: a second visit the same day is left as it is.
  await go(world, at.x, at.y);
  await work(world, alice, 'dig', at.x, at.y);
  await go(world, 262, 200);
  await world.advance({ seconds: 3 });
  expect(height()).toBe(before - 1);
});

scenario('lessons four and five: a sluice with a schedule, a gauge with marks, and 40 coin back on the first wheel kit', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  await world.advance({ seconds: 2 });
  const { flags, inventory, quests, water, map } = use(world);
  const id = idOf(alice);
  const bag = (item: string) => inventory.count(id, `watershed:${item}`);
  map.entities.set(id, QuestLog, { active: {}, done: { 'watershed:lesson_level': 1, 'watershed:lesson_bank': 1, 'watershed:lesson_wet_dry': 1 } });
  flags.set(id, 'watershed:lessons_done', 3);
  const lessons = async () => {
    await talk(world, alice, 'miller_quern');
    if (answers(world, alice).join().includes('Teach me')) await answer(world, alice, 'Teach me');
    else await answer(world, alice, 'About the lessons');
  };

  // Lesson four.
  await lessons();
  await answer(world, alice, 'Give me the sluice');
  expect(bag('sluice_kit')).toBe(1);
  // One that is lost is given again, once a day.
  inventory.take(id, 'watershed:sluice_kit', 1);
  await lessons();
  await answer(world, alice, 'I have no sluice');
  expect(bag('sluice_kit')).toBe(0);
  use(world).clock.pass(24);
  await world.advance({ ticks: 2 });
  await lessons();
  await answer(world, alice, 'I have no sluice');
  expect(bag('sluice_kit')).toBe(1);
  await go(world, 250, 208);
  expect(await alice.intent('works:place', { x: 250, y: 209, kit: 'watershed:sluice_kit' })).toEqual({ ok: true });
  const works = world.server.modules.use('works');
  const sluice = works.at(map, 250, 209);
  expect(await alice.intent('works:schedule', { entity: sluice, open: [true, false, true, true] })).toEqual({ ok: true });
  await world.advance({ seconds: 2 });
  expect(quests.state(id, 'watershed:lesson_gate')).toBe('active');
  water.setPails(map, 250, 209, 40);
  await world.advance({ seconds: 3 });
  expect(quests.state(id, 'watershed:lesson_gate')).toBe('ready');
  await lessons();
  await answer(world, alice, 'What next');
  expect(flags.get(id, 'watershed:lessons_done')).toBe(4);
  expect([bag('cress_slips'), bag('rice_seed')]).toEqual([6, 6]);
  const { stallFor } = await import('../modules/mill/shared.ts');
  const stall = JSON.stringify(world.project.content.get('shops')?.get(stallFor((crop) => flags.is(id, `watershed:knows_${crop}`)))?.value);
  for (const seed of ['cress_slips', 'rice_seed']) expect(stall).toContain(seed);

  // Lesson five.
  await answer(world, alice, 'Give me the gauge');
  expect(bag('staff_gauge')).toBe(1);
  await go(world, 250, 208);
  expect(await alice.intent('works:place', { x: 249, y: 208, kit: 'watershed:staff_gauge' })).toEqual({ ok: true });
  expect(await alice.intent('works:marks', { entity: works.at(map, 249, 208), high: 20, low: 4 })).toEqual({ ok: true });
  await world.advance({ seconds: 2 });
  give(world, alice, { survey_staff: 1, spade: 1 });
  // Her own work does not count, nor does ground nobody worked. The miller's leat does.
  await work(world, alice, 'dig', 251, 208);
  const said = () => alice.events().filter((e) => e.name === 'survey:reading').map((e) => readingText(e.data as Reading)).at(-1);
  const read = async (x: number, y: number) => {
    await go(world, x, y);
    expect(await alice.intent('survey:read', { x, y })).toEqual({ ok: true });
  };
  await read(251, 208);
  await read(255, 208);
  expect(said()).toContain('Nobody has worked it.');
  await talk(world, alice, 'miller_quern');
  expect(quests.state(id, 'watershed:lesson_neighbour')).toBe('active');
  await read(260, 191);
  expect(said()).toContain("The miller's leat, dug before your time.");
  expect(quests.state(id, 'watershed:lesson_neighbour')).toBe('active');
  await talk(world, alice, 'miller_quern');
  await answer(world, alice, 'Show me the board');
  expect(alice.events().some((e) => e.name === 'board:opened')).toBe(true);
  const coin = inventory.currency(id);
  await lessons();
  await answer(world, alice, 'Thank you');
  expect(flags.get(id, 'watershed:lessons_done')).toBe(5);
  expect(inventory.currency(id)).toBe(coin + 15);

  // The shop is open now, and the first wheel kit costs 80 in the end.
  inventory.addCurrency(id, 300);
  await talk(world, alice, 'miller_quern');
  await answer(world, alice, 'hold water with');
  const buy = async () => {
    const before = inventory.currency(id);
    expect(await alice.intent('shops:buy', { index: 2, count: 1 })).toMatchObject({ ok: true });
    await world.advance({ ticks: 2 });
    return before - inventory.currency(id);
  };
  expect(await buy()).toBe(80);
  expect(bag('wheel_kit')).toBe(1);
  expect(await buy()).toBe(120);
}, 60_000);
