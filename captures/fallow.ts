import { capture } from '@flagstone-engine/cli';

/**
 * A tenancy its holder left for 180 valley days, and who takes it up:
 *   npx flagstone capture captures/fallow.ts --out docs/media/m5
 * Writes fallow.png and fallow-taken.png.
 */
export const fallow = capture(async (c) => {
  for (const [name, x, y] of [['alice', 13, 174], ['bob', 31, 177]] as const) {
    await c.bot(name);
    await c.admin(`tenancy:lessons ${name} 2`);
    await c.admin(`teleport ${name} ${x} ${y}`);
    await c.wait(200);
    await c.admin(`tenancy:claim ${name}`);
    await c.wait(200);
    await c.admin(`kick ${name}`);
  }
  await c.wait(1500);
  await c.admin('tenancy:lessons capture 2');
  for (let days = 0; days < 180; days += 20) {
    await c.admin('valleyclock:clock 480');
    await c.wait(200);
  }
  await c.admin('teleport capture 14 175');
  await c.wait(2000);
  await c.shot('fallow', { clip: 'page' });
  await c.player.press('Space');
  await c.wait(1200);
  await c.shot('fallow-taken', { clip: 'page' });
});
