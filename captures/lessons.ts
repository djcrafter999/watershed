import { capture } from '@flagstone-engine/cli';
import { HOLLOW, POND } from '../tools/wend.ts';

/**
 * The first two lessons on the Lesson Ground: the ditch that fills the
 * marked hollow, and the pond held behind a dam:
 *   npx flagstone capture captures/lessons.ts --out docs/media/m3
 * Writes lesson-offer.png, lesson-one.gif and lesson-two.png.
 */
export const lessons = capture(async (c) => {
  await c.wait(1500);
  await c.player.click(259, 198);
  await c.wait(1000);
  await c.player.press('1');
  await c.wait(800);
  await c.shot('lesson-offer', { clip: 'page' });
  await c.player.press('1');
  await c.wait(500);
  await c.player.press('1');
  await c.admin(`teleport capture ${HOLLOW.x + 2} ${HOLLOW.y + 1}`);
  await c.wait(2000);
  await c.player.press('1');
  c.record({ fps: 3 });
  for (const dx of [1, 2]) {
    await c.player.click(HOLLOW.x + dx, HOLLOW.y);
    await c.wait(1800);
  }
  await c.player.press('2');
  await c.player.click(HOLLOW.x + 2, HOLLOW.y + 2);
  await c.wait(1300);
  await c.player.press('1');
  await c.player.click(HOLLOW.x + 3, HOLLOW.y);
  await c.wait(42_000);
  await c.stop('lesson-one');

  await c.admin('inventory:give capture watershed:hand_barrow');
  await c.admin('inventory:give capture watershed:earth 5');
  await c.admin(`teleport capture ${POND.x} ${POND.y}`);
  await c.wait(1000);
  await c.player.press('2');
  for (const [dx, dy] of [[0, -1], [0, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] as const) {
    await c.player.click(POND.x + dx, POND.y + dy);
    await c.wait(1300);
  }
  await c.admin(`teleport capture ${POND.x - 3} ${POND.y}`);
  await c.wait(40_000);
  await c.shot('lesson-two', { clip: 'page' });
});
