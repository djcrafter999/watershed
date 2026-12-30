import type { Bot } from '@flagstone-engine/bots';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { MILL, plots } from '../tools/wend.ts';
import { give, idOf, knowsAll, onSlope, openGame, slope, startMap, taught } from './support/game.ts';

const use = (world: TestWorld) => {
  const m = world.server.modules;
  return { flags: m.use('flags'), inventory: m.use('inventory'), shops: m.use('shops'), dialogue: m.use('dialogue'), npc: m.use('npc') };
};
/** Walks up to one of the three and talks to them. */
async function talkTo(world: TestWorld, bot: Bot, name: string, id: string) {
  const { npc, dialogue } = use(world);
  const map = startMap(world);
  const who = npc.list(map).find((e) => npc.npcOf(e) === `watershed:${id}`);
  if (who === undefined) throw new Error(`${id} is not there`);
  const at = map.entities.get(who, (await import('@flagstone-engine/sim')).Position);
  world.command(`teleport ${name} ${(at?.x ?? 0) + 1} ${at?.y ?? 0}`);
  await world.advance({ ticks: 2 });
  expect(await bot.intent('dialogue:talk', { entity: who })).toEqual({ ok: true });
  return dialogue.current(idOf(bot));
}
/** Picks the answer with this text. */
async function answer(world: TestWorld, bot: Bot, text: string): Promise<void> {
  const choices = use(world).dialogue.current(idOf(bot))?.choices as readonly unknown[] | undefined;
  const n = choices?.findIndex((c) => JSON.stringify(c).includes(text)) ?? -1;
  expect(n, `no answer "${text}"`).toBeGreaterThanOrEqual(0);
  expect(await bot.intent('dialogue:choose', { choice: n })).toEqual({ ok: true });
}
const stock = (world: TestWorld, bot: Bot): string[] => {
  const { shops } = use(world);
  const open = shops.current(idOf(bot)) as { shop?: string } | undefined;
  return shops.shop(open?.shop ?? '')?.stock.map((s) => s.item.replace('watershed:', '')) ?? [];
};

scenario('the miller, the seedwife and the carter stand at Sallow Mill and talk', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  await world.advance({ seconds: 2 });
  for (const [id, words] of [['miller_quern', 'Another tenant'], ['seedwife_marle', 'I sell seed'], ['carter_pellow', 'Mind the ruts']] as const)
    expect(JSON.stringify(await talkTo(world, alice, 'alice', id))).toContain(words);
  expect(JSON.stringify(await talkTo(world, alice, 'alice', 'miller_quern'))).toContain('Still dry');
  expect(MILL.start.x).toBe(260);
});

scenario('a new character has 30 coin once, buys seed at the stall and sells barley for 2 each', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  await world.advance({ seconds: 2 });
  const { inventory } = use(world);
  expect(inventory.currency(idOf(alice))).toBe(30);
  await talkTo(world, alice, 'alice', 'seedwife_marle');
  await answer(world, alice, 'Show me the seed');
  expect(stock(world, alice)).toEqual(['barley_seed', 'oat_seed', 'turnip_seed']);
  expect(await alice.intent('shops:buy', { index: 0, count: 5 })).toEqual({ ok: true });
  expect(inventory.currency(idOf(alice))).toBe(25);
  expect(inventory.count(idOf(alice), 'watershed:barley_seed')).toBe(5);
  give(world, alice, { barley: 4 });
  const slot = 1; // the seed is in slot 0
  expect(await alice.intent('shops:sell', { slot, count: 4 })).toEqual({ ok: true });
  expect(inventory.currency(idOf(alice))).toBe(33);
  await world.advance({ seconds: 12 });
  world.restart();
  expect(use(world).inventory.currency(idOf(await world.bot('alice')))).toBe(33);
});

scenario('flax seed is not for sale at 9 harvests and is at 10; hop sets at 40', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  taught(world, alice);
  await world.advance({ seconds: 2 });
  const { flags } = use(world);
  const home = plots()[0] ?? { x: 0, y: 0 };
  const at = { x: home.x + 5, y: home.y + 5 };
  const crops = world.server.modules.use('crops');
  const water = world.server.modules.use('water');
  const map = startMap(world);
  world.command(`teleport alice ${at.x} ${at.y}`);
  await world.advance({ ticks: 2 });
  expect(await alice.intent('building:claim', {})).toEqual({ ok: true });
  const harvest = async (): Promise<void> => {
    give(world, alice, { barley_seed: 1 });
    expect(await alice.intent('crops:plant', { ...at, seed: 'watershed:barley_seed' })).toEqual({ ok: true });
    water.setPails(map, at.x + 2, at.y, 1);
    crops.passHours(map, 72);
    water.setPails(map, at.x + 2, at.y, 0);
    expect(await alice.intent('crops:harvest', at)).toEqual({ ok: true });
  };
  const stall = async (): Promise<string[]> => {
    await talkTo(world, alice, 'alice', 'seedwife_marle');
    await answer(world, alice, 'Show me the seed');
    const s = stock(world, alice);
    world.command(`teleport alice ${at.x} ${at.y}`);
    await world.advance({ ticks: 2 });
    return s;
  };
  for (let n = 0; n < 9; n++) await harvest();
  expect(await stall()).not.toContain('flax_seed');
  await harvest();
  expect(flags.get(idOf(alice), 'watershed:harvest_count')).toBe(10);
  expect(await stall()).toContain('flax_seed');
  for (let n = 10; n < 39; n++) await harvest();
  expect(await stall()).not.toContain('hop_sets');
  await harvest();
  expect(await stall()).toContain('hop_sets');
  knowsAll(world, alice);
  expect((await stall()).length).toBe(8);
}, 60_000);

scenario('a seed that was not learned cannot be planted', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  world.command('teleport alice 30 60');
  await world.advance({ ticks: 2 });
  give(world, alice, { rice_seed: 1 });
  const plant = () => alice.intent('crops:plant', { x: 30, y: 60, seed: 'watershed:rice_seed' });
  expect(await plant()).toEqual({ ok: false, code: 'not_learned' });
  knowsAll(world, alice);
  expect(await plant()).toEqual({ ok: true });
});

scenario('the ditching spade digs in 1 second and the wheelbarrow carries 10', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  world.command('teleport alice 30 60');
  await world.advance({ ticks: 2 });
  give(world, alice, { ditching_spade: 1, wheelbarrow: 1 });
  const earth = () => use(world).inventory.count(idOf(alice), 'watershed:earth');
  const dig = (n: number) => alice.intent('ground:dig', { x: 29 + (n % 3), y: 60 });
  expect(await dig(0)).toEqual({ ok: true });
  await world.advance({ ticks: 17 });
  expect(earth()).toBe(0);
  await world.advance({ ticks: 4 });
  expect(earth()).toBe(1);
  for (let n = 1; n < 10; n++) {
    expect(await dig(n)).toEqual({ ok: true });
    await world.advance({ ticks: 21 });
  }
  expect(earth()).toBe(10);
  expect(await dig(10)).toEqual({ ok: false, code: 'too_much_earth' });
  expect(world.server.modules.use('ground').height(slope(world), 29, 60)).toBeLessThan(15);
});

scenario('there are 24 buildables; a wattle fence costs 2 withies, blocks walking and gives 2 back', async (t) => {
  const world = await t.startGame(await openGame());
  expect(world.project.content.get('buildables')?.size).toBe(24);
  const alice = await world.bot('alice');
  taught(world, alice);
  const home = plots()[0] ?? { x: 0, y: 0 };
  world.command(`teleport alice ${home.x + 5} ${home.y + 5}`);
  await world.advance({ ticks: 2 });
  expect(await alice.intent('building:claim', {})).toEqual({ ok: true });
  give(world, alice, { withies: 3 });
  const withies = () => use(world).inventory.count(idOf(alice), 'watershed:withies');
  const at = { x: home.x + 6, y: home.y + 5, floor: 0 };
  expect(await alice.intent('building:place', { buildable: 'watershed:build_wattle_fence', ...at })).toEqual({ ok: true });
  expect(withies()).toBe(1);
  expect((await alice.step('east')).ok).toBe(false);
  expect(await alice.intent('building:remove', at)).toEqual({ ok: true });
  expect(withies()).toBe(3);
  expect((await alice.step('east')).ok).toBe(true);
});

scenario("the miller's works shop opens after lesson five, and the carter buys milled goods", async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  const { flags, shops, inventory, dialogue } = use(world);
  const works = async () => {
    await talkTo(world, alice, 'alice', 'miller_quern');
    return JSON.stringify(dialogue.current(idOf(alice))?.choices ?? []).includes('hold water with');
  };
  flags.set(idOf(alice), 'watershed:met_miller');
  flags.set(idOf(alice), 'watershed:lessons_done', 4);
  expect(await works()).toBe(false);
  flags.set(idOf(alice), 'watershed:lessons_done', 5);
  expect(await works()).toBe(true);
  await answer(world, alice, 'hold water with');
  expect(stock(world, alice).length).toBe(9);
  give(world, alice, { flour: 1, oatmeal: 1, linen: 1, hulled_rice: 1 });
  await talkTo(world, alice, 'alice', 'carter_pellow');
  await answer(world, alice, 'on the cart');
  const { Bag } = await import('@flagstone-engine/inventory/shared');
  for (const [item, pay] of [['flour', 5], ['oatmeal', 5], ['linen', 14], ['hulled_rice', 13]] as const) {
    const before = inventory.currency(idOf(alice));
    const slot = startMap(world).entities.get(idOf(alice), Bag)?.slots.findIndex((s) => s?.item === `watershed:${item}`) ?? -1;
    expect(shops.sell(idOf(alice), slot, 1)).toMatchObject({ ok: true });
    expect(inventory.currency(idOf(alice)) - before).toBe(pay);
  }
});
