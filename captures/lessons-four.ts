import { capture } from '@flagstone-engine/cli';

/**
 * The miller's works shop, open after lesson five:
 *   npx flagstone capture captures/lessons-four.ts --out docs/media/m4
 * Writes works-shop.png.
 */
export const shop = capture(async (c) => {
  await c.admin('flags:set capture watershed:lessons_done 5');
  await c.admin('flags:set capture watershed:met_miller');
  await c.wait(1500);
  await c.player.click(259, 198);
  await c.wait(1200);
  await c.player.press('2');
  await c.wait(1000);
  await c.shot('works-shop', { clip: 'page' });
});
