import { capture } from '@flagstone-engine/cli';

/**
 * A player digs a small paddy below the spring, plants rice in it and barley
 * beside it, and both ripen:
 *   npx flagstone capture captures/crops.ts --out docs/media/m6
 * Writes crops.gif and a still of the ripe field. The hours are passed by
 * command; in play each takes ten minutes.
 */
export const crops = capture(async (c) => {
  await c.admin('teleport capture 60 8 0 watershed:proving_slope');
  for (const item of ['spade', 'hand_barrow', 'barley_seed 6', 'rice_seed 3'])
    await c.admin(`inventory:give capture watershed:${item}`);
  await c.admin('flags:set capture watershed:knows_rice 1');
  await c.player.walkTo(65, 6);
  await c.player.press('1');
  for (const y of [5, 6, 7]) {
    await c.player.click(64, y);
    await c.wait(1700);
  }
  await c.player.press('1');
  c.record({ fps: 4 });
  // Barley first: it stands two and three tiles from the water.
  await c.player.walkTo(67, 6);
  await c.player.press('3');
  for (const x of [66, 67, 68]) for (const y of [5, 7]) await c.player.click(x, y);
  await c.player.press('3'); // now rice
  await c.player.press('3'); // none left to turn to: put away
  await c.player.walkTo(65, 6);
  await c.player.press('3');
  for (const y of [5, 6, 7]) await c.player.click(64, y);
  await c.player.press('3');
  await c.player.walkTo(67, 9);
  for (let n = 0; n < 10; n++) {
    await c.admin('crops:hours 12');
    await c.wait(600);
  }
  await c.stop('crops');
  await c.shot('crops-ripe', { clip: 'page' });
});
