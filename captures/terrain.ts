import { capture } from '@flagstone-engine/cli';

/**
 * The ground of the valley: Sallow Mill, the four worked looks and the Quarry Face.
 *   npx flagstone capture captures/terrain.ts --out docs/media/m6
 * Writes terrain-mill.png, terrain-worked.png and terrain-quarry.png.
 */
export const terrain = capture(async (c) => {
  await c.wait(1500);
  await c.shot('terrain-mill', { clip: 'page' });
  const bob = await c.bot('bob');
  await c.admin('tenancy:lessons bob 2');
  for (const item of ['spade', 'hand_barrow', 'earth 3', 'turf', 'stone']) await c.admin(`inventory:give bob watershed:${item}`);
  const work = async (what: string, x: number, more: object = {}): Promise<void> => {
    await c.admin(`teleport bob ${x} 207`);
    await c.wait(200);
    c.expect((await bob.intent(`ground:${what}`, { x, y: 206, ...more })).ok, `bob does ${what} at ${x}`);
    await c.wait(1700);
  };
  for (const x of [252, 253, 254]) await work('tip', x);
  await work('cover', 253, { with: 'turf' });
  await work('cover', 254, { with: 'stone' });
  for (const x of [250, 251]) await work('dig', x);
  await c.admin('teleport capture 252 209');
  await c.wait(1500);
  await c.shot('terrain-worked', { clip: 'page' });
  await c.admin('teleport capture 306 129');
  await c.wait(1500);
  await c.shot('terrain-quarry', { clip: 'page' });
});
