import { capture } from '@flagstone-engine/cli';

/**
 * The windows of a sluice, a mill, an eel trap and a staff gauge, and the
 * away list (the pond's is in pond.ts):
 *   npx flagstone capture captures/works.ts --out docs/media/m4
 */
export const works = capture(async (c) => {
  const keys = async (...names: string[]): Promise<void> => {
    for (const name of names) {
      await c.player.press(name);
      await c.wait(150);
    }
  };
  /** Places the kit in the bag and opens the window: a click each. */
  const put = async (item: string, x: number, y: number): Promise<void> => {
    await c.admin(`inventory:give capture watershed:${item}`);
    await c.wait(200);
    await c.player.click(x, y);
    await c.wait(400);
    await c.player.click(x, y);
    await c.wait(500);
  };
  // A neighbour builds a mill house at the edge of the first tenancy.
  const mate = await c.bot('mate');
  await c.admin('tenancy:lessons mate 2');
  for (const item of ['plank 12', 'nails 8', 'stone 6']) await c.admin(`inventory:give mate watershed:${item}`);
  await c.admin('teleport mate 22 175');
  await c.wait(300);
  await mate.intent('building:claim', {});
  c.expect((await mate.intent('building:place', { buildable: 'watershed:build_mill_house', x: 23, y: 175, floor: 0 })).ok, 'the mill house stands');
  await c.admin('tenancy:lessons capture 2');
  await c.admin('teleport capture 25 175');
  await c.wait(1500);
  await keys('5');
  await put('sluice_kit', 26, 175);
  await keys('Tab', 'Space', 'Tab', 'Tab', 'Space');
  await c.shot('window-sluice', { clip: 'page' });
  // The mill: millstones on, and 12 barley in.
  await c.admin('inventory:give capture watershed:millstones');
  await c.admin('inventory:give capture watershed:barley 12');
  await put('wheel_kit', 24, 175);
  await keys('Space');
  await c.wait(400);
  await keys('Space');
  await c.wait(2300);
  await c.shot('window-mill', { clip: 'page' });
  await put('eel_trap', 25, 176);
  await c.shot('window-trap', { clip: 'page' });
  // The gauge stands in a little water, with both marks set.
  await c.admin('water:pour capture 9');
  await put('staff_gauge', 25, 175);
  await keys('Space', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Space');
  await c.wait(300);
  await c.shot('window-gauge', { clip: 'page' });
  await c.admin('water:pour capture 60');
  await c.wait(2500);
  await keys('n');
  await c.wait(300);
  await c.shot('away', { clip: 'page' });
});
