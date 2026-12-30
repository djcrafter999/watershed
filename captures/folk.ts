import { capture } from '@flagstone-engine/cli';

/**
 * Everybody at Sallow Mill, a player digging, and the ducks on the mill pool:
 *   npx flagstone capture captures/folk.ts --out docs/media/m6
 * Writes folk-mill.png, folk-ducks.png and folk-dig.gif.
 */
export const folk = capture(async (c) => {
  const others = [];
  // Between them these names have the other looks.
  for (const [name, x] of [['ann', 262], ['bob', 264], ['cat', 266], ['dan', 268], ['eve', 270]] as const) {
    others.push(await c.bot(name));
    await c.admin(`teleport ${name} ${x} 200`);
  }
  await c.admin('teleport capture 264 202');
  await c.wait(2500);
  await c.shot('folk-mill', { clip: 'page' });
  await c.admin('tenancy:lessons bob 2');
  await c.admin('inventory:give bob watershed:spade');
  await c.admin('teleport bob 252 207');
  await c.admin('teleport capture 254 209');
  await c.wait(1500);
  c.record({ fps: 5 });
  for (const [x, y] of [[251, 207], [252, 206]] as const) {
    c.expect((await others[1]?.intent('ground:dig', { x, y }))?.ok === true, 'bob digs');
    await c.wait(1900);
  }
  await c.player.walkTo(258, 209);
  await c.player.walkTo(254, 210);
  await c.stop('folk-dig');
  await c.admin('teleport capture 262 189');
  await c.wait(6000);
  await c.shot('folk-ducks', { clip: 'page' });
});
