import type { Bot } from '@flagstone-engine/bots';
import type { EntityId } from '@flagstone-engine/schema';
import { Emitters } from '@flagstone-engine/particles/shared';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { riverRow } from '../tools/wend.ts';
import { give, onSlope, openGame, slope, startMap, taught } from './support/game.ts';

const OK = { ok: true };
const use = (world: TestWorld) => {
  const m = world.server.modules;
  return { ground: m.use('ground'), water: m.use('water'), works: m.use('works'), clock: m.use('valleyclock') };
};
const go = async (world: TestWorld, name: string, x: number, y: number): Promise<void> => {
  world.command(`teleport ${name} ${x} ${y}`);
  await world.advance({ ticks: 3 });
};
const heard = (bot: Bot, name: string) => bot.events().filter((e) => e.name === name).map((e) => e.data);

scenario('the players near a tile hear what changed it: the spade, a tip, turf, running water, or none of them', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  const far = await world.bot('far');
  await go(world, 'far', 60, 110);
  await go(world, 'alice', 60, 20);
  give(world, alice, { spade: 1, turf: 1 });
  const { ground } = use(world);
  const at = { x: 61, y: 20 };
  for (const [intent, more] of [['dig', {}], ['tip', {}], ['dig', {}], ['tip', {}]] as const) {
    expect(await alice.intent(`ground:${intent}`, { ...at, ...more })).toEqual(OK);
    await world.advance({ seconds: 2 });
  }
  ground.setHeight(slope(world), 61, 21, (ground.height(slope(world), 61, 21) ?? 0) + 1, 'alice');
  expect(await alice.intent('ground:cover', { x: 61, y: 21, with: 'turf' })).toEqual(OK);
  await world.advance({ seconds: 2 });
  expect(ground.wear(slope(world), 61, 21)).toBe(true);
  ground.setHeight(slope(world), 62, 22, 0);
  ground.setHeight(slope(world), 62, 22, (ground.height(slope(world), 62, 22) ?? 0) - 1);
  await world.advance({ ticks: 2 });
  expect(heard(alice, 'ground:changed').map((e) => (e as { how: string | null }).how)).toEqual(['dig', 'tip', 'dig', 'tip', 'tip', 'cover', 'worn', null]);
  expect(heard(far, 'ground:changed')).toEqual([]);
});

scenario('a sluice tells the players near it each time it opens or closes, and nobody else', async (t) => {
  const world = await t.startGame(await onSlope());
  const [alice, far] = [await world.bot('alice'), await world.bot('far')];
  await go(world, 'far', 60, 110);
  await go(world, 'alice', 60, 20);
  give(world, alice, { sluice_kit: 1 });
  expect(await alice.intent('works:place', { x: 61, y: 20, kit: 'watershed:sluice_kit' })).toEqual(OK);
  const entity = use(world).works.at(slope(world), 61, 20);
  for (const open of [false, false, true]) {
    expect(await alice.intent('works:schedule', { entity, open: [open, open, open, open] })).toEqual(OK);
    await world.advance({ ticks: 3 });
  }
  expect(heard(alice, 'works:gate')).toEqual([{ x: 61, y: 20, open: false }, { x: 61, y: 20, open: true }]);
  expect(heard(far, 'works:gate')).toEqual([]);
});

scenario('a weir sprays while water runs over it and a wheel while it turns', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  taught(world, alice);
  give(world, alice, { weir_boards: 1, wheel_kit: 1 });
  const { water, ground, works } = use(world);
  const map = startMap(world);
  const emits = (id: EntityId | undefined) => (id === undefined ? undefined : (map.entities.get(id, Emitters)?.ids ?? []));
  const [x, y] = [200, riverRow(200)];
  await go(world, 'alice', x, y);
  expect(await alice.intent('works:place', { x, y, kit: 'watershed:weir_boards' })).toEqual(OK);
  await world.advance({ seconds: 10 });
  expect(emits(works.at(map, x, y))).toEqual(['watershed:fx_weir_spill']);

  // A walled race on common land, level with the wheel above it and two lower below.
  const [a, b] = [250, 215];
  await go(world, 'alice', a, b + 1);
  expect(await alice.intent('works:place', { x: a, y: b, kit: 'watershed:wheel_kit' })).toEqual(OK);
  const wheel = works.at(map, a, b);
  await world.advance({ seconds: 2 });
  expect(emits(wheel)).toEqual([]);
  const top = ground.height(map, a, b) ?? 0;
  for (let j = b - 2; j <= b + 2; j++) for (const i of [a - 1, a, a + 1]) ground.setHeight(map, i, j, i !== a || Math.abs(j - b) === 2 ? top + 5 : j > b ? top - 2 : top);
  for (let n = 0; n < 8; n++) {
    water.setPails(map, a, b - 1, 0);
    water.setPails(map, a, b, 16);
    water.setPails(map, a, b + 1, 0);
    await world.advance({ ticks: 40 });
  }
  expect(emits(wheel)).toEqual(['watershed:fx_wheel_splash']);
  for (let j = b - 1; j <= b + 1; j++) water.setPails(map, a, j, 0);
  await world.advance({ seconds: 15 });
  expect(emits(wheel)).toEqual([]);
});
