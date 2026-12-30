import { capture } from '@flagstone-engine/cli';

/**
 * A sluice in the ditch below a spring: placed, closed, opened again:
 *   npx flagstone capture captures/sluice.ts --out docs/media/m4
 * Writes sluice.gif and sluice.png.
 */
export const sluice = capture(async (c) => {
  await c.admin('teleport capture 60 8 0 watershed:proving_slope');
  for (const item of ['spade', 'hand_barrow', 'sluice_kit', 'staff_gauge']) await c.admin(`inventory:give capture watershed:${item}`);
  await c.player.walkTo(65, 6);
  await c.player.press('1');
  for (const y of [5, 6, 7]) {
    await c.player.click(64, y);
    await c.wait(1700);
  }
  await c.player.press('1');
  await c.player.walkTo(65, 9);
  await c.player.press('1');
  for (const y of [8, 9]) {
    await c.player.click(64, y);
    await c.wait(1700);
  }
  await c.player.press('5');
  c.record({ fps: 4 });
  await c.player.click(64, 9);
  await c.wait(1500);
  await c.player.click(64, 9);
  await c.wait(800);
  // Closes it for this watch: the first button of the window.
  for (let n = 0; n < 12 && (await c.player.panel('works:works'))?.includes('closed now') !== true; n++) {
    await c.player.press('Tab');
    if (n < 6) continue; // the chat and the window's x
    await c.player.press('Space');
    await c.wait(200);
  }
  await c.wait(6000);
  await c.shot('sluice', { clip: 'page' });
  await c.wait(4000);
  await c.stop('sluice');
});
