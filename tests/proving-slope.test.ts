import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { onSlope } from './support/game.ts';

scenario('a player logs in and stands on the proving slope', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  expect(alice.mapId()).toBe('watershed:proving_slope');
  expect(alice.self()).toMatchObject({ x: 60, y: 8 });
  const map = world.instance()?.map.meta;
  expect(map).toMatchObject({ width: 128, height: 128, persistence: { tiles: true, entities: true } });
});

scenario('no module for fighting, levels, guilds or darkness is on', async (t) => {
  const world = await t.startGame(await onSlope());
  const off = ['stats', 'combat', 'skills', 'pvp', 'parties', 'guilds', 'instances', 'lighting'];
  expect(off.filter((id) => world.server.modules.has(id))).toEqual([]);
});
