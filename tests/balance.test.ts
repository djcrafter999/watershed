import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { Farmer, Griefer } from '../tools/tenants.ts';
import { welcome, worldEyes } from '../tools/tenants-world.ts';
import { give, idOf, openFair, openGame, startMap } from './support/game.ts';

/** docs/design.md, Pacing targets. The long run behind them is `node tools/balance.ts`. */

scenario('no crop earns more than three times another per tile and valley day', async () => {
  const { content } = await openGame();
  const priceOf = (item: string): number => (content.get('items')?.get(item as never)?.value as { value?: number }).value ?? 0;
  const earns = [...(content.get('crops')?.values() ?? [])].map(({ value }) => {
    const crop = value as { id: string; seed: string; hours: number; regrowsTo?: number; harvest: { item: string; count: number } };
    // One that grows again is sown once, and has less to grow.
    const [hours, seed] = crop.regrowsTo === undefined ? [crop.hours, priceOf(crop.seed)] : [crop.hours - crop.regrowsTo, 0];
    return { crop: crop.id, coin: ((crop.harvest.count * priceOf(crop.harvest.item) - seed) * 24) / hours };
  });
  expect(earns).toHaveLength(8);
  const coins = earns.map((e) => e.coin);
  // Watercress to barley is 3 exactly.
  expect(Math.max(...coins) / Math.min(...coins), JSON.stringify(earns)).toBeLessThan(3.001);
});

scenario('what a griefer spoils beside a ditch with a full bank of wind, one writ puts back', async (t) => {
  // The flat whose ditch crosses the most common land.
  const world = await t.startGame(await openFair());
  await world.advance({ ticks: 2 });
  const eyes = worldEyes(world);
  const [anna, finn] = [await world.bot('anna', { history: 300 }), await world.bot('finn', { history: 300 })];
  await world.advance({ ticks: 2 });
  for (const bot of [anna, finn]) welcome(world, bot);
  give(world, anna, { wheelbarrow: 1 });
  await world.advance({ ticks: 2 });
  const farmer = new Farmer(anna, eyes, 33);
  const griefer = new Griefer(finn, eyes, 38);
  griefer.victim = farmer;
  await farmer.visit();

  const m = world.server.modules;
  const map = startMap(world);
  const [ground, clock, tenancy] = [m.use('ground'), m.use('valleyclock'), m.use('tenancy')];
  expect((await griefer.visit()).dug).toBeGreaterThanOrEqual(88);
  const spoiled = (): { x: number; y: number; by: number }[] => {
    const field = ground.field(map);
    if (field === undefined) return [];
    return [...field.heights.keys()].flatMap((i) => {
      const [x, y] = [i % field.width, Math.floor(i / field.width)];
      const by = (field.heights[i] ?? 0) - (field.original[i] ?? 0);
      return by !== 0 && ground.hand(map, x, y)?.name === 'finn' ? [{ x, y, by }] : [];
    });
  };
  const all = spoiled();
  expect(all.length).toBeGreaterThan(12);

  // The notice goes on the tile in the middle, and nobody answers it.
  const furthest = (at: { x: number; y: number }): number => Math.max(...all.map((s) => Math.max(Math.abs(s.x - at.x), Math.abs(s.y - at.y))));
  const named = all.reduce((best, s) => (furthest(s) < furthest(best) ? s : best));
  await farmer.go(named, 1);
  expect(await anna.intent('board:pin', { x: named.x, y: named.y })).toEqual({ ok: true });
  clock.pass(6 * 24);
  await world.advance({ ticks: 3 });
  expect(m.use('board').writs()).toHaveLength(1);

  const wind = tenancy.wind(idOf(anna));
  const height = (x: number, y: number): number => ground.height(map, x, y) ?? 0;
  const first = (at: { x: number; y: number }): number => ground.field(map)?.original[at.y * map.map.meta.width + at.x] ?? 0;
  for (let turn = 0; turn < 200; turn++) {
    const left = all.filter((s) => height(s.x, s.y) !== first(s));
    // Dig a bank while the barrow has room, fill a hole while there is earth.
    const earth = farmer.count('earth');
    // The griefer tipped some of the earth of its holes into the ditch: that much comes from the farmer's own land.
    if (earth === 0 && left.length > 0 && left.every((s) => height(s.x, s.y) < first(s))) give(world, anna, { earth: 1 });
    const next = left.find((s) => (height(s.x, s.y) > first(s) ? earth < 10 : farmer.count('earth') > 0));
    if (next === undefined && left.length === 0) break;
    if (next === undefined) {
      await world.advance({ ticks: 1 });
      continue;
    }
    expect(await farmer.go(next, 1)).toBe(true);
    expect(await anna.intent('board:restore', { x: next.x, y: next.y })).toEqual({ ok: true });
    await world.advance({ ticks: 31 });
  }
  expect(spoiled()).toEqual([]);
  expect(all.filter((s) => height(s.x, s.y) !== first(s))).toEqual([]);
  expect(tenancy.wind(idOf(anna))).toBeGreaterThanOrEqual(wind);
}, 60_000);
