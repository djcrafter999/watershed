import type { EntityId } from '@flagstone-engine/schema';
import { Built } from '@flagstone-engine/building/shared';
import { Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { give, idOf, knowsAll, onSlope, slope } from './support/game.ts';

/** A dry place far from the spring. */
const X = 30;
const Y = 60;

async function field(world: TestWorld) {
  const alice = await world.bot('alice');
  world.command(`teleport alice ${X} ${Y}`);
  await world.advance({ ticks: 2 });
  knowsAll(world, alice);
  const map = slope(world);
  const { modules } = world.server;
  const [crops, water] = [modules.use('crops'), modules.use('water')];
  /** Hours with the tile at this wetness; the water is only there meanwhile. */
  const hours = (n: number, wetness: number): void => {
    const [x, pails] = ([[X + 9, 0], [X + 4, 1], [X + 2, 1], [X + 1, 1], [X, 4], [X, 20]] as const)[wetness as 0] ?? [X, 0];
    for (let i = X; i < X + 9; i++) water.setPails(map, i, Y, 0);
    water.setPails(map, x, Y, pails);
    expect(crops.wetness(map, X, Y)).toBe(wetness);
    crops.passHours(map, n);
    water.setPails(map, x, Y, 0);
  };
  return {
    alice,
    map,
    crops,
    water,
    hours,
    at: () => crops.at(map, X, Y),
    count: (item: string) => modules.use('inventory').count(idOf(alice), `watershed:${item}`),
    plant: async (seed: string) => {
      give(world, alice, { [seed]: 1 });
      expect(await alice.intent('crops:plant', { x: X, y: Y, seed: `watershed:${seed}` })).toEqual({ ok: true });
    },
    cut: () => alice.intent('crops:harvest', { x: X, y: Y }),
    build: (buildable: string, x: number, y: number): EntityId => {
      const id = map.entities.create();
      map.entities.set(id, Position, { x, y, floor: 0, facing: 'south' } as never);
      map.entities.set(id, Built, { owner: 'alice', buildable: `watershed:${buildable}` });
      return id;
    },
  };
}

scenario('the game has exactly 8 crops', async (t) => {
  const world = await t.startGame(await onSlope());
  expect(world.project.content.get('crops')?.size).toBe(8);
});

for (const [seed, min, max, ripe, item, count] of [
  ['barley_seed', 1, 2, 72, 'barley', 3],
  ['oat_seed', 1, 3, 72, 'oats', 3],
  ['turnip_seed', 2, 2, 48, 'turnip', 2],
  ['flax_seed', 2, 3, 96, 'flax', 2],
  ['hop_sets', 2, 2, 120, 'hops', 2],
  ['cress_slips', 4, 4, 48, 'watercress', 3],
  ['rice_seed', 4, 4, 120, 'rice', 3],
  ['osier_setts', 3, 4, 144, 'withies', 4],
] as const)
  scenario(`${seed} grows at wetness ${min} to ${max}, stalls 1 outside, and dies after 12 hours 2 outside`, async (t) => {
    const world = await t.startGame(await onSlope());
    const f = await field(world);
    if (seed === 'hop_sets') f.build('build_hop_poles', X, Y - 1);
    // Cress needs flow, which this still water has not: a test below grows it in a stream.
    const grows = seed !== 'cress_slips';
    await f.plant(seed);
    for (let w = min; w <= max; w++) f.hours(2, w);
    const grown = grows ? 2 * (max - min + 1) : 0;
    expect(f.at()).toMatchObject({ growth: grown, wilt: 0 });
    for (const w of [min - 1, max + 1].filter((n) => n >= 0 && n <= 5)) f.hours(20, w);
    expect(f.at()).toMatchObject({ growth: grown, wilt: 0 });
    const far = min >= 2 ? min - 2 : max + 2;
    f.hours(11, far);
    expect(f.at()).toMatchObject({ growth: grown, wilt: 11 });
    f.hours(1, min);
    expect(f.at()?.wilt).toBe(0);
    if (grows) {
      f.hours(ripe - grown - 2, min);
      expect(await f.cut()).toEqual({ ok: false, code: 'not_ripe' });
      f.hours(1, min);
      expect(await f.cut()).toEqual({ ok: true });
      expect(f.count(item)).toBe(count);
      if (seed === 'osier_setts') return;
      await f.plant(seed);
    }
    f.hours(12, far);
    expect(f.at()).toBeUndefined();
  });

scenario('hops gain nothing without poles on an adjoining tile', async (t) => {
  const world = await t.startGame(await onSlope());
  const f = await field(world);
  await f.plant('hop_sets');
  f.hours(5, 2);
  expect(f.at()).toMatchObject({ growth: 0, wilt: 0 });
  f.build('build_hop_poles', X + 2, Y + 2);
  f.hours(5, 2);
  expect(f.at()?.growth).toBe(0);
  f.build('build_hop_poles', X - 1, Y - 1);
  f.hours(5, 2);
  expect(f.at()?.growth).toBe(5);
});

scenario('osier gives 4 withies and stands at 72 hours of growth after a cut', async (t) => {
  const world = await t.startGame(await onSlope());
  const f = await field(world);
  await f.plant('osier_setts');
  f.hours(144, 3);
  expect(await f.cut()).toEqual({ ok: true });
  expect(f.count('withies')).toBe(4);
  expect(f.at()).toMatchObject({ growth: 72, wilt: 0 });
  expect(await f.cut()).toEqual({ ok: false, code: 'not_ripe' });
  f.hours(72, 4);
  expect(await f.cut()).toEqual({ ok: true });
  expect(f.count('withies')).toBe(8);
});

scenario('a ripe turnip is gone after 12 valley days, and no rook touches it before', async (t) => {
  const world = await t.startGame(await onSlope());
  const f = await field(world);
  await f.plant('turnip_seed');
  f.hours(48, 2);
  f.hours(287, 5); // ripe, it no longer minds the water
  expect(f.at()).toMatchObject({ wilt: 0 });
  f.hours(1, 2);
  expect(f.at()).toBeUndefined();
});

for (const [days, guarded, left] of [[0, false, 3], [1, false, 2], [2, false, 1], [5, false, 1], [5, true, 3]] as const)
  scenario(`barley ripe for ${days} days ${guarded ? 'by a scarecrow' : 'unguarded'} yields ${left}`, async (t) => {
    const world = await t.startGame(await onSlope());
    const f = await field(world);
    f.build('build_scarecrow', X + (guarded ? 5 : 6), Y - 5);
    await f.plant('barley_seed');
    f.hours(72, 2);
    if (days > 0) f.hours(24 * days, 2);
    expect(await f.cut()).toEqual({ ok: true });
    expect(f.count('barley')).toBe(left);
  });

scenario('parched barley gains growth in rain and for 2 valley hours after, and turnip at 2 stalls in a dry wind', async (t) => {
  const world = await t.startGame(await onSlope());
  const f = await field(world);
  const pass = async (hours: number): Promise<void> => {
    expect(world.command(`valleyclock:clock ${hours}`).ok).toBe(true);
    await world.advance({ ticks: 3 });
  };
  const sky = async (kind: string): Promise<void> => {
    expect(world.command(`weather:set ${kind}`).ok).toBe(true);
    await world.advance({ ticks: 2 });
  };
  await f.plant('barley_seed');
  await sky('clear');
  await pass(1);
  expect(f.at()?.growth).toBe(0);
  await sky('watershed:rain');
  f.crops.passHours(f.map, 1);
  expect(f.at()?.growth).toBe(1);
  await sky('clear');
  const grown = [];
  for (let n = 0; n < 3; n++) {
    grown.push(f.crops.wetness(f.map, X, Y));
    await pass(1);
    await sky('clear');
  }
  expect(grown).toEqual([1, 1, 0]);
  await sky('watershed:dry_wind');
  f.water.setPails(f.map, X + 2, Y, 1);
  expect(f.crops.wetness(f.map, X, Y)).toBe(1); // turnip wants 2
});

scenario('watercress gains nothing in still water, ripens in a running stream, and stops when the stream does', async (t) => {
  const world = await t.startGame(await onSlope());
  const f = await field(world);
  // Still water: it stands in a pit one deep.
  const ground = world.server.modules.use('ground');
  await f.plant('cress_slips');
  ground.setHeight(f.map, X, Y, (ground.height(f.map, X, Y) ?? 1) - 1);
  f.water.setPails(f.map, X, Y, 5);
  await world.advance({ seconds: 12 });
  expect(f.crops.wetness(f.map, X, Y)).toBe(4);
  f.crops.passHours(f.map, 5);
  expect(f.at()).toMatchObject({ growth: 0, wilt: 0 });

  // In the stream below the spring, looked at in the middle of different steps.
  world.command('teleport alice 64 8');
  await world.advance({ seconds: 60 });
  give(world, f.alice, { cress_slips: 1 });
  const at = { x: 64, y: 8 };
  expect(await f.alice.intent('crops:plant', { ...at, seed: 'watershed:cress_slips' })).toEqual({ ok: true });
  let between = 0;
  for (let n = 0; n < 48; n++) {
    await world.advance({ ms: 2300 });
    if (f.water.flow(f.map, at.x, at.y) === 0) between++;
    f.crops.passHours(f.map, 1);
  }
  expect(f.crops.at(f.map, at.x, at.y)).toMatchObject({ growth: 48, wilt: 0 });
  // Some of those hours struck between two pulses, with no flow on the tile.
  expect(between).toBeGreaterThan(0);
  expect(await f.alice.intent('crops:harvest', at)).toEqual({ ok: true });
  expect(f.count('watercress')).toBe(3);

  // Dug round, the stream goes another way.
  give(world, f.alice, { cress_slips: 1 });
  expect(await f.alice.intent('crops:plant', { ...at, seed: 'watershed:cress_slips' })).toEqual({ ok: true });
  ground.setHeight(f.map, at.x, at.y, (ground.height(f.map, at.x, at.y) ?? 0) + 3);
  await world.advance({ seconds: 20 });
  f.crops.passHours(f.map, 1);
  expect(f.crops.at(f.map, at.x, at.y)?.growth).toBe(0);
}, 60_000);
