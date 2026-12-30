import { capture } from '@flagstone-engine/cli';
import { plots } from '../tools/wend.ts';

/**
 * The HUD while a tenant digs, and the survey overlay with turnip seed chosen:
 *   npx flagstone capture captures/hud.ts --out docs/media/m3
 * Writes hud.png and wetness.png.
 */
export const hud = capture(async (c) => {
  const home = plots()[1] ?? { x: 0, y: 0 };
  const at = { x: home.x + 8, y: home.y + 6 };
  await c.admin('tenancy:lessons capture 2');
  for (const item of ['spade', 'turnip_seed 6']) await c.admin(`inventory:give capture watershed:${item}`);
  await c.admin(`teleport capture ${at.x} ${at.y}`);
  await c.wait(1000);
  await c.admin('tenancy:claim capture');
  await c.wait(1500);
  await c.player.press('1');
  await c.player.click(at.x, at.y);
  await c.wait(1800);
  await c.admin('water:pour capture 8');
  await c.wait(2500);
  await c.shot('hud', { clip: 'page' });
  await c.player.press('3');
  await c.player.press('h');
  await c.wait(2500);
  await c.shot('wetness', { clip: 'page' });
});
