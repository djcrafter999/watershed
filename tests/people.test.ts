import { Position, Sprite } from '@flagstone-engine/sim';
import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { LOOKS, lookOf } from '../modules/people/shared.ts';
import { give, idOf, onSlope, openGame, slope, startMap } from './support/game.ts';

test('the four looks are shared out evenly, and a character keeps its own', () => {
  const seen = new Map<string, number>();
  for (let n = 1; n <= 400; n++) seen.set(lookOf(`char:${n}`), (seen.get(lookOf(`char:${n}`)) ?? 0) + 1);
  for (const look of LOOKS) expect(seen.get(look)).toBeGreaterThan(60);
  expect(lookOf('char:7')).toBe(lookOf('char:7'));
});

scenario('a player is drawn with the look of their character', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  const sprite = slope(world).entities.get(idOf(alice), Sprite);
  expect(LOOKS).toContain(sprite?.spriteId);
  expect(sprite?.animation).toBe('idle');
});

scenario('whoever digs turns to the tile and holds the spade until the work is done', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  give(world, alice, { spade: 1 });
  const { entities } = slope(world);
  const at = entities.get(idOf(alice), Position);
  if (at === undefined) throw new Error('alice is nowhere');
  expect(await alice.intent('ground:dig', { x: at.x - 1, y: at.y })).toEqual({ ok: true });
  expect(entities.get(idOf(alice), Sprite)?.animation).toBe('dig');
  expect(entities.get(idOf(alice), Position)?.facing).toBe('west');
  await world.advance({ seconds: 3 });
  expect(entities.get(idOf(alice), Sprite)?.animation).toBe('idle');
});

scenario('six ducks keep to the mill pool', async (t) => {
  const world = await t.startGame(await openGame());
  await world.advance({ seconds: 20 });
  const map = startMap(world);
  const npc = world.server.modules.use('npc');
  const ducks = npc.list(map).filter((e) => npc.npcOf(e) === 'watershed:duck');
  expect(ducks).toHaveLength(6);
  for (const id of ducks) {
    const at = map.entities.get(id, Position);
    expect(Math.max(Math.abs((at?.x ?? 0) - 262), Math.abs((at?.y ?? 0) - 184))).toBeLessThanOrEqual(9);
  }
});
