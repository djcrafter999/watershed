import { headlessClient } from '@flagstone-engine/client';
import { inventoryModule } from '@flagstone-engine/inventory/shared';
import { Position, Sprite } from '@flagstone-engine/sim';
import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { ground as groundClient } from '../modules/ground/client.ts';
import { groundItems } from '../modules/ground/draw.ts';
import { DUG, GroundChunk, MADE, TURFED, FACED } from '../modules/ground/shared.ts';
import { give, idOf, onSlope, openGame, slope } from './support/game.ts';
import { blank } from '../tools/png.ts';
import { drawWorld, expectGolden, pixel } from './support/golden.ts';

scenario('every tile of the proving slope reports its original height, 24 in the north to 4 in the south', async (t) => {
  const world = await t.startGame(await onSlope());
  await world.advance({ ticks: 1 });
  const ground = world.server.modules.use('ground');
  const map = slope(world);
  const rows = Array.from({ length: 128 }, (_, y) =>
    Array.from({ length: 128 }, (_, x) => ground.height(map, x, y)),
  );
  for (const row of rows) expect(new Set(row).size).toBe(1);
  const heights = rows.map((r) => r[0] ?? -1);
  expect(heights[0]).toBe(24);
  expect(heights[127]).toBe(4);
  for (let y = 1; y < 128; y++) expect([0, 1]).toContain((heights[y - 1] ?? 0) - (heights[y] ?? 0));
  expect(ground.height(map, 128, 0)).toBeUndefined();
  expect(ground.height(map, 0, -1)).toBeUndefined();
});

scenario('a changed height is in its chunk entity, and a tile put back leaves nothing there', async (t) => {
  const world = await t.startGame(await onSlope());
  await world.advance({ ticks: 1 });
  const ground = world.server.modules.use('ground');
  const map = slope(world);
  const entity = ground.chunkEntity(map, 5);
  if (entity === undefined) throw new Error('no chunk entity');
  const saved = () => map.entities.get(entity, GroundChunk)?.worked;
  expect(saved()).toBe('');
  const h = ground.height(map, 40, 50) ?? 0;
  expect(ground.setHeight(map, 40, 50, h - 2)).toBe(true); // chunk 5: column 1, row 1
  expect(saved()).toHaveLength(4);
  expect(ground.setHeight(map, 40, 50, h)).toBe(true);
  expect(saved()).toBe('');
});

scenario('nothing can be built on a chunk entity, and none of them is drawn', async (t) => {
  // The game has no buildable yet, and no plot on the edge: add both, so only the entity is in the way.
  const project = await onSlope();
  const post = { name: 'Post', object: { sprite: 'watershed:items', animation: 'idle', blocks: true, blocksSight: false }, cost: [] };
  project.content.set('buildables', new Map([['watershed:post', { id: 'watershed:post', value: post, raw: post, file: '', path: '' }]]));
  project.maps
    .get('watershed:proving_slope')
    ?.entities.push({ id: 'edge', type: 'building_plot', x: 0, y: 0, floor: 0, props: { width: 16, height: 3 } });
  const world = await t.startGame(project);
  const alice = await world.bot('alice');
  const map = slope(world);
  const chunks = map.entities.with(GroundChunk);
  expect(chunks).toHaveLength(16);
  for (const id of chunks) {
    expect(map.entities.get(id, Position)?.y).toBe(0);
    expect(map.entities.has(id, Sprite)).toBe(false);
  }
  world.command('teleport alice 3 2');
  await world.advance({ ticks: 2 });
  expect(await alice.intent('building:claim', {})).toEqual({ ok: true });
  const place = (x: number, y: number) => alice.intent('building:place', { buildable: 'watershed:post', x, y, floor: 0 });
  expect(await place(4, 0)).toEqual({ ok: false, code: 'blocked' });
  expect(await place(4, 1)).toEqual({ ok: true });
});

scenario('a dig takes 1.5 seconds and gives 1 earth; a tip takes 1 second and uses it', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  const { ground, inventory } = { ground: world.server.modules.use('ground'), inventory: world.server.modules.use('inventory') };
  const map = slope(world);
  const { x, y } = alice.self();
  const h = ground.height(map, x + 1, y) ?? 0;
  expect(await alice.intent('ground:dig', { x: x + 1, y })).toEqual({ ok: false, code: 'no_spade' });
  give(world, alice, { spade: 1 });
  expect(await alice.intent('ground:dig', { x: x + 1, y })).toEqual({ ok: true });
  const begun = world.tick;
  expect(await alice.intent('ground:dig', { x, y })).toEqual({ ok: false, code: 'busy' });
  await world.advance({ ticks: 29 - (world.tick - begun) });
  expect(ground.height(map, x + 1, y)).toBe(h);
  await world.advance({ ticks: 1 });
  expect(ground.height(map, x + 1, y)).toBe(h - 1);
  expect(inventory.count(idOf(alice), 'watershed:earth')).toBe(1);

  expect(await alice.intent('ground:tip', { x, y: y + 1 })).toEqual({ ok: true });
  await world.advance({ ticks: 19 });
  const below = ground.height(map, x, y + 1);
  await world.advance({ ticks: 1 });
  expect(ground.height(map, x, y + 1)).toBe((below ?? 0) + 1);
  expect(inventory.count(idOf(alice), 'watershed:earth')).toBe(0);
  expect(await alice.intent('ground:tip', { x, y })).toEqual({ ok: false, code: 'no_earth' });
});

scenario('a dig two tiles away is refused, and walking off stops the work', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  give(world, alice, { spade: 1 });
  const { x, y } = alice.self();
  expect(await alice.intent('ground:dig', { x: x + 2, y })).toEqual({ ok: false, code: 'too_far' });
  expect(await alice.intent('ground:dig', { x: x - 1, y: y - 1 })).toEqual({ ok: true });
  await alice.moveTo(x + 3, y);
  await world.advance({ seconds: 2 });
  const map = slope(world);
  expect(world.server.modules.use('ground').look(map, x - 1, y - 1)).toBeNull();
  expect(alice.events().findLast((e) => e.name === 'ground:worked')?.data).toMatchObject({ stopped: 'too_far' });
});

scenario('carrying stops at 2 earth bare and 6 with the hand barrow, also from the ground', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  const inventory = world.server.modules.use('inventory');
  give(world, alice, { spade: 1 });
  const { x, y } = alice.self();
  const digUntilRefused = async (): Promise<string> => {
    for (let n = 0; n < 12; n++) {
      const r = await alice.intent('ground:dig', { x: x + (n % 3) - 1, y: y + 1 });
      if (!r.ok) return r.code;
      await world.advance({ ticks: 31 });
    }
    return 'never';
  };
  expect(await digUntilRefused()).toBe('too_much_earth');
  expect(inventory.count(idOf(alice), 'watershed:earth')).toBe(2);
  const [pile] = inventory.spawnGround(slope(world), { x, y, floor: 0 }, 'watershed:earth', 3);
  expect(await alice.intent('inventory:pickUp', { entity: pile })).toEqual({ ok: false, code: 'too_much_earth' });
  for (const data of [null, 'x', {}, { entity: 'x' }, { entity: 99999 }])
    expect((await alice.intent('inventory:pickUp', data)).ok).toBe(false);
  give(world, alice, { hand_barrow: 1 });
  expect(await alice.intent('inventory:pickUp', { entity: pile })).toEqual({ ok: true });
  expect(await digUntilRefused()).toBe('too_much_earth');
  expect(inventory.count(idOf(alice), 'watershed:earth')).toBe(6);
});

scenario('a tile goes at most 6 below and 6 above its original, and never below 0 or above 48', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  const ground = world.server.modules.use('ground');
  const inventory = world.server.modules.use('inventory');
  const map = slope(world);
  give(world, alice, { spade: 1, hand_barrow: 1 });
  const { x, y } = alice.self();
  const h = ground.height(map, x, y) ?? 0;
  for (let n = 0; n < 6; n++) {
    expect(await alice.intent('ground:dig', { x, y })).toEqual({ ok: true });
    await world.advance({ ticks: 31 });
  }
  inventory.take(idOf(alice), 'watershed:earth', 6);
  expect(await alice.intent('ground:dig', { x, y })).toEqual({ ok: false, code: 'too_deep' });
  expect(ground.height(map, x, y)).toBe(h - 6);
  give(world, alice, { earth: 7 });
  for (let n = 0; n < 6; n++) {
    expect(await alice.intent('ground:tip', { x: x + 1, y })).toEqual({ ok: true });
    await world.advance({ ticks: 21 });
  }
  expect(await alice.intent('ground:tip', { x: x + 1, y })).toEqual({ ok: false, code: 'too_high' });
  expect(ground.height(map, x + 1, y)).toBe(h + 6);
  // The south edge is 4 spits high: 0 is the floor there, though 6 below the original would be less.
  expect(ground.setHeight(map, 0, 127, 0)).toBe(true);
  expect(ground.setHeight(map, 0, 127, -1)).toBe(false);
});

scenario(
  'earth is only moved, and 500 digs and tips change no map tile',
  async (t) => {
    const world = await t.startGame(await onSlope(), { seed: 7 });
    const alice = await world.bot('alice');
    const ground = world.server.modules.use('ground');
    const inventory = world.server.modules.use('inventory');
    const map = slope(world);
    give(world, alice, { spade: 1, hand_barrow: 1 });
    await world.advance({ ticks: 1 });
    const f = ground.field(map);
    if (f === undefined) throw new Error('no ground');
    const total = () =>
      f.heights.reduce((n, h, i) => n + h - (f.original[i] ?? 0), 0) + inventory.count(idOf(alice), 'watershed:earth');
    const { x, y } = alice.self();
    let done = 0;
    for (let n = 0; done < 500 && n < 3000; n++) {
      const at = { x: x + world.server.world.rng.int(-1, 1), y: y + world.server.world.rng.int(-1, 1) };
      const work = world.server.world.rng.int(0, 1) === 0 ? 'ground:dig' : 'ground:tip';
      const r = await alice.intent(work, at);
      if (!r.ok) continue;
      await world.advance({ ticks: work === 'ground:dig' ? 30 : 20 });
      done++;
      expect(total()).toBe(0);
    }
    expect(done).toBe(500);
    expect(f.looks.some((l) => l !== 0)).toBe(true);
    expect(map.tileOverrides()).toEqual([]);
  },
  60_000,
);

scenario('a dug tile looks dug, a raised one made, and a restored one like the original', async (t) => {
  const world = await t.startGame(await onSlope());
  await world.advance({ ticks: 1 });
  const ground = world.server.modules.use('ground');
  const map = slope(world);
  const h = ground.height(map, 20, 20) ?? 0;
  ground.setHeight(map, 20, 20, h - 1);
  expect(ground.look(map, 20, 20)).toBe('watershed:tile_dug');
  ground.setHeight(map, 20, 20, h + 1);
  expect(ground.look(map, 20, 20)).toBe('watershed:tile_made');
  ground.setHeight(map, 20, 20, h);
  expect(ground.look(map, 20, 20)).toBeNull();
});

scenario('a 6-spit step does not stop a walker', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  const ground = world.server.modules.use('ground');
  const map = slope(world);
  const { x, y } = alice.self();
  ground.setHeight(map, x + 2, y, (ground.height(map, x + 2, y) ?? 0) - 6);
  expect(await alice.moveTo(x + 4, y)).toEqual({ ok: true });
});

scenario('a bot gets the nine chunks round it, and only changes near it', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  await world.advance({ seconds: 1 });
  const chunks = () => alice.events().filter((e) => e.name === 'ground:chunkSent').length;
  expect(chunks()).toBe(6); // (60, 8) is in the top row of chunks, which has none above it
  world.command('teleport alice 60 60');
  await world.advance({ seconds: 2 });
  expect(chunks()).toBe(6 + 9); // a teleport sends the map again
  const ground = world.server.modules.use('ground');
  const changes = () => alice.events().filter((e) => e.name === 'ground:changed').length;
  ground.setHeight(slope(world), 120, 120, 3);
  await world.advance({ ticks: 2 });
  expect(changes()).toBe(0);
  ground.setHeight(slope(world), 61, 60, 12);
  await world.advance({ ticks: 2 });
  expect(changes()).toBe(1);
});

test('dug, made, turfed and faced ground draw differently from original ground', () => {
  const heights = [
    [12, 12, 12, 11, 11, 8],
    [12, 11, 13, 11, 17, 8],
    [12, 12, 12, 11, 11, 8],
  ];
  const looks: Record<string, number> = { '1,1': DUG, '2,1': MADE, '4,1': MADE, '0,2': TURFED, '1,2': FACED };
  const img = blank(6 * 32, 3 * 32, [90, 160, 72]);
  const world = groundItems(
    { height: (x, y) => heights[y]?.[x], look: (x, y) => looks[`${x},${y}`] ?? 0, covered: () => false },
    { x0: 0, y0: 0, x1: 6, y1: 3 },
  );
  drawWorld(img, world);
  const middle = (x: number, y: number) => pixel(img, x * 32 + 16, y * 32 + 16);
  expect(new Set([middle(0, 0), middle(1, 1), middle(2, 1), middle(0, 2), middle(1, 2)]).size).toBe(5);
  expectGolden('worked-ground', img);
});

test('worked ground is drawn from its row of the sheet, under the step lines, and thinly where somebody stands', () => {
  const look = (x: number): number => [DUG, MADE, TURFED, FACED][Math.floor(x / 10)] ?? 0;
  const view = { height: (x: number) => (x < 20 ? 10 : 12), look, covered: (x: number) => x === 5 };
  const items = groundItems(view, { x0: 0, y0: 0, x1: 41, y1: 1 });
  const drawn = items.flatMap((i) => (i.kind === 'sprite' ? [i] : []));
  expect(drawn.map((i) => Math.floor(i.frame / 3))).toEqual(Array.from({ length: 40 }, (_, x) => Math.floor(x / 10)));
  for (let row = 0; row < 4; row++) expect(new Set(drawn.slice(row * 10, row * 10 + 10).map((i) => i.frame)).size).toBe(3);
  expect(drawn.filter((i) => i.alpha !== 1).map((i) => i.x)).toEqual([5.5]);
  // Ground nobody worked keeps its shade, the looks come next and the lines last.
  expect(items.map((i) => i.kind).join(' ')).toMatch(/^rect( sprite){40}( rect)+$/);
  expect(groundItems(view, { x0: 0, y0: 0, x1: 41, y1: 1 })).toEqual(items);
});

scenario('the client draws what the server sends', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  const ground = world.server.modules.use('ground');
  await world.advance({ seconds: 1 });
  ground.setHeight(slope(world), 60, 9, 20);
  await world.advance({ ticks: 2 });
  const client = headlessClient({
    content: { tickRate: 20 } as never,
    modules: [inventoryModule, groundClient],
    only: ['ground'],
  });
  for (const m of alice.received) client.receive(m);
  expect(client.use('ground').height(60, 9)).toBe(20);
  expect(client.use('ground').look(60, 9)).toBe(DUG);
  expect(client.use('ground').height(10, 100)).toBeUndefined();
});

scenario('choosing the spade and clicking an adjoining tile sends the dig intent for that tile', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  await world.advance({ seconds: 1 });
  const client = headlessClient({
    content: { tickRate: 20 } as never,
    modules: [inventoryModule, groundClient],
    only: ['ground'],
  });
  for (const m of alice.received) client.receive(m);
  const { x, y } = alice.self();
  // The headless client has no mouse: tests/drawing.test.ts covers the click, this the tool behind it.
  await client.use('ground').tools.use(1, { x: x + 1, y });
  expect(client.sent).toEqual([{ kind: 'intent', name: 'ground:dig', data: { x: x + 1, y } }]);
});

scenario('a trade that leaves a side with more earth than it can carry is refused, and so is dropping a full barrow', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  const bob = await world.bot('bob');
  const { inventory, trade } = { inventory: world.server.modules.use('inventory'), trade: world.server.modules.use('trade') };
  const [a, b] = [idOf(alice), idOf(bob)];
  const earth = () => [inventory.count(a, 'watershed:earth'), inventory.count(b, 'watershed:earth')];
  give(world, alice, { hand_barrow: 1, earth: 5 });
  give(world, bob, { spade: 1 });
  world.command('teleport alice 60 8');
  world.command('teleport bob 61 8');
  await world.advance({ ticks: 4 });
  const swap = async (items: { slot: number; count: number }[]) => {
    expect(await alice.intent('trade:request', { entity: b })).toEqual({ ok: true });
    expect(await bob.intent('trade:answer', { entity: a, accept: true })).toEqual({ ok: true });
    expect(await alice.intent('trade:offer', { items, currency: 0 })).toEqual({ ok: true });
    for (const bot of [alice, bob]) expect(await bot.intent('trade:ready', {})).toEqual({ ok: true });
    const both = [await alice.intent('trade:confirm', {}), await bob.intent('trade:confirm', {})];
    if (trade.current(a) !== undefined) await alice.intent('trade:cancel', {});
    return both;
  };
  const no = (code: string) => ({ ok: false, code });
  // The barrow is in slot 0, the earth in slot 1.
  expect(await swap([{ slot: 1, count: 3 }])).toEqual([no('trade_earth_theirs'), no('trade_earth')]);
  expect(await swap([{ slot: 0, count: 1 }])).toEqual([no('trade_earth'), no('trade_earth_theirs')]);
  expect(await alice.intent('inventory:drop', { bag: 0 })).toEqual(no('barrow_full'));
  for (const data of [null, 'x', {}, { bag: 'x' }, { bag: 999 }]) expect((await alice.intent('inventory:drop', data)).ok).toBe(false);
  expect(earth()).toEqual([5, 0]);
  expect(await swap([{ slot: 1, count: 2 }])).toEqual([{ ok: true }, { ok: true }]);
  expect(earth()).toEqual([3, 2]);
  // The barrow and all its earth go together.
  expect(await swap([{ slot: 0, count: 1 }, { slot: 1, count: 3 }])).toEqual([{ ok: true }, { ok: true }]);
  expect(earth()).toEqual([0, 5]);
});
