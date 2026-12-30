import { capture } from '@flagstone-engine/cli';
import { HOLLOW } from '../tools/wend.ts';

/**
 * The first lesson dug without a mouse: 1 to 5 choose a tool, R turns, and F
 * uses the tool on the shaded tile:
 *   npx flagstone capture captures/keyboard.ts --size 1280x720 --out docs/media/keyboard
 * Writes faced.png and dig-with-f.gif.
 */
export const keyboard = capture(async (c) => {
  const tap = async (key: string, ms = 350): Promise<void> => {
    await c.player.press(key);
    await c.wait(ms);
  };
  await c.admin('inventory:give capture watershed:spade');
  await c.admin('quests:start capture watershed:lesson_level');
  // Below the ditch, one tile west of the first mark.
  await c.admin(`teleport capture ${HOLLOW.x} ${HOLLOW.y + 1}`);
  await c.wait(2500);
  await tap('1', 800);
  await c.shot('faced', { clip: 'page' });
  c.record({ fps: 4 });
  await c.wait(800);
  for (let i = 0; i < 2; i++) {
    await tap('ArrowRight', 700);
    // East to north is three quarter turns to the right.
    for (let turn = 0; turn < 3; turn++) await tap('KeyR');
    await tap('KeyF', 1900);
  }
  for (let turn = 0; turn < 2; turn++) await tap('KeyR');
  await tap('2', 500);
  await tap('KeyF', 1500);
  await c.stop('dig-with-f');
});
