import { capture } from '@flagstone-engine/cli';

/**
 * The valley map, the weather glass, the Miller's Ledger and the valley
 * channel, for a tenant in the west of the valley:
 *   npx flagstone capture captures/valley.ts --out docs/media/m5
 * Writes valley-map.png, glass.png, ledger.png and valley-channel.png.
 */
export const valley = capture(async (c) => {
  const bob = await c.bot('bob');
  await c.admin('tenancy:lessons capture 2');
  await c.admin('tenancy:lessons bob 2');
  await c.admin('inventory:give bob watershed:spade');
  await c.admin('inventory:give bob watershed:hand_barrow');
  await c.admin('teleport capture 87 186');
  await c.wait(300);
  await c.admin('tenancy:claim capture');
  await c.admin('teleport bob 250 205');
  await c.wait(200);
  for (const x of [249, 250, 251]) {
    c.expect((await bob.intent('ground:dig', { x, y: 206 })).ok, 'bob digs');
    await c.wait(1700);
  }
  await c.wait(800);
  await c.player.press('m');
  await c.wait(1200);
  await c.shot('valley-map', { clip: 'page' });
  await c.player.press('m');
  // Two valley days, watch by watch, for the glass to call what comes.
  for (let n = 0; n < 8; n++) {
    await c.admin('valleyclock:clock 6');
    await c.wait(300);
  }
  await c.shot('valley-channel', { clip: 'page' });
  await c.player.press('m');
  await c.wait(400);
  // Along the tabs from the first: the ledger is the fourth and the glass the fifth.
  for (const [steps, name] of [[3, 'ledger'], [1, 'glass']] as const) {
    for (let n = 0; n < steps; n++) await c.player.press('Tab');
    await c.player.press('Space');
    await c.wait(400);
    await c.shot(name, { clip: 'page' });
  }
});
