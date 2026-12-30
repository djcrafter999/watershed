import { capture } from '@flagstone-engine/cli';

/**
 * The river and Nan's Beck running into it, a beck with its falls, and still water:
 *   npx flagstone capture captures/water.ts --out docs/media/m6
 * Writes water-river.png and water-still.png.
 */
export const water = capture(async (c) => {
  await c.admin('teleport capture 238 182');
  await c.wait(10_000);
  await c.shot('water-river', { clip: 'page' });
  await c.admin('teleport capture 266 212');
  await c.wait(5000);
  await c.shot('water-still', { clip: 'page' });
});
