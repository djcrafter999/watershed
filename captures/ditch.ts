import { capture } from '@flagstone-engine/cli';

/**
 * A player digs six tiles down from the spring and the water follows:
 *   npx flagstone capture captures/ditch.ts --out docs/media/m1
 * Writes ditch.gif, and stills before and after.
 */
export const ditch = capture(async (c) => {
  await c.admin('teleport capture 60 8 0 watershed:proving_slope');
  await c.admin('inventory:give capture watershed:spade');
  await c.admin('inventory:give capture watershed:hand_barrow');
  await c.player.walkTo(65, 6);
  await c.player.press('1');
  c.record({ fps: 5 });
  const dig = async (x: number, y: number): Promise<void> => {
    await c.player.click(x, y);
    await c.wait(1700);
  };
  for (const y of [5, 6, 7]) await dig(64, y);
  await c.player.press('1');
  await c.player.walkTo(65, 9);
  await c.player.press('1');
  for (const y of [8, 9, 10]) await dig(64, y);
  c.expect((await c.player.panel('ground:tools'))?.includes('Earth 6 / 6') === true, 'six earth are carried');
  await c.wait(12_000);
  await c.stop('ditch');
  await c.shot('ditch-after', { clip: 'page' });
});
