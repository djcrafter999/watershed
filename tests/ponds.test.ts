import type { Bot } from '@flagstone-engine/bots';
import type { EntityId } from '@flagstone-engine/schema';
import type { MapInstance } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { Pond, Trap, Works } from '../modules/works/shared.ts';
import { give, idOf, onSlope, slope, sounds } from './support/game.ts';

const no = (code: string) => ({ ok: false, code });
const OK = { ok: true };
const use = (world: TestWorld) => {
  const m = world.server.modules;
  return { works: m.use('works'), water: m.use('water'), ground: m.use('ground'), clock: m.use('valleyclock'), inventory: m.use('inventory'), npc: m.use('npc') };
};
/** A pit of w by h tiles at (X, Y) with banks 4 spits above its floor, full of still water this deep. */
const X = 30;
const Y = 60;
function pit(world: TestWorld, map: MapInstance, w: number, h: number, pails: number): void {
  const { ground, water } = use(world);
  for (let y = Y - 1; y <= Y + h; y++)
    for (let x = X - 1; x <= X + w; x++) {
      const bank = x < X || y < Y || x >= X + w || y >= Y + h;
      expect(ground.setHeight(map, x, y, bank ? 17 : 13)).toBe(true);
      water.setPails(map, x, y, bank ? 0 : pails);
    }
}
async function start(world: TestWorld, items: Record<string, number>): Promise<{ alice: Bot; map: MapInstance }> {
  const alice = await world.bot('alice');
  await world.advance({ ticks: 2 });
  world.command('weather:set clear');
  give(world, alice, items);
  world.command(`teleport alice ${X} ${Y}`);
  await world.advance({ ticks: 2 });
  return { alice, map: slope(world) };
}
async function stake(world: TestWorld, alice: Bot, map: MapInstance): Promise<EntityId> {
  expect(await alice.intent('works:place', { x: X, y: Y, kit: 'watershed:stew_stake' })).toEqual(OK);
  return use(world).works.at(map, X, Y) as EntityId;
}
/** Lets the hours strike one after the other, as they do in play. */
async function hours(world: TestWorld, n: number, before: () => void = () => undefined): Promise<void> {
  for (let k = 0; k < n; k++) {
    before();
    use(world).clock.pass(1);
    await world.advance({ ticks: 41 });
  }
}
const has = (world: TestWorld, bot: Bot, item: string) => use(world).inventory.count(idOf(bot), `watershed:${item}`);
const fishIn = (map: MapInstance, id: EntityId): number => {
  const p = map.entities.get(id, Pond);
  return (p?.carp ?? 0) + (p?.fry ?? 0);
};
const herons = (world: TestWorld, map: MapInstance) => use(world).npc.list(map).filter((e) => use(world).npc.npcOf(e) === 'watershed:heron').length;

scenario('a stake needs 16 pails, a 4 by 4 pond measures 16, and a channel running through it does not count', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, map } = await start(world, { stew_stake: 1 });
  pit(world, map, 4, 4, 15);
  expect(await alice.intent('works:place', { x: X, y: Y, kit: 'watershed:stew_stake' })).toEqual(no('too_shallow'));
  // A pail goes into the ground each minute.
  pit(world, map, 4, 4, 17);
  const id = await stake(world, alice, map);
  await hours(world, 1);
  expect(map.entities.get(id, Pond)?.deep).toBe(16);
  // A spring at one bank of the last column and a hole in the other.
  const { water, ground } = use(world);
  expect(ground.setHeight(map, X + 3, Y + 4, 11)).toBe(true);
  for (let n = 0; n < 60; n++) {
    water.setPails(map, X + 3, Y, water.pails(map, X + 3, Y) + 4);
    water.setPails(map, X + 3, Y + 4, 0);
    await world.advance({ ticks: 40 });
  }
  const running = [0, 1, 2, 3].filter((d) => water.flow(map, X + 3, Y + d) > 1).length;
  expect(running).toBeGreaterThan(0);
  const { measure } = await import('../modules/works/ponds.ts');
  const field = ground.field(map);
  const pails = water.tiles(map);
  if (field === undefined || pails === undefined) throw new Error('no water');
  const found = measure(field, pails, (i) => water.flow(map, i % 128, Math.floor(i / 128)), Y * 128 + X).tiles;
  for (const i of found) expect(water.flow(map, i % 128, Math.floor(i / 128))).toBeLessThanOrEqual(1);
  expect(found.size).toBeLessThanOrEqual(16 - running);
});

scenario('10 fry in a 30-tile pond are 11 after a day and never more than 30, and a net takes grown carp', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, map } = await start(world, { stew_stake: 1, carp_fry: 45 });
  pit(world, map, 6, 5, 24);
  const id = await stake(world, alice, map);
  const stock = (count: number) => alice.intent('works:stock', { entity: id, count });
  expect(await stock(31)).toEqual(no('pond_full'));
  expect(await stock(10)).toEqual(OK);
  expect(has(world, alice, 'carp_fry')).toBe(35);
  expect(await alice.intent('works:net', { entity: id })).toEqual(no('no_net'));
  give(world, alice, { fish_net: 1 });
  expect(await alice.intent('works:net', { entity: id })).toEqual(no('only_fry'));
  use(world).clock.pass(24);
  await world.advance({ ticks: 41 });
  expect(fishIn(map, id)).toBe(11);
  use(world).clock.pass(24 * 40);
  await world.advance({ ticks: 41 });
  for (let n = 0; n < 10; n++) {
    use(world).clock.pass(24 * 7);
    await world.advance({ ticks: 41 });
  }
  expect(fishIn(map, id)).toBe(30);
  expect(await alice.intent('works:net', { entity: id })).toEqual(OK);
  expect(has(world, alice, 'carp')).toBe(1);
  expect(fishIn(map, id)).toBe(29);
  expect(await alice.intent('works:takeUp', { entity: id })).toEqual(no('has_fish'));
  const bob = await world.bot('bob');
  world.command(`teleport bob ${X + 1} ${Y}`);
  await world.advance({ ticks: 2 });
  for (const intent of ['works:net', 'works:takeEels']) expect(await bob.intent(intent, { entity: id })).toEqual(no('not_your_works'));
  expect(await bob.intent('works:stock', { entity: id, count: 1 })).toEqual(no('not_your_works'));
  // What a stake keeps is there after a restart, and the days before it do not count twice.
  await world.advance({ seconds: 12 });
  world.restart();
  await world.advance({ seconds: 3 });
  const again = slope(world);
  expect(fishIn(again, use(world).works.at(again, X, Y) as EntityId)).toBe(29);
}, 60_000);

scenario('fry in an 11-tile pond are refused, and a pond that shrinks to 11 tiles loses a quarter each hour', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, map } = await start(world, { stew_stake: 1, carp_fry: 24 });
  pit(world, map, 11, 1, 24);
  const id = await stake(world, alice, map);
  expect(await alice.intent('works:stock', { entity: id, count: 1 })).toEqual(no('pond_small'));
  pit(world, map, 6, 4, 24);
  expect(await alice.intent('works:stock', { entity: id, count: 24 })).toEqual(OK);
  await hours(world, 2);
  expect(fishIn(map, id)).toBe(24);
  const seen: number[] = [];
  for (let n = 0; n < 3; n++) {
    await hours(world, 1, () => {
      const { water, ground } = use(world);
      for (let y = Y; y < Y + 4; y++)
        for (let x = X; x < X + 6; x++) {
          const in11 = (y - Y) * 6 + x - X < 11;
          expect(ground.setHeight(map, x, y, in11 ? 13 : 17)).toBe(true);
          water.setPails(map, x, y, in11 ? 24 : 0);
        }
    });
    seen.push(fishIn(map, id));
  }
  expect(seen).toEqual([18, 13, 9]);
  const told = world.server.modules.use('away').list(map.entities.get(id, Works)?.owner ?? '');
  expect(told.map((e) => e.text)).toEqual([`Your pond at ${X}, ${Y} is too small for its fish, and they are dying. 18 are left.`]);
});

scenario('a pond with a shallow edge loses a carp a day to its heron, a steep one none, also after a restart', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, map } = await start(world, { stew_stake: 1, carp_fry: 20 });
  // Full, so nothing is born: 20 tiles and 20 fish.
  pit(world, map, 5, 4, 24);
  const id = await stake(world, alice, map);
  expect(await alice.intent('works:stock', { entity: id, count: 20 })).toEqual(OK);
  use(world).clock.pass(24);
  await world.advance({ ticks: 41 });
  expect(fishIn(map, id)).toBe(20);
  expect(herons(world, map)).toBe(0);
  // One tile of its bank is dug to a spit under the water.
  expect(use(world).ground.setHeight(map, X + 5, Y, 15)).toBe(true);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 5; x++) use(world).water.setPails(map, X + x, Y + y, 26);
  await world.advance({ seconds: 20 });
  expect(use(world).water.pails(map, X + 5, Y)).toBeGreaterThan(0);
  use(world).clock.pass(24);
  await world.advance({ ticks: 41 });
  expect(fishIn(map, id)).toBe(19);
  expect(herons(world, map)).toBe(1);
  expect(sounds(alice)).toContain('watershed:snd_heron_call');
  await world.advance({ seconds: 12 });
  world.restart();
  await world.bot('alice');
  await world.advance({ seconds: 5 });
  expect(herons(world, slope(world))).toBe(1);
  const again = slope(world);
  pit(world, again, 5, 4, 24);
  await hours(world, 1);
  expect(herons(world, again)).toBe(0);
});

scenario('an eel trap catches one a day at a flow of 3, none at 2, and holds 6', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, map } = await start(world, { eel_trap: 1 });
  const { ground, water, clock } = use(world);
  for (let y = Y - 1; y <= Y + 2; y++) for (const x of [X - 1, X, X + 1]) expect(ground.setHeight(map, x, y, x === X && y >= Y && y <= Y + 1 ? (y === Y ? 14 : 12) : 18)).toBe(true);
  expect(await alice.intent('works:place', { x: X, y: Y, kit: 'watershed:eel_trap' })).toEqual(OK);
  const id = use(world).works.at(map, X, Y) as EntityId;
  const days = async (flow: number, n: number): Promise<number | undefined> => {
    while (world.tick % 40 !== 0) await world.advance({ ticks: 1 });
    for (let d = 0; d < n; d++) {
      for (let s = 0; s < 5; s++) {
        water.setPails(map, X, Y, flow);
        water.setPails(map, X, Y + 1, 0);
        if (s === 4) clock.pass(24);
        await world.advance({ ticks: 40 });
      }
    }
    return map.entities.get(id, Trap)?.eels;
  };
  expect(await days(2, 2)).toBe(0);
  expect(await days(3, 1)).toBe(1);
  expect(await days(3, 8)).toBe(6);
  expect(await alice.intent('works:takeUp', { entity: id })).toEqual(no('has_eels'));
  expect(await alice.intent('works:takeEels', { entity: id })).toEqual(OK);
  expect(has(world, alice, 'eel')).toBe(6);
  expect(await alice.intent('works:takeEels', { entity: id })).toEqual(no('no_eels'));
  expect(await days(4, 1)).toBe(1);
});
