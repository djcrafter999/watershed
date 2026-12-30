import type { Bot } from '@flagstone-engine/bots';
import { Bag, Equipment } from '@flagstone-engine/inventory/shared';
import { z } from '@flagstone-engine/schema';
import { Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { opens } from '../modules/away/shared.ts';
import { plots } from '../tools/wend.ts';
import { give, idOf, openGame, startMap, taught } from './support/game.ts';

const OK = { ok: true };
const use = (world: TestWorld) => {
  const m = world.server.modules;
  return { map: startMap(world), flags: m.use('flags'), inventory: m.use('inventory'), dialogue: m.use('dialogue'), npc: m.use('npc'), away: m.use('away'), water: m.use('water'), ground: m.use('ground') };
};
const go = async (world: TestWorld, name: string, x: number, y: number): Promise<void> => {
  world.command(`teleport ${name} ${x} ${y}`);
  await world.advance({ ticks: 3 });
};
/** Where in the bag this item is. */
const slotOf = (world: TestWorld, bot: Bot, item: string): number => (use(world).map.entities.get(idOf(bot), Bag)?.slots ?? []).findIndex((s) => s?.item === `watershed:${item}`);

scenario("the miller's opinion of a tenant goes by what they have done", async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  await world.advance({ seconds: 1 });
  const { flags, dialogue, npc, map } = use(world);
  const id = idOf(alice);
  const miller = npc.list(map).find((e) => npc.npcOf(e) === 'watershed:miller_quern');
  const at = miller === undefined ? undefined : map.entities.get(miller, Position);
  if (miller === undefined || at === undefined) throw new Error('the miller is not there');
  await go(world, 'alice', at.x + 1, at.y);
  const opinion = async (set: Record<string, number>): Promise<string | undefined> => {
    for (const flag of ['tenancy_held', 'works_owned', 'mills_built', 'notice_against', 'writ_held', 'harvest_count']) flags.set(id, `watershed:${flag}`, set[flag] ?? 0);
    flags.set(id, 'watershed:met_miller');
    expect(await alice.intent('dialogue:talk', { entity: miller })).toEqual(OK);
    const choice = (dialogue.current(id)?.choices ?? []).findIndex((c) => JSON.stringify(c).includes('an opinion'));
    expect(await alice.intent('dialogue:choose', { choice })).toEqual(OK);
    expect(dialogue.current(id)?.dialogue).toBe('watershed:miller_opinions');
    return dialogue.current(id)?.node;
  };
  const tenant = { tenancy_held: 1 };
  expect(await opinion({})).toBe('landless');
  expect(await opinion(tenant)).toBe('workless');
  expect(await opinion({ ...tenant, works_owned: 1 })).toBe('settled');
  expect(await opinion({ ...tenant, works_owned: 1, mills_built: 1 })).toBe('milled');
  expect(await opinion({ ...tenant, works_owned: 1, mills_built: 1, harvest_count: 39 })).toBe('milled');
  expect(await opinion({ ...tenant, works_owned: 1, mills_built: 1, harvest_count: 40 })).toBe('harvests');
  expect(await opinion({ ...tenant, harvest_count: 40, writ_held: 1 })).toBe('writ');
  expect(await opinion({ ...tenant, harvest_count: 40, writ_held: 1, notice_against: 1 })).toBe('noticed');
});

scenario('the away list keeps its newest 40 over a restart, and opens by itself only with something new', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  await world.advance({ ticks: 3 });
  const lists = (bot: Bot) => bot.events().filter((e) => e.name === 'away:list').map((e) => e.data as { entries: { text: string }[]; fresh: number; live: boolean });
  // Nothing new at the first login.
  expect(lists(alice).map(opens)).toEqual([false]);
  await alice.close();
  await world.advance({ seconds: 12 });
  const id = use(world).away.characterOf('alice') ?? '';
  for (let n = 1; n <= 41; n++) use(world).away.report(id, `entry ${n}`);
  await world.restart();
  const kept = use(world).away.list(id).map((e) => e.text);
  expect(kept).toHaveLength(40);
  expect([kept[0], kept.at(-1)]).toEqual(['entry 2', 'entry 41']);
  const again = await world.bot('alice');
  await world.advance({ ticks: 3 });
  expect(lists(again).at(-1)).toMatchObject({ fresh: 40, live: false });
  expect(lists(again).map(opens)).toEqual([true]);
  expect(await again.intent('away:seen', {})).toEqual(OK);
  // What comes while she plays is told, and opens nothing.
  use(world).away.report(id, 'entry 42');
  await world.advance({ ticks: 2 });
  expect(lists(again).map(opens)).toEqual([true, false]);
  expect(await again.intent('away:seen', {})).toEqual(OK);
  await again.close();
  await world.advance({ seconds: 12 });
  const third = await world.bot('alice');
  await world.advance({ ticks: 3 });
  expect(lists(third).map(opens)).toEqual([false]);
});

scenario('two tenants trade 6 earth for 3 coin, and stone, seed, harvest and kits, within 3 tiles', async (t) => {
  const world = await t.startGame(await openGame());
  const [alice, bob] = [await world.bot('alice'), await world.bot('bob')];
  const { inventory } = use(world);
  const goods = { stone: 2, barley_seed: 3, barley: 4, sluice_kit: 1 };
  for (const bot of [alice, bob]) give(world, bot, { hand_barrow: 1 });
  give(world, alice, { earth: 6, ...goods });
  world.command('inventory:currency bob 10');
  const [coinA, coinB] = [inventory.currency(idOf(alice)), inventory.currency(idOf(bob))];
  expect(coinB).toBeGreaterThanOrEqual(3);
  await go(world, 'alice', 262, 200);
  await go(world, 'bob', 266, 200);
  expect((await alice.intent('trade:request', { entity: idOf(bob) })).ok).toBe(false);
  await go(world, 'bob', 265, 200);
  const swap = async (items: Record<string, number>, currency: number): Promise<void> => {
    expect(await alice.intent('trade:request', { entity: idOf(bob) })).toEqual(OK);
    expect(await bob.intent('trade:answer', { entity: idOf(alice), accept: true })).toEqual(OK);
    expect(await alice.intent('trade:offer', { items: Object.entries(items).map(([item, count]) => ({ slot: slotOf(world, alice, item), count })), currency: 0 })).toEqual(OK);
    expect(await bob.intent('trade:offer', { items: [], currency })).toEqual(OK);
    for (const step of ['ready', 'confirm']) for (const bot of [alice, bob]) expect(await bot.intent(`trade:${step}`, {})).toEqual(OK);
  };
  await swap({ earth: 6 }, 3);
  expect(inventory.count(idOf(bob), 'watershed:earth')).toBe(6);
  expect(inventory.count(idOf(alice), 'watershed:earth')).toBe(0);
  expect([inventory.currency(idOf(alice)), inventory.currency(idOf(bob))]).toEqual([coinA + 3, coinB - 3]);
  await swap(goods, 0);
  for (const [item, count] of Object.entries(goods)) expect(inventory.count(idOf(bob), `watershed:${item}`), item).toBe(count);
});

const THINGS: Readonly<Record<string, string>> = { seed: 'watershed:barley_seed', kit: 'watershed:sluice_kit', load: 'watershed:barley', gear: 'watershed:millstones', buildable: 'watershed:build_wattle_fence', channel: 'local' };
/** What a player could send to do something to another: their id, name and tile wherever a field takes one. */
function aimed(schema: z.ZodType, at: { id: number; x: number; y: number }): unknown {
  interface Json { type?: string; const?: unknown; enum?: unknown[]; anyOf?: Json[]; oneOf?: Json[]; properties?: Record<string, Json>; required?: string[]; items?: Json; minItems?: number; minimum?: number }
  const make = (s: Json, key: string): unknown => {
    if (s.const !== undefined) return s.const;
    if (s.enum !== undefined) return s.enum[0];
    const some = s.anyOf ?? s.oneOf;
    if (some !== undefined) return make(some[0] as Json, key);
    if (s.type === 'object') return Object.fromEntries((s.required ?? []).map((k) => [k, make(s.properties?.[k] ?? {}, k)]));
    if (s.type === 'array') return Array.from({ length: s.minItems ?? 1 }, () => make(s.items ?? {}, key));
    if (s.type === 'boolean') return true;
    if (s.type === 'number' || s.type === 'integer') return key === 'x' ? at.x : key === 'y' ? at.y : key === 'floor' ? 0 : ['entity', 'to', 'target', 'player'].includes(key) ? at.id : Math.max(1, s.minimum ?? 1);
    return THINGS[key] ?? 'bob';
  };
  return make(z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Json, '');
}

// A notice does set its own flag on the character it names, which only picks the miller's words: tests/notices.test.ts.
scenario("no intent open to a player changes another character's bag, flags or place", async (t) => {
  const world = await t.startGame(await openGame());
  const [alice, bob] = [await world.bot('alice'), await world.bot('bob')];
  for (const bot of [alice, bob]) {
    taught(world, bot);
    give(world, bot, { spade: 1, hand_barrow: 1, earth: 2, barley_seed: 2, sluice_kit: 1 });
  }
  const home = plots()[1] as { x: number; y: number };
  await go(world, 'bob', home.x + 6, home.y + 6);
  expect(world.command('tenancy:claim bob').ok).toBe(true);
  await world.advance({ ticks: 3 });
  const { map, flags } = use(world);
  const id = idOf(bob);
  const state = () => ({ bag: map.entities.get(id, Bag), worn: map.entities.get(id, Equipment), flags: flags.all(id), at: map.entities.get(id, Position) });
  const before = structuredClone(state());
  const { x, y } = before.at as { x: number; y: number };
  const { intents } = world.server.world;
  const names = intents.names();
  expect(names.length).toBeGreaterThan(50);
  const malformed: string[] = [];
  for (const name of names) {
    const def = intents.def(name);
    if (def === undefined) throw new Error(name);
    // At bob's own tile, and at the one beside it on his land.
    for (const tile of [{ x, y }, { x: x + 1, y }]) {
      const data = aimed(def.schema, { id, ...tile });
      if (!def.schema.safeParse(data).success) malformed.push(`${name} ${JSON.stringify(data)}`);
      await go(world, 'alice', x - 1, y);
      await alice.intent(name, data as never);
      await world.advance({ ticks: 2 });
      expect(state(), name).toEqual(before);
    }
  }
  expect(malformed).toEqual([]);
}, 60_000);

scenario('a fence stops people and not the water that crosses its tile', async (t) => {
  const home = plots()[0] as { x: number; y: number };
  const run = async (fenced: boolean) => {
    const world = await t.startGame(await openGame());
    const alice = await world.bot('alice');
    taught(world, alice);
    await go(world, 'alice', home.x + 5, home.y + 5);
    expect(world.command('tenancy:claim alice').ok).toBe(true);
    give(world, alice, { withies: 3 });
    const { map, water, ground } = use(world);
    const y = home.y + 5;
    // A ditch that falls eastward, under the fence.
    const top = ground.height(map, home.x + 6, y) ?? 0;
    for (let n = 0; n < 5; n++) expect(ground.setHeight(map, home.x + 5 + n, y, top - 1 - n)).toBe(true);
    if (fenced) {
      expect(await alice.intent('building:place', { buildable: 'watershed:build_wattle_fence', x: home.x + 6, y, floor: 0 })).toEqual(OK);
      expect((await alice.step('east')).ok).toBe(false);
    } else await world.advance({ ticks: 0 });
    await world.advance({ ticks: 200 - world.tick });
    const seen: number[][] = [];
    for (let n = 0; n < 6; n++) {
      water.setPails(map, home.x + 5, y, 32);
      await world.advance({ ticks: 40 });
      seen.push([5, 6, 7, 8, 9].map((dx) => water.pails(map, home.x + dx, y)));
    }
    return seen;
  };
  const open = await run(false);
  expect(open.at(-1)?.[2]).toBeGreaterThan(0);
  expect(await run(true)).toEqual(open);
});
