import type { Bot } from '@flagstone-engine/bots';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { onSlope } from './support/game.ts';

/** Four walkers' starts, then their clicks: the tick, who, and the tile. They cross in one small open space. */
const AT = { x: 40, y: 20 };
const FROM = [[0, 1], [0, 0], [2, 0], [0, 3]] as const;
const CLICKS = [
  [1, 3, 2, 3], [2, 0, 1, -1], [2, 1, 2, 2], [4, 2, -1, 1], [9, 3, 3, 0],
  [16, 2, 3, 1], [17, 1, 4, 1], [25, 0, 3, 0], [25, 3, 1, 1], [32, 2, 3, -1],
] as const;

// An earlier issue, fixed in engine 1.4.0: two who had stepped aside for each other stood still for good.
scenario('walkers who step aside for each other in a crowd all arrive', async (t) => {
  const world = await t.startGame(await onSlope());
  const bots: Bot[] = [];
  for (const [n, [x, y]] of FROM.entries()) {
    bots.push(await world.bot(`walker${n}`));
    world.command(`teleport walker${n} ${AT.x + x} ${AT.y + y}`);
    await world.advance({ ticks: 2 });
  }
  await world.advance({ ticks: 20 });
  for (let tick = 0; tick <= 32; tick++) {
    for (const [at, who, x, y] of CLICKS) if (at === tick) void bots[who]?.intent('core:moveTo', { x: AT.x + x, y: AT.y + y, floor: 0 });
    await world.advance({ ticks: 1 });
  }
  await world.advance({ seconds: 60 });
  expect(bots.map((b) => [b.self().x - AT.x, b.self().y - AT.y])).toEqual([[3, 0], [4, 1], [3, -1], [1, 1]]);
});
