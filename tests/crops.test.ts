import type { Bot } from '@flagstone-engine/bots';
import { headlessClient } from '@flagstone-engine/client';
import { inventoryModule } from '@flagstone-engine/inventory/shared';
import { clientContent } from '@flagstone-engine/server';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { crops as cropsClient } from '../modules/crops/client.ts';
import { valleyclock as valleyclockClient } from '../modules/valleyclock/client.ts';
import { water as waterClient } from '../modules/water/client.ts';
import { cropItems, stageOf } from '../modules/crops/draw.ts';
import { CropSchema, packCrops, unpackCrops } from '../modules/crops/shared.ts';
import { ground as groundClient } from '../modules/ground/client.ts';
import { blank } from '../tools/png.ts';
import { give, idOf, knowsAll, onSlope, slope } from './support/game.ts';
import { drawWorld, expectGolden } from './support/golden.ts';

const BARLEY = 'watershed:crop_barley';
const RICE = 'watershed:crop_rice';
/** A dry place far from the spring. */
const FIELD = { x: 30, y: 60 };

/** Alice with seed at the dry field, and the crops' hours by command, which leaves the water as the test put it. */
async function field(world: TestWorld) {
  const alice = await world.bot('alice');
  world.command(`teleport alice ${FIELD.x} ${FIELD.y}`);
  await world.advance({ ticks: 2 });
  give(world, alice, { barley_seed: 5, rice_seed: 5 });
  knowsAll(world, alice);
  const map = slope(world);
  const crops = world.server.modules.use('crops');
  return {
    alice,
    map,
    crops,
    water: world.server.modules.use('water'),
    count: (item: string) => world.server.modules.use('inventory').count(idOf(alice), `watershed:${item}`),
    hours: (n: number) => expect(world.command(`crops:hours ${n}`).ok).toBe(true),
  };
}
const plant = (bot: Bot, x: number, y: number, seed: string) => bot.intent('crops:plant', { x, y, seed: `watershed:${seed}` });

scenario('wetness is 5 at 8 pails, 4 at 1 to 7, 3 beside water, 2 within 2 tiles, 1 within 4, else 0', async (t) => {
  const world = await t.startGame(await onSlope());
  const { crops, water, map } = await field(world);
  const { x, y } = FIELD;
  for (const [pails, wetness] of [[255, 5], [8, 5], [7, 4], [1, 4]] as const) {
    water.setPails(map, x, y, pails);
    expect(crops.wetness(map, x, y)).toBe(wetness);
  }
  const by = [4, 3, 2, 1, 1, 0, 0];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1]] as const)
    expect(by.map((_, r) => crops.wetness(map, x + dx * r, y + dy * r))).toEqual(by);
  // Off the diagonal the longer side counts.
  expect(crops.wetness(map, x + 4, y + 1)).toBe(1);
  expect(crops.wetness(map, x + 5, y + 1)).toBe(0);
});

scenario('barley at wetness 1 ripens after 72 valley hours and gives 3 barley', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, crops, water, map, count, hours } = await field(world);
  const { x, y } = FIELD;
  water.setPails(map, x + 4, y, 1);
  expect(crops.wetness(map, x, y)).toBe(1);
  expect(await plant(alice, x, y, 'barley_seed')).toEqual({ ok: true });
  expect(count('barley_seed')).toBe(4);
  water.setPails(map, x + 4, y, 1); // the tick ran: put the water where it was
  hours(71);
  expect(crops.at(map, x, y)).toEqual({ crop: BARLEY, growth: 71, wilt: 0 });
  expect(await alice.intent('crops:harvest', { x, y })).toEqual({ ok: false, code: 'not_ripe' });
  water.setPails(map, x + 4, y, 1);
  hours(1);
  expect(await alice.intent('crops:harvest', { x, y })).toEqual({ ok: true });
  expect(count('barley')).toBe(3);
  expect(crops.at(map, x, y)).toBeUndefined();
  expect(await alice.intent('crops:harvest', { x, y })).toEqual({ ok: false, code: 'no_crop' });
});

scenario('rice at wetness 1 dies after 12 valley hours', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, crops, water, map, hours, count } = await field(world);
  const { x, y } = FIELD;
  expect(await plant(alice, x, y, 'rice_seed')).toEqual({ ok: true });
  water.setPails(map, x + 4, y, 1);
  expect(crops.wetness(map, x, y)).toBe(1);
  hours(11);
  expect(crops.at(map, x, y)).toEqual({ crop: RICE, growth: 0, wilt: 11 });
  hours(1);
  expect(crops.at(map, x, y)).toBeUndefined();
  expect(count('rice')).toBe(0);
  expect(count('rice_seed')).toBe(4);
});

scenario('rice in 4 pails ripens after 120 valley hours and gives 3 rice', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, crops, water, map, count, hours } = await field(world);
  const { x, y } = FIELD;
  expect(await plant(alice, x, y, 'rice_seed')).toEqual({ ok: true });
  water.setPails(map, x, y, 4);
  hours(119);
  expect(crops.at(map, x, y)?.growth).toBe(119);
  expect(await alice.intent('crops:harvest', { x, y })).toEqual({ ok: false, code: 'not_ripe' });
  water.setPails(map, x, y, 4);
  hours(1);
  expect(await alice.intent('crops:harvest', { x, y })).toEqual({ ok: true });
  expect(count('rice')).toBe(3);
});

scenario('a crop 1 outside its range gains nothing and does not wilt; an hour in range resets the wilt', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, crops, water, map, hours } = await field(world);
  const { x, y } = FIELD;
  expect(await plant(alice, x, y, 'barley_seed')).toEqual({ ok: true });
  const at = () => crops.at(map, x, y);
  // Barley grows at 1 and 2: 0 and 3 are 1 outside, 4 is 2 outside.
  expect(crops.wetness(map, x, y)).toBe(0);
  hours(20);
  expect(at()).toEqual({ crop: BARLEY, growth: 0, wilt: 0 });
  water.setPails(map, x, y, 3);
  hours(5);
  expect(at()).toEqual({ crop: BARLEY, growth: 0, wilt: 5 });
  water.setPails(map, x, y, 0);
  water.setPails(map, x + 1, y, 1);
  expect(crops.wetness(map, x, y)).toBe(3);
  hours(5);
  expect(at()).toEqual({ crop: BARLEY, growth: 0, wilt: 5 });
  water.setPails(map, x + 1, y, 0);
  water.setPails(map, x + 2, y, 1);
  hours(1);
  expect(at()).toEqual({ crop: BARLEY, growth: 1, wilt: 0 });
});

scenario('a valley hour is 10 minutes, and every crop gets each hour once', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, crops, map } = await field(world);
  // A pit whose water stays: moist ground two tiles off, in this chunk and the next.
  const ground = world.server.modules.use('ground');
  const water = world.server.modules.use('water');
  const { x, y } = FIELD; // x 30 and 31 are in one chunk, 32 in the next
  const h = ground.height(map, x, y + 3) ?? 0;
  ground.setHeight(map, x + 1, y + 3, h - 6);
  water.setPails(map, x + 1, y + 3, 40);
  expect(await alice.moveTo(x + 1, y)).toEqual({ ok: true });
  for (const at of [x, x + 1, x + 2]) expect(await plant(alice, at, y + 1, 'barley_seed')).toEqual({ ok: true });
  const growth = () => [x, x + 1, x + 2].map((at) => crops.at(map, at, y + 1)?.growth);
  await world.advance({ ticks: 12_000 - world.tick - 5 });
  expect(growth()).toEqual([0, 0, 0]);
  await world.advance({ ticks: 40 });
  expect(growth()).toEqual([1, 1, 1]);
}, 60_000);

scenario('planting is refused far off, on a crop, without the seed and with something else', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, count } = await field(world);
  const { x, y } = FIELD;
  expect(await plant(alice, x + 2, y, 'barley_seed')).toEqual({ ok: false, code: 'too_far' });
  expect(await plant(alice, x, y, 'earth')).toEqual({ ok: false, code: 'not_a_seed' });
  expect(await plant(alice, x, y, 'barley_seed')).toEqual({ ok: true });
  expect(await plant(alice, x, y, 'rice_seed')).toEqual({ ok: false, code: 'planted' });
  expect(count('rice_seed')).toBe(5);
  world.server.modules.use('inventory').take(idOf(alice), 'watershed:rice_seed', 5);
  expect(await plant(alice, x + 1, y, 'rice_seed')).toEqual({ ok: false, code: 'no_seed' });
});

scenario('a harvest that does not fit gives nothing and leaves the crop', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, crops, water, map, count, hours } = await field(world);
  const { x, y } = FIELD;
  expect(await plant(alice, x, y, 'barley_seed')).toEqual({ ok: true });
  water.setPails(map, x + 2, y, 1);
  hours(72);
  const inventory = world.server.modules.use('inventory');
  while (inventory.give(idOf(alice), 'watershed:spade', 1) === 0);
  expect(await alice.intent('crops:harvest', { x, y })).toEqual({ ok: false, code: 'bag_full' });
  expect(count('barley')).toBe(0);
  expect(crops.at(map, x, y)?.growth).toBe(72);
});

scenario('the client gets the crops near it, and tool 3 plants and cuts', async (t) => {
  const world = await t.startGame(await onSlope());
  const { alice, water, map, hours } = await field(world);
  const { x, y } = FIELD;
  const client = headlessClient({
    content: clientContent(world.project, 1, { crops: CropSchema }),
    modules: [inventoryModule, groundClient, valleyclockClient, waterClient, cropsClient],
    only: ['ground', 'valleyclock', 'water', 'crops'],
  });
  let read = 0;
  const receive = () => {
    for (; read < alice.received.length; read++) client.receive(alice.received[read] as never);
  };
  await world.advance({ seconds: 1 });
  receive();
  await client.use('ground').tools.use(3, { x, y });
  expect(client.sent.at(-1)).toMatchObject({ name: 'crops:plant', data: { x, y, seed: 'watershed:barley_seed' } });
  await plant(alice, x, y, 'barley_seed');
  water.setPails(map, x + 2, y, 1);
  hours(72);
  await world.advance({ ticks: 2 });
  receive();
  await client.use('ground').tools.use(3, { x, y });
  expect(client.sent.at(-1)).toMatchObject({ name: 'crops:harvest', data: { x, y } });
});

test('crops come through the packing as they went in', () => {
  const all = new Map([
    [0, { crop: RICE, growth: 0, wilt: 11 }],
    [31, { crop: BARLEY, growth: 72, wilt: 0 }],
    [1023, { crop: RICE, growth: 4095, wilt: 1 }],
  ]);
  expect(unpackCrops(packCrops(all))).toEqual(all);
});

test('every crop and stage draws its own frame, and a wilting plant shows what ails it', () => {
  const crops = ['barley', 'rice', 'oats', 'turnip', 'flax', 'hops', 'cress', 'osier'].map((c) => `watershed:crop_${c}`);
  const grown = [0, 0.3, 0.6, 0.99, 1];
  expect(grown.map(stageOf)).toEqual([0, 1, 2, 3, 4]);
  const wilting = (['parched', 'drowned'] as const).flatMap((from) => [false, true].map((far) => ({ from, far })));
  const at = (x: number, y: number) => {
    const crop = crops[y];
    const g = grown[x];
    if (crop !== undefined && g !== undefined) return { crop, grown: g, afloat: crop.endsWith('rice') || crop.endsWith('cress') };
    const w = wilting[x];
    return y === crops.length && w !== undefined ? { crop: 'watershed:crop_barley', grown: 0.6, afloat: false, wilting: w } : undefined;
  };
  const img = blank(5 * 32, 9 * 32, [116, 164, 88]);
  drawWorld(img, cropItems({ crop: at, covered: () => false }, { x0: 0, y0: 0, x1: 5, y1: 9 }));
  const tile = (x: number, y: number): string =>
    Array.from({ length: 32 }, (_, j) => Buffer.from(img.data.subarray(((y * 32 + j) * img.width + x * 32) * 4, ((y * 32 + j) * img.width + x * 32 + 32) * 4)).toString('hex')).join('');
  const seen = Array.from({ length: 44 }, (_, i) => tile(i % 5, Math.floor(i / 5)));
  expect(new Set(seen).size).toBe(44);
  expectGolden('crops', img);
});
