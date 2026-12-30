import type { ClientContext } from '@flagstone-engine/client';
import { headlessClient } from '@flagstone-engine/client';
import { inventoryModule } from '@flagstone-engine/inventory/shared';
import { type Direction, FaceIntent, Position } from '@flagstone-engine/sim';
import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { ground as groundClient } from '../modules/ground/client.ts';
import { faceKeys } from '../modules/ground/face.ts';
import { GroundConfigSchema, type groundModule } from '../modules/ground/shared.ts';
import { type ToolBar, toolBar } from '../modules/ground/tools.ts';
import { give, idOf, onSlope, slope } from './support/game.ts';

/** A tool bar with a spade, and the keys and the mouse of a player at 10, 10. */
function player(facing: Direction): { bar: ToolBar; press(code: string): void; click(x: number, y: number): boolean; dug: string[]; turned: unknown[]; said: string[]; shaded(): string[] } {
  const keys = new Map<string, () => void>();
  const [dug, turned, said, frames]: [string[], unknown[], string[], ((ms: number) => void)[]] = [[], [], [], []];
  let click: (tile: { x: number; y: number; floor: number }, button: 'primary' | 'secondary') => boolean = () => false;
  let shaded: string[] = [];
  const at = { x: 10, y: 10, floor: 0, facing };
  const ctx = {
    bind: (code: string, _label: string, press: () => void) => void keys.set(code, press),
    onTileClick: (handler: typeof click) => {
      click = handler;
    },
    panel: () => undefined,
    self: () => 1,
    entity: () => ({ id: 1, position: at, get: (def: { id: string }) => (def.id === Position.id ? at : undefined) }),
    log: (line: string) => void said.push(line),
    onFrame: (draw: (ms: number) => void) => void frames.push(draw),
    send: (_def: unknown, data: unknown) => {
      turned.push(data);
      return Promise.resolve({ ok: true });
    },
    markTiles: (_key: string, tiles: readonly { x: number; y: number }[]) => {
      shaded = tiles.map((t) => `${t.x},${t.y}`);
    },
  } as unknown as ClientContext<typeof groundModule>;
  const bar = toolBar(ctx, GroundConfigSchema.parse({}), () => undefined);
  faceKeys(ctx, bar);
  bar.add({
    slot: 1,
    name: 'Spade',
    hint: '',
    icon: { sprite: '', animation: '' },
    use: ({ x, y }) => {
      dug.push(`${x},${y}`);
      return undefined;
    },
  });
  return {
    bar,
    press: (code) => keys.get(code)?.(),
    click: (x, y) => click({ x, y, floor: 0 }, 'primary'),
    dug,
    turned,
    said,
    shaded: () => {
      for (const draw of frames) draw(0);
      return shaded;
    },
  };
}

test('F uses the chosen tool on the faced tile as a click there does, and that tile is shaded', () => {
  const faced = { north: '10,9', east: '11,10', south: '10,11', west: '9,10' } as const;
  for (const [facing, tile] of Object.entries(faced)) {
    const p = player(facing as Direction);
    expect(p.shaded()).toEqual([]);
    p.press('Digit1');
    expect(p.shaded()).toEqual([tile]);
    p.press('KeyF');
    const [x = 0, y = 0] = tile.split(',').map(Number);
    p.click(x, y);
    expect(p.dug).toEqual([tile, tile]);
    p.press('Digit1');
    expect(p.shaded()).toEqual([]);
  }
});

test('F without a tool uses none and says how to choose one', () => {
  const p = player('east');
  p.press('KeyF');
  expect(p.dug).toEqual([]);
  expect(p.said).toEqual([expect.stringContaining('Press 1 to 5')]);
});

test('F leaves somebody to talk to, or a thing to look at, to the module it belongs to', () => {
  const p = player('east');
  const asked: unknown[] = [];
  p.bar.clicksPast(({ x, y }) => x === 11 && y === 10);
  p.bar.onClick(({ x, y }) => {
    asked.push([x, y]);
    return true;
  });
  p.press('KeyF');
  p.press('Digit1');
  p.press('KeyF');
  expect(asked).toEqual([[11, 10], [11, 10]]);
  expect([p.dug, p.said]).toEqual([[], []]);
});

test('R turns the player a quarter to the right', () => {
  const next = { north: 'east', east: 'south', south: 'west', west: 'north' };
  for (const [facing, dir] of Object.entries(next)) {
    const p = player(facing as Direction);
    p.press('KeyR');
    expect(p.turned).toEqual([{ dir }]);
  }
});

scenario('digging on the tile a turned player faces costs and gives what a click does, and is refused the same', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  const { x, y } = alice.self();
  expect(await alice.intent(FaceIntent.name, { dir: 'west' })).toEqual({ ok: true });
  await world.advance({ seconds: 1 });
  expect(alice.self()).toMatchObject({ x, y });
  const client = headlessClient({ content: { tickRate: 20 } as never, modules: [inventoryModule, groundClient], only: ['ground'] });
  for (const m of alice.received) client.receive(m);
  const { tools } = client.use('ground');
  tools.choose(1);
  expect(tools.click({ x: x - 1, y, floor: 0 })).toBe(true);
  expect(tools.click({ x: x - 2, y, floor: 0 })).toBe(false); // the reach of a click
  await Promise.resolve();
  const sent = client.sent.at(-1) as { name: string; data: { x: number; y: number } };
  expect(sent).toMatchObject({ name: 'ground:dig', data: { x: x - 1, y } });
  const ground = world.server.modules.use('ground');
  const before = ground.height(slope(world), x - 1, y) ?? 0;
  expect(await alice.intent(sent.name, sent.data)).toEqual({ ok: false, code: 'no_spade' });
  give(world, alice, { spade: 1 });
  expect(await alice.intent(sent.name, sent.data)).toEqual({ ok: true });
  await world.advance({ ticks: 31 });
  expect(ground.height(slope(world), x - 1, y)).toBe(before - 1);
  expect(world.server.modules.use('inventory').count(idOf(alice), 'watershed:earth')).toBe(1);
});
