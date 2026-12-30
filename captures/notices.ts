import { capture } from '@flagstone-engine/cli';

/**
 * A tenant reads a neighbour's ditch, pins a notice, reads the board, and
 * six valley days later puts the ditch back under a writ:
 *   npx flagstone capture captures/notices.ts --out docs/media/m5
 * Writes notice-pin.png, notice-overlay.png, board.png and writ.png.
 */
export const notices = capture(async (c) => {
  const bob = await c.bot('bob');
  await c.admin('tenancy:lessons bob 2');
  await c.admin('inventory:give bob watershed:spade');
  await c.admin('inventory:give bob watershed:hand_barrow');
  await c.admin('tenancy:lessons capture 2');
  for (const item of ['survey_staff', 'spade', 'hand_barrow', 'earth 5']) await c.admin(`inventory:give capture watershed:${item}`);
  await c.admin('teleport capture 13 174');
  await c.wait(300);
  await c.admin('tenancy:claim capture');
  await c.admin('teleport bob 250 205');
  await c.wait(200);
  for (const x of [249, 250, 251]) {
    c.expect((await bob.intent('ground:dig', { x, y: 206 })).ok, 'bob digs');
    await c.wait(1700);
  }
  await c.admin('teleport capture 250 207');
  await c.wait(1500);
  await c.player.press('4');
  await c.player.click(250, 206);
  await c.wait(600);
  await c.shot('notice-pin', { clip: 'page' });
  await c.player.press('Space');
  await c.wait(500);
  await c.player.press('h');
  await c.wait(400);
  await c.shot('notice-overlay', { clip: 'page' });
  await c.player.press('h');
  await c.admin('teleport capture 260 199');
  await c.wait(1000);
  await c.player.press('4');
  await c.player.click(259, 198);
  await c.wait(800);
  await c.player.press('4');
  await c.wait(400);
  await c.player.click(259, 198);
  await c.wait(800);
  await c.player.press('2');
  await c.wait(600);
  await c.player.press('1');
  await c.wait(400);
  await c.shot('board', { clip: 'page' });
  await c.admin('valleyclock:clock 144');
  await c.wait(600);
  await c.admin('teleport capture 250 207');
  await c.wait(1500);
  await c.player.press('4');
  await c.player.click(250, 206);
  await c.wait(800);
  await c.shot('writ', { clip: 'page' });
});
