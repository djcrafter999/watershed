import type { Bot } from '@flagstone-engine/bots';
import { headlessClient, rasterizeEffects } from '@flagstone-engine/client';
import { inventoryModule } from '@flagstone-engine/inventory/shared';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { Field } from '../modules/ground/field.ts';
import { ground as groundClient } from '../modules/ground/client.ts';
import { outside } from '../modules/crops/grow.ts';
import { DIGITS_SPRITE, FITS, OTHERS, OWN, surveyItems } from '../modules/survey/draw.ts';
import { MARKS_SPRITE } from '../modules/ground/marks.ts';
import { readingText, type Reading } from '../modules/survey/shared.ts';
import { blank } from '../tools/png.ts';
import { plots, QUARRY, wendValley } from '../tools/wend.ts';
import { give, idOf, onSlope, openGame, slope, taught } from './support/game.ts';
import { decode, expectGolden } from './support/golden.ts';

const groundOf = (world: TestWorld) => world.server.modules.use('ground');
const count = (world: TestWorld, bot: Bot, item: string) => world.server.modules.use('inventory').count(idOf(bot), `watershed:${item}`);
/** Work, and the time it takes. */
async function work(world: TestWorld, bot: Bot, intent: string, data: object) {
  const r = await bot.intent(intent, data);
  await world.advance({ ticks: 31 });
  return r;
}

scenario('turf and stone are used up on bare made ground and change its look, and go nowhere else', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  await world.advance({ ticks: 1 });
  const ground = groundOf(world);
  const map = slope(world);
  const { x, y } = alice.self();
  const h = ground.height(map, x, y) ?? 0;
  const lay = (dx: number, dy: number, what: 'turf' | 'stone') => work(world, alice, 'ground:cover', { x: x + dx, y: y + dy, with: what });
  ground.setHeight(map, x + 1, y, h + 2);
  ground.setHeight(map, x, y + 1, (ground.height(map, x, y + 1) ?? 0) + 1);
  ground.setHeight(map, x - 1, y, h - 1);
  expect(await lay(1, 0, 'turf')).toEqual({ ok: false, code: 'no_turf' });
  expect(await lay(1, 0, 'stone')).toEqual({ ok: false, code: 'no_stone' });
  give(world, alice, { turf: 3, stone: 3, spade: 1 });
  expect(await lay(1, 0, 'turf')).toEqual({ ok: true });
  expect(await lay(0, 1, 'stone')).toEqual({ ok: true });
  expect(ground.look(map, x + 1, y)).toBe('watershed:tile_turfed');
  expect(ground.look(map, x, y + 1)).toBe('watershed:tile_faced');
  expect(ground.height(map, x + 1, y)).toBe(h + 2);
  for (const what of ['turf', 'stone'] as const) {
    expect(await lay(0, 0, what)).toEqual({ ok: false, code: 'not_made' }); // original
    expect(await lay(-1, 0, what)).toEqual({ ok: false, code: 'not_made' }); // dug
    expect(await lay(1, 0, what)).toEqual({ ok: false, code: 'covered' });
  }
  expect([count(world, alice, 'turf'), count(world, alice, 'stone')]).toEqual([2, 2]);
  // The spade goes through the turf, and the earth under it is bare.
  expect(await work(world, alice, 'ground:dig', { x: x + 1, y })).toEqual({ ok: true });
  expect(ground.look(map, x + 1, y)).toBe('watershed:tile_made');
  // Both looks are still there after a restart.
  await world.advance({ seconds: 11 });
  world.restart();
  await world.advance({ ticks: 1 });
  expect(groundOf(world).look(slope(world), x, y + 1)).toBe('watershed:tile_faced');
});

scenario('the Quarry Face gives stone and keeps its height; digging anywhere else gives none', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  taught(world, alice);
  give(world, alice, { spade: 1, earth: 1 });
  world.command(`teleport alice ${QUARRY.x} ${QUARRY.y + QUARRY.h}`);
  await world.advance({ ticks: 2 });
  const ground = groundOf(world);
  const face = { x: QUARRY.x, y: QUARRY.y + QUARRY.h - 1 };
  const before = ground.height(slope(world), face.x, face.y);
  for (let n = 1; n <= 8; n++) {
    expect(await work(world, alice, 'ground:dig', face)).toEqual({ ok: true });
    expect(count(world, alice, 'stone')).toBe(n);
  }
  expect(ground.height(slope(world), face.x, face.y)).toBe(before);
  expect(await work(world, alice, 'ground:tip', face)).toEqual({ ok: false, code: 'quarry' });
  expect(await work(world, alice, 'ground:dig', { x: face.x, y: face.y + 1 })).toEqual({ ok: true });
  expect([count(world, alice, 'stone'), count(world, alice, 'earth')]).toEqual([8, 2]);
});

test('the Quarry Face is 12 tiles long, on common land and clear of the streams', () => {
  const valley = wendValley();
  const field = new Field(valley, plots().map((p) => ({ x: p.x, y: p.y, w: 16, h: 12 })));
  const face = [...field.quarry.keys()].filter((i) => field.quarry[i] === 1);
  expect(face).toHaveLength(24);
  expect(face.filter((i) => field.common[i] !== 1 || (field.downstream[i] ?? 0) >= 0)).toEqual([]);
  expect(field.common.filter((c) => c === 0)).toHaveLength(60 * 16 * 12);
});

const readings = (bot: Bot) => bot.events().filter((e) => e.name === 'survey:reading').map((e) => e.data as Reading);

scenario('the staff reads height, pails and flow, and names the last hand with its valley day', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  const { x, y } = alice.self();
  world.command(`teleport bob ${x + 1} ${y}`);
  await world.advance({ ticks: 2 });
  give(world, alice, { spade: 1 });
  give(world, bob, { spade: 1, survey_staff: 1, earth: 2 });
  const at = { x, y: y + 1 };
  const read = async () => {
    expect(await bob.intent('survey:read', at)).toEqual({ ok: true });
    await world.advance({ ticks: 1 });
    return readings(bob).at(-1);
  };
  expect(await alice.intent('survey:read', at)).toEqual({ ok: false, code: 'no_staff' });
  expect(await bob.intent('survey:read', { x: x + 4, y })).toEqual({ ok: false, code: 'too_far' });
  const h = groundOf(world).height(slope(world), at.x, at.y) ?? 0;
  expect(await read()).toEqual({ ...at, height: h, change: 0, pails: 0, flow: 0, hand: null });

  expect(await work(world, alice, 'ground:dig', at)).toEqual({ ok: true });
  expect(await work(world, alice, 'ground:dig', at)).toEqual({ ok: true });
  expect(await read()).toMatchObject({ height: h - 2, change: -2, hand: { name: 'alice', day: 'spring day 1, year 1' } });
  world.command('valleyclock:clock 200');
  await world.advance({ ticks: 1 });
  expect(await read()).toMatchObject({ hand: { name: 'alice', day: 'spring day 1, year 1' } });
  expect(await work(world, bob, 'ground:tip', at)).toEqual({ ok: true });
  world.server.modules.use('water').setPails(slope(world), at.x, at.y, 5);
  const now = await read();
  expect(now).toMatchObject({ height: h - 1, change: -1, hand: { name: 'bob', day: 'summer day 2, year 1' } });
  expect(now?.pails).toBeGreaterThan(0);
  expect(readings(alice)).toEqual([]);

  // The hands are saved with the ground.
  await world.advance({ seconds: 11 });
  world.restart();
  await world.advance({ ticks: 1 });
  expect(groundOf(world).hand(slope(world), at.x, at.y)).toEqual({ name: 'bob', day: 8 });
  // Back at its original height a tile is not worked, and has no hand.
  groundOf(world).setHeight(slope(world), at.x, at.y, h);
  expect(groundOf(world).hand(slope(world), at.x, at.y)).toBeUndefined();
});

test('the reading in words', () => {
  const r: Reading = { x: 1, y: 1, height: 14, change: 2, pails: 6, flow: 4, hand: { name: 'Bob', day: 'spring day 2, year 1' } };
  expect(readingText(r)).toBe('Height 14 (2 raised), 6 pails, flow 4. Last worked by Bob, spring day 2, year 1.');
  expect(readingText({ ...r, change: 0, pails: 0, hand: null })).toBe('Height 14, dry. Nobody has worked it.');
});

scenario('at 400 worked tiles on common land the next new one is refused, and a worked one is not', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  const ground = groundOf(world);
  const map = slope(world);
  world.command('teleport alice 30 60');
  world.command('teleport bob 31 60');
  await world.advance({ ticks: 2 });
  give(world, alice, { spade: 1, hand_barrow: 1, earth: 3 });
  give(world, bob, { spade: 1, hand_barrow: 1 });
  const height = (x: number, y: number) => ground.height(map, x, y) ?? 0;
  const worked = () => [ground.workedBy(map, 'alice'), ground.workedBy(map, 'bob')];
  for (let n = 0; n < 399; n++) {
    const [x, y] = [60 + (n % 30), 90 + Math.floor(n / 30)];
    ground.setHeight(map, x, y, height(x, y) - 1, 'alice');
  }
  expect(worked()).toEqual([399, 0]);
  expect(await work(world, alice, 'ground:dig', { x: 30, y: 61 })).toEqual({ ok: true });
  expect(worked()).toEqual([400, 0]);
  for (const kind of ['ground:dig', 'ground:tip'])
    expect(await work(world, alice, kind, { x: 29, y: 60 })).toEqual({ ok: false, code: 'too_many_worked' });
  expect(await work(world, alice, 'ground:dig', { x: 30, y: 61 })).toEqual({ ok: true });
  // Bob has his own count. A tile he works again moves to it.
  expect(await work(world, bob, 'ground:dig', { x: 30, y: 60 })).toEqual({ ok: true });
  expect(worked()).toEqual([400, 1]);
  expect(await work(world, bob, 'ground:dig', { x: 30, y: 61 })).toEqual({ ok: true });
  expect(worked()).toEqual([399, 2]);
  // Putting a tile back takes it off the count, also after a restart.
  await world.advance({ seconds: 11 });
  world.restart();
  await world.advance({ ticks: 1 });
  const again = { ground: groundOf(world), map: slope(world) };
  expect(again.ground.workedBy(again.map, 'alice')).toBe(399);
  again.ground.setHeight(again.map, 30, 60, height(30, 60) + 1);
  expect(again.ground.workedBy(again.map, 'bob')).toBe(1);
});

scenario('worked tiles inside a plot are not counted', async (t) => {
  const world = await t.startGame(await openGame());
  await world.advance({ ticks: 1 });
  const ground = groundOf(world);
  const map = slope(world);
  const p = plots()[0] ?? { x: 0, y: 0 };
  expect(ground.setHeight(map, p.x + 2, p.y + 2, (ground.height(map, p.x + 2, p.y + 2) ?? 0) + 1, 'alice')).toBe(true);
  expect(ground.workedBy(map, 'alice')).toBe(0);
  expect(ground.hand(map, p.x + 2, p.y + 2)?.name).toBe('alice');
});

scenario('the client knows whose worked tile it is', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  await world.advance({ seconds: 1 });
  const ground = groundOf(world);
  ground.setHeight(slope(world), 60, 9, 20, 'bob');
  await world.advance({ ticks: 2 });
  const fresh = await world.bot('carol'); // gets it in the chunk, not as a change
  await world.advance({ seconds: 1 });
  for (const bot of [alice, fresh]) {
    const client = headlessClient({ content: { tickRate: 20 } as never, modules: [inventoryModule, groundClient], only: ['ground'] });
    for (const m of bot.received) client.receive(m);
    expect(client.use('ground').hand(60, 9)).toBe('bob');
    expect(client.use('ground').hand(61, 9)).toBeUndefined();
  }
});

test('the overlay draws the height of each tile, and tints own and others\' worked ground', () => {
  const heights = [
    [0, 7, 12],
    [19, 23, 34],
    [40, 45, 48],
  ];
  const world = surveyItems(
    { height: (x, y) => heights[y]?.[x], whose: (x, y) => (x === 1 && y === 1 ? 'own' : x === 2 && y === 1 ? 'other' : undefined) },
    { x0: 0, y0: 0, x1: 3, y1: 3 },
  );
  expect(world.filter((i) => i.kind === 'sprite' && i.sprite === DIGITS_SPRITE).map((i) => i.kind === 'sprite' && i.frame)).toEqual(heights.flat());
  // Each tint has a sign of its own as well.
  const signs = world.flatMap((i) => (i.kind === 'sprite' && i.sprite === MARKS_SPRITE ? [i.frame] : []));
  expect(signs).toHaveLength(2);
  expect(new Set(signs).size).toBe(2);
  expect(world.filter((i) => i.kind === 'rect').map((i) => [i.x, i.y, i.color])).toEqual([[1, 1, OWN], [2, 1, OTHERS]]);
  const img = blank(96, 96, [116, 164, 88]);
  const sheet = decode(readFileSync(new URL('../content/sprites/survey_digits.png', import.meta.url)));
  const view = { zoom: 1, originX: 0, originY: 0, width: 96, height: 96 };
  rasterizeEffects(img, { floor: 0, world, light: null, screen: [] }, {
    view,
    tileSize: 32,
    frame: (sprite, n) => (sprite === DIGITS_SPRITE ? { image: sheet, sx: n * 20, sy: 0, width: 20, height: 16 } : undefined),
  });
  expect(sheet.width).toBe(20 * 49);
  expectGolden('survey', img);
});

test('with barley seed chosen, tiles at wetness 1, 3 and 5 draw the three tints', () => {
  const wetness = [1, 3, 5];
  const items = surveyItems(
    { height: () => 7, whose: () => 'own', fit: (x) => Math.min(2, outside({ min: 1, max: 2 }, wetness[x] ?? 0)) },
    { x0: 0, y0: 0, x1: 3, y1: 1 },
  );
  expect(items.flatMap((i) => (i.kind === 'rect' ? [i.color] : []))).toEqual([...FITS]);
  const signs = items.flatMap((i) => (i.kind === 'sprite' && i.sprite === MARKS_SPRITE ? [i.frame] : []));
  expect(new Set(signs).size).toBe(3);
  const img = blank(96, 32, [116, 164, 88]);
  rasterizeEffects(img, { floor: 0, world: items, light: null, screen: [] }, {
    view: { zoom: 1, originX: 0, originY: 0, width: 96, height: 32 },
    tileSize: 32,
    frame: () => undefined,
  });
  expectGolden('survey-seed', img);
});
