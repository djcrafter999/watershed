import { capture } from '@flagstone-engine/cli';

/**
 * The bag with a bit of everything, the miller talking, and the carter's shop:
 *   npx flagstone capture captures/panels.ts --out docs/media/m6
 * Writes panel-bag.png, panel-talk.png and panel-shop.png. The board, the
 * works and the away list are in captures/valley.ts and captures/works.ts.
 */
export const panels = capture(async (c) => {
  for (const item of ['spade', 'hand_barrow', 'earth 2', 'turf 3', 'stone 4', 'barley_seed 6', 'turnip_seed 4', 'barley 9', 'turnip 3', 'hops 5', 'watercress 2', 'withies 12', 'nails 30', 'flour 4', 'linen 2', 'millstones', 'carp 2', 'eel', 'fish_net', 'wheel_kit'])
    await c.admin(`inventory:give capture watershed:${item}`);
  await c.wait(1500);
  await c.player.press('i');
  await c.wait(600);
  await c.shot('panel-bag', { clip: 'page' });
  await c.player.press('i');
  await c.player.click(259, 198);
  await c.wait(1200);
  await c.shot('panel-talk', { clip: 'page' });
  await c.player.press('Escape');
  await c.admin('teleport capture 274 199');
  await c.wait(1200);
  await c.player.click(275, 198);
  await c.wait(1200);
  await c.player.press('1');
  await c.wait(800);
  await c.shot('panel-shop', { clip: 'page' });
});
