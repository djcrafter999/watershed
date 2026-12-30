import { capture } from '@flagstone-engine/cli';
import { HOLLOW, POND } from '../tools/wend.ts';

/**
 * What a new player is shown: the hints, the arrow to the Lesson Ground and
 * the marks on it, with the first lesson done by hand:
 *   npx flagstone capture captures/first-minutes.ts --out docs/media/m6
 * Writes hint-talk.png, hint-find.png, hint-spade.png, first-lesson.gif, hint-heights.png and hint-bank.png.
 */
export const firstMinutes = capture(async (c) => {
  await c.wait(2500);
  await c.shot('hint-talk', { clip: 'page' });
  await c.player.click(259, 198);
  await c.wait(1000);
  await c.player.press('1');
  await c.wait(800);
  await c.player.press('1');
  await c.wait(500);
  await c.player.press('1');
  await c.wait(1500);
  await c.shot('hint-find', { clip: 'page' });
  await c.admin(`teleport capture ${HOLLOW.x + 2} ${HOLLOW.y + 1}`);
  await c.wait(3000);
  await c.shot('hint-spade', { clip: 'page' });
  await c.player.press('1');
  c.record({ fps: 4 });
  await c.wait(1000);
  for (const dx of [1, 2]) {
    await c.player.click(HOLLOW.x + dx, HOLLOW.y);
    await c.wait(1800);
  }
  await c.player.press('2');
  await c.player.click(HOLLOW.x + 2, HOLLOW.y + 2);
  await c.wait(1300);
  await c.player.press('1');
  await c.player.click(HOLLOW.x + 3, HOLLOW.y);
  await c.wait(8000);
  await c.player.press('KeyH');
  await c.wait(1000);
  await c.shot('hint-heights', { clip: 'page' });
  await c.player.press('KeyH');
  await c.wait(25_000);
  await c.stop('first-lesson');
  const filled = async (): Promise<boolean> => c.admin('quests:complete capture watershed:lesson_level').then(() => true, () => false);
  await c.waitFor(filled, { timeoutMs: 90_000, message: 'the hollow fills' });
  await c.admin('quests:start capture watershed:lesson_bank');
  await c.admin(`teleport capture ${POND.x} ${POND.y}`);
  await c.wait(2500);
  await c.admin('inventory:give capture watershed:earth 4');
  await c.wait(800);
  await c.shot('hint-bank', { clip: 'page' });
});
