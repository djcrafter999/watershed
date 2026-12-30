import type { Bot } from '@flagstone-engine/bots';
import { type MapInstance, Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { Schedule, Works } from '../modules/works/shared.ts';
import { plots, riverRow } from '../tools/wend.ts';
import { give, idOf, onSlope, openGame, slope, startMap, taught } from './support/game.ts';

const no = (code: string) => ({ ok: false, code });
const OK = { ok: true };
const use = (world: TestWorld) => {
  const m = world.server.modules;
  return { works: m.use('works'), water: m.use('water'), ground: m.use('ground'), clock: m.use('valleyclock'), inventory: m.use('inventory'), flags: m.use('flags') };
};
const go = async (world: TestWorld, name: string, x: number, y: number): Promise<void> => {
  world.command(`teleport ${name} ${x} ${y}`);
  await world.advance({ ticks: 2 });
};
const place = (bot: Bot, kit: string, x: number, y: number) => bot.intent('works:place', { x, y, kit: `watershed:${kit}` });
/** A trench 9 spits high from y 58 to y 66 at x 30, between banks 17 high, with a tile for a sluice in the middle. */
const X = 30;
const GATE = 62;
function trench(world: TestWorld, map: MapInstance): void {
  const { ground } = use(world);
  for (let y = 57; y <= 67; y++) for (const x of [X - 1, X, X + 1]) expect(ground.setHeight(map, x, y, x === X && y >= 58 && y <= 66 ? 9 : 17)).toBe(true);
}
const fill = (world: TestWorld, map: MapInstance, from: number, to: number, pails: number): void => {
  for (let y = from; y <= to; y++) use(world).water.setPails(map, X, y, pails);
};
async function gate(world: TestWorld) {
  const alice = await world.bot('alice');
  await world.advance({ ticks: 2 });
  const map = slope(world);
  trench(world, map);
  give(world, alice, { sluice_kit: 1 });
  await go(world, 'alice', X, GATE);
  expect(await place(alice, 'sluice_kit', X, GATE)).toEqual(OK);
  const id = use(world).works.at(map, X, GATE);
  if (id === undefined) throw new Error('no sluice');
  return { alice, map, id, set: (bot: Bot, open: boolean[]) => bot.intent('works:schedule', { entity: id, open }) };
}
const OPEN = [true, true, true, true];
const SHUT = [false, false, false, false];

scenario('a works is there with its owner after a restart, only the owner takes it up, and gets the kit back', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  taught(world, alice);
  taught(world, bob);
  give(world, alice, { sluice_kit: 1 });
  await go(world, 'alice', 250, 200);
  await go(world, 'bob', 251, 201);
  expect(await place(alice, 'sluice_kit', 250, 201)).toEqual(OK);
  const kits = (w: TestWorld, bot: Bot) => use(w).inventory.count(idOf(bot), 'watershed:sluice_kit');
  expect(kits(world, alice)).toBe(0);
  expect(use(world).flags.get(idOf(alice), 'watershed:works_owned')).toBe(1);
  const take = (w: TestWorld, bot: Bot) => bot.intent('works:takeUp', { entity: use(w).works.at(startMap(w), 250, 201) ?? 99999 });
  expect(await take(world, bob)).toEqual(no('not_your_works'));
  for (const data of [null, 'x', {}, { entity: 'x' }, { entity: 99999 }]) expect((await alice.intent('works:takeUp', data)).ok).toBe(false);
  // Nothing else is done where it stands.
  give(world, alice, { spade: 1 });
  expect(await alice.intent('ground:dig', { x: 250, y: 201 })).toEqual(no('works_here'));
  await world.advance({ seconds: 12 });
  world.restart();
  const again = await world.bot('alice');
  await world.advance({ ticks: 2 });
  const map = startMap(world);
  const id = use(world).works.at(map, 250, 201);
  expect(id === undefined ? undefined : map.entities.get(id, Works)).toMatchObject({ kind: 'watershed:works_sluice', ownerName: 'alice' });
  expect(await take(world, again)).toEqual(OK);
  expect(kits(world, again)).toBe(1);
  expect(use(world).works.at(map, 250, 201)).toBeUndefined();
  expect(use(world).flags.get(idOf(again), 'watershed:works_owned')).toBe(0);
});

scenario('works stand on the own tenancy and on common land, not on another tenancy, before lesson two or on a crop', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  const home = plots()[0] ?? { x: 0, y: 0 };
  give(world, alice, { staff_gauge: 3, barley_seed: 1 });
  give(world, bob, { staff_gauge: 1 });
  await go(world, 'alice', 250, 200);
  expect(await place(alice, 'staff_gauge', 250, 200)).toEqual(no('no_lessons'));
  taught(world, alice);
  taught(world, bob);
  await go(world, 'alice', home.x + 4, home.y + 4);
  await go(world, 'bob', home.x + 5, home.y + 5);
  expect(await alice.intent('building:claim', {})).toEqual(OK);
  expect(await alice.intent('crops:plant', { x: home.x + 3, y: home.y + 4, seed: 'watershed:barley_seed' })).toEqual(OK);
  expect(await place(alice, 'staff_gauge', home.x + 3, home.y + 4)).toEqual(no('planted'));
  expect(await place(alice, 'staff_gauge', home.x + 4, home.y + 4)).toEqual(OK);
  expect(await place(alice, 'staff_gauge', home.x + 4, home.y + 4)).toEqual(no('blocked'));
  expect(await place(alice, 'staff_gauge', home.x + 4, home.y + 6)).toEqual(no('too_far'));
  expect(await place(bob, 'staff_gauge', home.x + 5, home.y + 5)).toEqual(no('not_yours'));
  expect(await place(alice, 'stew_stake', home.x + 5, home.y + 4)).toEqual(no('no_kit'));
});

scenario('the 13th works of a character and the 601st of the valley are refused', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  for (const bot of [alice, bob]) {
    taught(world, bot);
    give(world, bot, { staff_gauge: 20 });
  }
  await world.advance({ ticks: 2 });
  const map = startMap(world);
  for (let n = 0; n < 12; n++) {
    await go(world, 'alice', 232 + n, 212);
    expect(await place(alice, 'staff_gauge', 232 + n, 212)).toEqual(OK);
  }
  await go(world, 'alice', 240, 206);
  expect(await place(alice, 'staff_gauge', 240, 206)).toEqual(no('too_many_works'));
  const stand = (n: number): void => {
    const id = map.entities.create();
    map.entities.set(id, Works, { kind: 'watershed:works_gauge', owner: `char:x${n}`, ownerName: 'x' });
    map.entities.set(id, Position, { x: 20 + (n % 40), y: 5 + Math.floor(n / 40), floor: 0, facing: 'south' });
  };
  for (let n = 0; n < 587; n++) stand(n);
  await go(world, 'bob', 240, 208);
  expect(await place(bob, 'staff_gauge', 240, 208)).toEqual(OK);
  expect(await place(bob, 'staff_gauge', 241, 208)).toEqual(no('valley_full'));
});

scenario('a closed sluice holds water 6 spits deep, more runs over it, and an open one lets it through', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, map, set } = await gate(world);
  const { water } = use(world);
  const below = () => water.pails(map, X, GATE + 1) + water.pails(map, X, GATE + 2) + water.pails(map, X, GATE + 3) + water.pails(map, X, GATE + 4);
  expect(await set(alice, SHUT)).toEqual(OK);
  fill(world, map, 58, GATE - 1, 48);
  await world.advance({ seconds: 40 });
  expect(below()).toBe(0);
  expect(water.pails(map, X, GATE - 1)).toBeGreaterThanOrEqual(46);
  // Two spits more than it is high.
  fill(world, map, 58, GATE - 1, 64);
  await world.advance({ seconds: 40 });
  expect(below()).toBeGreaterThan(20);
  expect(water.pails(map, X, GATE - 1)).toBeLessThanOrEqual(50);
  expect(water.pails(map, X, GATE - 1)).toBeGreaterThanOrEqual(46);
  const held = below();
  expect(await set(alice, OPEN)).toEqual(OK);
  await world.advance({ seconds: 8 });
  expect(below()).toBeGreaterThan(held + 20);
});

scenario('a sluice follows its schedule through a day with nobody online, and after a restart in a watch', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, map, id, set } = await gate(world);
  const bob = await world.bot('bob');
  await go(world, 'bob', X, GATE + 1);
  expect(await set(bob, SHUT)).toEqual(no('not_your_works'));
  for (const open of [[true], [1, 2, 3, 4], 'x']) expect((await alice.intent('works:schedule', { entity: id, open })).ok).toBe(false);
  expect(await set(alice, [false, true, false, true])).toEqual(OK);
  await world.advance({ seconds: 12 });
  await alice.close();
  await bob.close();
  await world.advance({ seconds: 2 });
  /** Whether water put above the gate stays there. */
  const holds = async (w: TestWorld, m: MapInstance): Promise<boolean> => {
    fill(w, m, 58, 66, 0);
    fill(w, m, 58, GATE - 1, 40);
    await w.advance({ seconds: 16 });
    return use(w).water.pails(m, X, GATE + 2) === 0;
  };
  const seen: boolean[] = [];
  for (let watch = 0; watch < 5; watch++) {
    seen.push(await holds(world, map));
    use(world).clock.pass(6);
    await world.advance({ ticks: 2 });
  }
  expect(seen).toEqual([true, false, true, false, true]);
  // Now the second watch: on to the third, and stop in the middle of it.
  use(world).clock.pass(8);
  await world.advance({ seconds: 12 });
  world.restart();
  await world.advance({ seconds: 1 });
  const after = slope(world);
  expect(use(world).clock.time().watch).toBe(3);
  const gateNow = use(world).works.at(after, X, GATE);
  expect(gateNow === undefined ? undefined : after.entities.get(gateNow, Schedule)?.open).toEqual([false, true, false, true]);
  expect(await holds(world, after)).toBe(true);
}, 60_000);

scenario('a weir stands on the river bed only, 24 tiles from the next, and a sluice never does', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  taught(world, alice);
  give(world, alice, { weir_boards: 3, sluice_kit: 1 });
  const at = async (kit: string, x: number, dy = 0) => {
    await go(world, 'alice', x, riverRow(x) + dy);
    return place(alice, kit, x, riverRow(x) + dy);
  };
  expect(await at('weir_boards', 200, 8)).toEqual(no('off_the_bed'));
  expect(await at('sluice_kit', 200)).toEqual(no('on_the_bed'));
  expect(await at('weir_boards', 200)).toEqual(OK);
  expect(await at('weir_boards', 223)).toEqual(no('too_close'));
  expect(await at('weir_boards', 224)).toEqual(OK);
});

scenario('a weir lets 2 pails a step by with the river low, and the river below it is not dry', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  taught(world, alice);
  give(world, alice, { weir_boards: 1 });
  world.command('weather:set watershed:dry_wind');
  const { water, ground } = use(world);
  const map = startMap(world);
  const x = 200;
  const y = riverRow(x);
  await go(world, 'alice', x, y);
  expect(await place(alice, 'weir_boards', x, y)).toEqual(OK);
  const field = ground.field(map);
  const weir = y * 512 + x;
  const ups = [[x - 1, y], [x, y - 1], [x, y + 1], [x + 1, y]].filter(([i = 0, j = 0]) => field?.downstream[j * 512 + i] === weir) as [number, number][];
  expect(ups.length).toBeGreaterThan(0);
  let asked = 0;
  for (let n = 0; n < 90; n++) {
    // To the end of the next flow step.
    do await world.advance({ ticks: 1 });
    while (map.world.tick % 40 !== 0);
    // What the tile above the weir still holds could have gone through.
    if (ups.reduce((sum, [i, j]) => sum + water.pails(map, i, j), 0) === 0 && water.flow(map, x, y) < 2) continue;
    asked++;
    expect(water.flow(map, x, y)).toBeGreaterThanOrEqual(2);
    expect([-2, -1, 0, 1, 2].reduce((sum, d) => sum + water.pails(map, x + 1, y + d), 0)).toBeGreaterThan(0);
  }
  expect(asked).toBeGreaterThan(60);
});
