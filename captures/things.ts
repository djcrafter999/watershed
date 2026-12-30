import { capture } from '@flagstone-engine/cli';

/**
 * Works along Lady Beck and across the Wend, by a tenant who has done the lessons:
 *   npx flagstone capture captures/things.ts --out docs/media/m6
 * Writes works.png and weir.png.
 */
export const things = capture(async (c) => {
  const bob = await c.bot('bob');
  await c.admin('flags:set bob watershed:lessons_done 5');
  const place = async (kit: string, x: number, y: number, from = 1): Promise<void> => {
    await c.admin(`inventory:give bob watershed:${kit}`);
    await c.admin(`teleport bob ${x + from} ${y}`);
    await c.wait(250);
    const placed = await bob.intent('works:place', { x, y, kit: `watershed:${kit}` });
    c.expect(placed.ok, `${kit} is placed: ${JSON.stringify(placed)}`);
  };
  await c.admin('teleport capture 419 111 0 watershed:wend_valley');
  await c.wait(8000);
  for (const [kit, y] of [['wheel_kit', 108], ['staff_gauge', 110], ['eel_trap', 112], ['sluice_kit', 114]] as const) await place(kit, 415, y);
  await c.wait(4000);
  await c.shot('works', { clip: 'page' });
  await place('weir_boards', 300, 180);
  await c.admin('teleport capture 303 177');
  await c.wait(6000);
  await c.shot('weir', { clip: 'page' });
});
