import type { Bot } from '@flagstone-engine/bots';
import type { Project } from '@flagstone-engine/schema';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { LESSON, plots, QUARRY } from '../tools/wend.ts';
import { give, idOf, openGame, startMap } from './support/game.ts';

const [home, next] = plots() as unknown as [{ x: number; y: number }, { x: number; y: number }];
const inside = (p: { x: number; y: number }) => ({ x: p.x + 5, y: p.y + 5 });
/** Common land by the mill. */
const COMMON = { x: 250, y: 200 };

const parts = (world: TestWorld) => ({
  map: startMap(world),
  flags: world.server.modules.use('flags'),
  tenancy: world.server.modules.use('tenancy'),
  clock: world.server.modules.use('valleyclock'),
});
async function player(world: TestWorld, name: string, at: { x: number; y: number }, lessons = 2): Promise<Bot> {
  const bot = await world.bot(name);
  parts(world).flags.set(idOf(bot), 'watershed:lessons_done', lessons);
  give(world, bot, { spade: 1, hand_barrow: 1 });
  await go(world, name, at);
  return bot;
}
async function go(world: TestWorld, name: string, { x, y }: { x: number; y: number }): Promise<void> {
  world.command(`teleport ${name} ${x} ${y}`);
  await world.advance({ ticks: 8 });
}
const work = async (world: TestWorld, bot: Bot, what: 'dig' | 'tip', at: { x: number; y: number }) => {
  const r = await bot.intent(`ground:${what}`, { x: at.x, y: at.y });
  await world.advance({ ticks: 31 });
  return r;
};
const claim = async (world: TestWorld, bot: Bot) => {
  const r = await bot.intent('building:claim', {});
  await world.advance({ ticks: 2 });
  return r;
};
const no = (code: string) => ({ ok: false, code });

scenario('a tenancy is claimed after lesson two and not before, and only one', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await player(world, 'alice', inside(home), 1);
  const { flags, tenancy, map } = parts(world);
  const held = () => flags.is(idOf(alice), 'watershed:tenancy_held');
  expect(await claim(world, alice)).toEqual(no('no_lessons'));
  expect(held()).toBe(false);
  flags.set(idOf(alice), 'watershed:lessons_done', 2);
  expect(await claim(world, alice)).toEqual({ ok: true });
  expect(held()).toBe(true);
  const plot = tenancy.heldBy(map, idOf(alice)) as string;
  expect(tenancy.lastVisit(map, plot)).toBe(0);
  await go(world, 'alice', inside(next));
  expect(await claim(world, alice)).toEqual(no('too_many_plots'));
  // The day of each visit is noted when the holder comes back.
  parts(world).clock.pass(24 * 3);
  await world.advance({ seconds: 12 });
  world.restart();
  const again = await world.bot('alice');
  await world.advance({ ticks: 3 });
  const after = parts(world);
  expect(after.tenancy.heldBy(after.map, idOf(again))).toBe(plot);
  expect(after.tenancy.lastVisit(after.map, plot)).toBe(3);
  // Given up, the flag goes.
  await go(world, 'alice', inside(home));
  expect(await again.intent('building:abandon', {})).toEqual({ ok: true });
  await world.advance({ ticks: 2 });
  expect(after.flags.is(idOf(again), 'watershed:tenancy_held')).toBe(false);
});

scenario("nobody digs on another's tenancy until its holder allows them", async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await player(world, 'alice', inside(home));
  expect(await claim(world, alice)).toEqual({ ok: true });
  const bob = await player(world, 'bob', { x: home.x + 7, y: home.y + 5 });
  const at = { x: home.x + 8, y: home.y + 5 };
  expect(await work(world, bob, 'dig', at)).toEqual(no('not_yours'));
  expect(await alice.intent('building:allow', { name: 'bob', allow: true })).toEqual({ ok: true });
  await world.advance({ ticks: 8 });
  expect(await work(world, bob, 'dig', at)).toEqual({ ok: true });
  // From just outside the plot too.
  await go(world, 'bob', { x: home.x - 1, y: home.y + 5 });
  expect(await work(world, bob, 'dig', { x: home.x, y: home.y + 5 })).toEqual({ ok: true });
  expect(await alice.intent('building:allow', { name: 'bob', allow: false })).toEqual({ ok: true });
  await go(world, 'bob', { x: home.x + 7, y: home.y + 5 });
  expect(await work(world, bob, 'dig', at)).toEqual(no('not_yours'));
  expect(await work(world, alice, 'dig', { x: home.x + 4, y: home.y + 5 })).toEqual({ ok: true });
});

scenario('a new character digs on the Lesson Ground only, at no cost in wind, and on common land after lesson two', async (t) => {
  const world = await t.startGame(await openGame());
  const lesson = { x: LESSON.x + 3, y: LESSON.y + 3 };
  const alice = await player(world, 'alice', lesson, 0);
  const { flags, tenancy } = parts(world);
  expect(await work(world, alice, 'dig', lesson)).toEqual({ ok: true });
  expect(tenancy.wind(idOf(alice))).toBe(180);
  await go(world, 'alice', COMMON);
  expect(await work(world, alice, 'dig', COMMON)).toEqual(no('no_lessons'));
  flags.set(idOf(alice), 'watershed:lessons_done', 2);
  expect(await work(world, alice, 'dig', COMMON)).toEqual({ ok: true });
  expect(tenancy.wind(idOf(alice))).toBe(179);
});

scenario('60 digs and tips cost 60 wind, a valley day gives 60 back, and it never passes 180', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await player(world, 'alice', COMMON);
  const { tenancy, clock } = parts(world);
  const wind = () => tenancy.wind(idOf(alice));
  expect(wind()).toBe(180);
  for (let n = 0; n < 60; n++) expect(await work(world, alice, n % 2 === 0 ? 'dig' : 'tip', COMMON)).toEqual({ ok: true });
  const spent = wind();
  // 60 pieces of work take a minute and a half, in which at most 1 comes back.
  expect(spent).toBeGreaterThanOrEqual(120);
  expect(spent).toBeLessThanOrEqual(121);
  clock.pass(12);
  await world.advance({ ticks: 1 });
  expect(wind()).toBe(spent + 30);
  clock.pass(12);
  await world.advance({ ticks: 1 });
  expect(wind()).toBe(Math.min(180, spent + 60));
  clock.pass(48);
  await world.advance({ ticks: 1 });
  expect(wind()).toBe(180);
}, 60_000);

scenario('at no wind a dig is refused, stone costs 2, and turf costs none', async (t) => {
  const world = await t.startGame(await openGame());
  const rock = { x: QUARRY.x + 2, y: QUARRY.y + QUARRY.h };
  const alice = await player(world, 'alice', rock);
  const { flags, tenancy, clock } = parts(world);
  const set = (wind: number) => {
    flags.set(idOf(alice), 'watershed:wind', wind);
    flags.set(idOf(alice), 'watershed:wind_stamp', Math.floor(clock.now() / 240_000) + 1);
  };
  set(3);
  const stone = { x: rock.x, y: rock.y - 1 };
  expect(await work(world, alice, 'dig', stone)).toEqual({ ok: true });
  expect(tenancy.wind(idOf(alice))).toBe(1);
  expect(await work(world, alice, 'dig', stone)).toEqual(no('no_wind'));
  await go(world, 'alice', COMMON);
  give(world, alice, { earth: 1, turf: 1 });
  expect(await work(world, alice, 'tip', COMMON)).toEqual({ ok: true });
  expect(tenancy.wind(idOf(alice))).toBe(0);
  expect(await work(world, alice, 'dig', COMMON)).toEqual(no('no_wind'));
  expect(await alice.intent('ground:cover', { ...COMMON, with: 'turf' })).toEqual({ ok: true });
});

scenario('wind is right after two valley days away and after a restart', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await player(world, 'alice', COMMON);
  const { flags, clock } = parts(world);
  flags.set(idOf(alice), 'watershed:wind', 10);
  flags.set(idOf(alice), 'watershed:wind_stamp', Math.floor(clock.now() / 240_000) + 1);
  await world.advance({ seconds: 12 });
  world.restart();
  const back = await world.bot('alice');
  expect(parts(world).tenancy.wind(idOf(back))).toBe(10);
  back.close();
  parts(world).clock.pass(48);
  await world.advance({ seconds: 12 });
  const home = await world.bot('alice');
  expect(parts(world).tenancy.wind(idOf(home))).toBe(130);
});

/** The game with a free floor and a free post to build. */
async function withBuildables(): Promise<Project> {
  const project = await openGame();
  const post = { name: 'Post', object: { sprite: 'watershed:items', animation: 'idle', blocks: false, blocksSight: false }, cost: [{ item: 'watershed:withies', count: 1 }] };
  const floor = { name: 'Floor', tile: { tileset: 'watershed:hamlet', index: 1, layer: 'ground' }, cost: [{ item: 'watershed:stone', count: 1 }] };
  const all = [['watershed:post', post], ['watershed:floor', floor]] as const;
  project.content.set('buildables', new Map(all.map(([id, value]) => [id, { id, value, raw: value, file: '', path: '' }])));
  return project;
}
scenario('the 49th built tile and the 25th built object on a tenancy are refused and cost nothing', async (t) => {
  const world = await t.startGame(await withBuildables());
  const alice = await player(world, 'alice', { x: home.x + 4, y: home.y + 4 });
  expect(await claim(world, alice)).toEqual({ ok: true });
  give(world, alice, { stone: 49, withies: 25 });
  const count = (item: string) => world.server.modules.use('inventory').count(idOf(alice), `watershed:${item}`);
  const place = (buildable: string, n: number) =>
    alice.intent('building:place', { buildable: `watershed:${buildable}`, x: home.x + (n % 9), y: home.y + Math.floor(n / 9), floor: 0 });
  const free = Array.from({ length: 81 }, (_, n) => n).filter((n) => n !== 40); // not under Alice
  const answers = [];
  for (let n = 0; n < 48; n++) answers.push((await place('floor', free[n] as number)).ok);
  for (let n = 48; n < 72; n++) answers.push((await place('post', free[n] as number)).ok);
  expect(answers.every((ok) => ok)).toBe(true);
  expect(await place('floor', free[72] as number)).toEqual(no('too_many_tiles'));
  expect(await place('post', free[72] as number)).toEqual(no('too_many_objects'));
  expect([count('stone'), count('withies')]).toEqual([1, 1]);
  // One taken away makes room for one.
  const gone = free[50] as number;
  expect(await alice.intent('building:remove', { x: home.x + (gone % 9), y: home.y + Math.floor(gone / 9), floor: 0 })).toEqual({ ok: true });
  expect(await place('post', free[72] as number)).toEqual({ ok: true });
});

scenario('a place intent with malformed data is refused without an error', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await player(world, 'alice', inside(home));
  expect(await claim(world, alice)).toEqual({ ok: true });
  for (const data of [null, 7, 'x', [], {}, { buildable: 'watershed:build_scarecrow', x: 'a', y: {}, floor: 0 }, { buildable: 5, x: 1, y: 1, floor: 0 }])
    expect((await alice.intent('building:place', data as never)).ok).toBe(false);
  await world.advance({ ticks: 5 });
  expect(await work(world, alice, 'dig', inside(home))).toEqual({ ok: true });
});

scenario("a crop is planted and cut on the planter's own tenancy only", async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await player(world, 'alice', inside(home));
  expect(await claim(world, alice)).toEqual({ ok: true });
  const bob = await player(world, 'bob', { x: home.x + 6, y: home.y + 5 });
  for (const bot of [alice, bob]) give(world, bot, { barley_seed: 2 });
  const seed = 'watershed:barley_seed';
  const at = inside(home);
  expect(await bob.intent('crops:plant', { ...at, seed })).toEqual(no('not_your_field'));
  expect(await alice.intent('crops:plant', { ...at, seed })).toEqual({ ok: true });
  expect(await bob.intent('crops:harvest', at)).toEqual(no('not_your_field'));
  await go(world, 'alice', COMMON);
  expect(await alice.intent('crops:plant', { ...COMMON, seed })).toEqual(no('not_your_field'));
});
