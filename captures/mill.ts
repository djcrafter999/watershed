import { capture } from '@flagstone-engine/cli';

/**
 * A wheel on Lady Beck in a downpour, and its window:
 *   npx flagstone capture captures/mill.ts --out docs/media/m4
 * Writes wheel.gif and wheel.png.
 */
export const mill = capture(async (c) => {
  await c.admin('teleport capture 417 111 0 watershed:wend_valley');
  await c.admin('flags:set capture watershed:lessons_done 5');
  await c.admin('weather:set watershed:downpour');
  await c.admin('inventory:give capture watershed:wheel_kit');
  await c.admin('inventory:give capture watershed:millstones');
  await c.wait(30_000);
  await c.player.walkTo(416, 110);
  await c.player.press('5');
  c.record({ fps: 4 });
  await c.player.click(415, 110);
  await c.wait(9000);
  await c.player.press('5');
  await c.player.click(415, 110);
  await c.wait(3500);
  await c.shot('wheel', { clip: 'page' });
  await c.stop('wheel');
});
