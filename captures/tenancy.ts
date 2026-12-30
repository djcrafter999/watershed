import { capture } from '@flagstone-engine/cli';

/**
 * A new character is turned away from common land:
 *   npx flagstone capture captures/tenancy.ts --out docs/media/m3
 * Writes no-lessons.png.
 */
export const tenancy = capture(async (c) => {
  await c.admin('inventory:give capture watershed:spade');
  await c.player.walkTo(255, 199);
  await c.player.press('1');
  await c.player.click(254, 198);
  await c.wait(500);
  await c.shot('no-lessons', { clip: 'page' });
});
