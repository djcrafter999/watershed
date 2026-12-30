import { capture } from '@flagstone-engine/cli';

/**
 * What must be readable without telling colours apart: how a tenancy suits a
 * seed, crops that ail, whose work the ground is, and the plots on the map:
 *   npx flagstone capture captures/comfort.ts --size 1280x720 --out docs/media/comfort
 * Writes suits.png, ailing.png, whose.png and map.png.
 */
export const comfort = capture(async (c) => {
  const claim = async (name: string, x: number, y: number): Promise<void> => {
    await c.admin(`tenancy:lessons ${name} 2`);
    await c.admin(`teleport ${name} ${x} ${y}`);
    await c.wait(300);
    await c.admin(`tenancy:claim ${name}`);
    await c.wait(200);
  };
  await c.bot('alice');
  await claim('alice', 31, 177);
  await c.admin('kick alice');
  await c.wait(1000);
  for (let days = 0; days < 180; days += 20) {
    await c.admin('valleyclock:clock 480');
    await c.wait(150);
  }
  const bob = await c.bot('bob');
  await claim('bob', 88, 186);
  await claim('capture', 13, 174);
  await c.admin('weather:set clear');
  for (const item of ['spade', 'hand_barrow', 'survey_staff', 'barley_seed 9', 'turnip_seed 9']) await c.admin(`inventory:give capture watershed:${item}`);
  await c.admin('inventory:give bob watershed:spade');
  await c.admin('teleport capture 11 176');
  await c.wait(1500);
  // A hole that holds water, and what grows by it and away from it.
  await c.player.press('1');
  for (const y of [175, 176, 177]) {
    await c.player.click(10, y);
    await c.wait(1800);
  }
  await c.player.press('1');
  for (const y of [175, 176, 177]) {
    await c.admin(`teleport capture 10 ${y}`);
    await c.admin('water:pour capture 24');
  }
  await c.admin('teleport capture 11 176');
  await c.wait(1500);
  await c.player.press('3');
  for (const y of [175, 176, 177]) await c.player.click(10, y);
  for (const y of [175, 177]) await c.player.click(12, y);
  await c.player.press('3');
  await c.admin('teleport capture 18 176');
  await c.wait(1000);
  for (const y of [175, 176, 177]) await c.player.click(17, y);
  await c.wait(500);
  await c.admin('weather:set watershed:dry_wind');
  await c.wait(1500);
  await c.admin('crops:hours 3');
  await c.admin('weather:set clear');
  await c.admin('teleport capture 14 178');
  await c.wait(1500);
  await c.shot('ailing', { clip: 'page' });
  await c.player.press('h');
  await c.wait(1200);
  await c.shot('suits', { clip: 'page' });
  await c.player.press('3');
  // Common land: the player's work beside a neighbour's.
  await c.admin('teleport capture 247 206');
  await c.admin('teleport bob 251 206');
  await c.wait(1500);
  await c.player.press('1');
  for (const x of [246, 247, 248]) {
    await c.player.click(x, 207);
    if (x > 246) await bob.intent('ground:dig', { x: x + 3, y: 207 });
    await c.wait(1800);
  }
  await c.player.press('1');
  await c.admin('teleport capture 249 206');
  await c.wait(800);
  await c.player.press('4');
  await c.player.click(250, 207);
  await c.wait(800);
  await c.player.press('Space');
  await c.wait(800);
  await c.shot('whose', { clip: 'page' });
  await c.player.press('h');
  await c.player.press('4');
  await c.player.press('m');
  await c.wait(2500);
  await c.shot('map', { clip: 'page' });
});
