import { capture } from '@flagstone-engine/cli';

/**
 * A ditch full of water with every look of worked ground beside it, then
 * the survey overlay over the same place:
 *   npx flagstone capture captures/worked.ts --out docs/media/worked-ground
 * Writes worked.png and worked-survey.png; the pictures there put before and after side by side.
 */
export const worked = capture(async (c) => {
  const bob = await c.bot('bob');
  for (const item of ['ditching_spade', 'wheelbarrow', 'turf 4', 'stone 4']) await c.admin(`inventory:give bob watershed:${item}`);
  const work = async (what: string, x: number, y: number, more: object = {}): Promise<void> => {
    await c.admin(`teleport bob 65 ${y} 0 watershed:proving_slope`);
    await c.wait(150);
    const done = await bob.intent(`ground:${what}`, { x, y, ...more });
    c.expect(done.ok, `bob does ${what} at ${x}, ${y}: ${JSON.stringify(done)}`);
    await c.wait(1150);
  };
  await c.admin('teleport capture 62 9 0 watershed:proving_slope');
  for (const y of [5, 6, 7, 8, 9, 10]) await work('dig', 64, y);
  for (const y of [5, 6, 7, 8, 9, 10]) await work('tip', 66, y);
  for (const y of [7, 8]) await work('cover', 66, y, { with: 'turf' });
  for (const y of [9, 10]) await work('cover', 66, y, { with: 'stone' });
  // Dry dug ground, and the spoil of it.
  for (const y of [11, 12]) await work('dig', 66, y);
  await c.admin('teleport bob 67 12 0 watershed:proving_slope');
  await c.wait(8000);
  await c.shot('worked', { clip: 'page' });
  await c.player.press('h');
  await c.wait(400);
  await c.shot('worked-survey', { clip: 'page' });
});
