import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { addValley, fillRiver, HEIGHT, riverRow, WIDTH } from '../tools/valley.ts';
import { openGame, startMap } from './support/game.ts';

// The times themselves are measured by tools/load.ts: a shared CI machine is no place to judge milliseconds.
scenario('the crude full-size valley runs with about 20,000 wet tiles, and its river leaves in the east', async (t) => {
  const project = await openGame();
  addValley(project);
  const world = await t.startGame(project);
  await world.advance({ ticks: 1 });
  const map = startMap(world);
  const ground = world.server.modules.use('ground');
  const water = world.server.modules.use('water');
  expect(ground.field(map)).toMatchObject({ width: 512, height: 384, chunks: 192 });
  for (let x = 3; x < WIDTH; x++)
    expect(ground.height(map, x, riverRow(x)) ?? 0).toBeLessThanOrEqual(ground.height(map, x - 1, riverRow(x - 1)) ?? 0);
  fillRiver((x, y, pails) => water.setPails(map, x, y, pails));
  await world.advance({ seconds: 60 });
  const now = water.totals(map);
  expect(now.wetTiles).toBeGreaterThan(19_000);
  expect(now.wetTiles).toBeLessThan(21_000);
  expect(now.given).toBeGreaterThan(0);
  expect(now.taken).toBeGreaterThan(0);
  expect(water.pails(map, WIDTH - 1, HEIGHT / 2)).toBe(0);
});
