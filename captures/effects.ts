import { capture } from '@flagstone-engine/cli';

/**
 * A sluice held shut by its owner until water stands behind it, then opened,
 * and a wheel turning in Lady Beck:
 *   npx flagstone capture captures/effects.ts --out docs/media/m6
 * Writes sluice-rush.gif and wheel-splash.gif.
 */
export const effects = capture(async (c) => {
  const bob = await c.bot('bob');
  await c.admin('flags:set bob watershed:lessons_done 5');
  await c.admin('weather:set watershed:downpour');
  const place = async (kit: string, x: number, y: number): Promise<void> => {
    await c.admin(`inventory:give bob watershed:${kit}`);
    await c.admin(`teleport bob ${x + 1} ${y}`);
    await c.wait(250);
    const placed = await bob.intent('works:place', { x, y, kit: `watershed:${kit}` });
    c.expect(placed.ok, `${kit} is placed: ${JSON.stringify(placed)}`);
  };
  await place('wheel_kit', 415, 110);
  await place('sluice_kit', 415, 115);
  await c.admin('teleport capture 418 116');
  await c.wait(4000);
  const sluice = bob.entities().find((e) => e.components['works:works'] !== undefined && (e.components['core:position'] as { y: number } | undefined)?.y === 115);
  const set = async (open: boolean): Promise<void> => {
    const r = await bob.intent('works:schedule', { entity: sluice?.id, open: [open, open, open, open] });
    c.expect(r.ok, `the sluice is set: ${JSON.stringify(r)}`);
  };
  await set(false);
  await c.wait(12_000);
  await c.admin('weather:set clear');
  await c.wait(3000);
  c.record({ fps: 5 });
  await c.wait(800);
  await set(true);
  await c.wait(3500);
  await c.stop('sluice-rush');
  await c.admin('teleport capture 418 111');
  await c.wait(4000);
  c.record({ fps: 5 });
  await c.wait(3000);
  await c.stop('wheel-splash');
});
