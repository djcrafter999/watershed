import { capture } from '@flagstone-engine/cli';

/**
 * The miller's opinion of a tenant without works:
 *   npx flagstone capture captures/opinion.ts --out docs/media/m5
 * Writes opinion-ask.png and opinion.png.
 */
export const opinion = capture(async (c) => {
  await c.admin('tenancy:lessons capture 2');
  await c.admin('teleport capture 13 174');
  await c.wait(300);
  await c.admin('tenancy:claim capture');
  await c.admin('flags:set capture watershed:met_miller 1');
  await c.admin('teleport capture 260 199');
  await c.wait(1200);
  await c.player.click(259, 198);
  await c.wait(800);
  await c.shot('opinion-ask', { clip: 'page' });
  await c.player.press('3');
  await c.wait(600);
  await c.shot('opinion', { clip: 'page' });
});
