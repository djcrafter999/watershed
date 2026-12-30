import { capture } from '@flagstone-engine/cli';

/**
 * A sluice's owner signs an agreement with a neighbour, who offers a change:
 *   npx flagstone capture captures/agreement.ts --out docs/media/m5
 * Writes agreement-offer.png and agreement-change.png.
 */
export const agreement = capture(async (c) => {
  const bob = await c.bot('bob');
  await c.admin('tenancy:lessons capture 2');
  await c.admin('inventory:give capture watershed:sluice_kit');
  await c.admin('teleport capture 250 207');
  await c.admin('teleport bob 252 206');
  await c.wait(1500);
  await c.player.press('5');
  await c.player.click(250, 206);
  await c.wait(400);
  await c.player.click(250, 206);
  await c.wait(500);
  for (const key of ['Tab', 'Space', 'Tab', 'Space']) {
    await c.player.press(key);
    await c.wait(200);
  }
  await c.shot('agreement-offer', { clip: 'page' });
  for (const key of ['Tab', 'Tab', 'Space']) {
    await c.player.press(key);
    await c.wait(300);
  }
  const open = [true, false, false, true];
  c.expect((await bob.intent('board:agree', { x: 250, y: 206, open })).ok, 'bob signs');
  await c.wait(300);
  c.expect((await bob.intent('board:offer', { x: 250, y: 206, to: 'capture', open: [true, true, false, true] })).ok, 'bob offers a change');
  await c.wait(500);
  await c.shot('agreement-change', { clip: 'page' });
});
