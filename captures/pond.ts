import { capture } from '@flagstone-engine/cli';

const MAP = '0 watershed:proving_slope';
/**
 * A stocked pond with a shallow edge and its heron, and its window:
 *   npx flagstone capture captures/pond.ts --out docs/media/m4
 * Writes pond.png.
 */
export const pond = capture(async (c) => {
  await c.admin('teleport capture 52 9 0 watershed:proving_slope');
  await c.admin('weather:set clear');
  // A pit of 4 by 4 tiles, 3 spits deep, on the even slope, and a shallow edge below it. Each digger carries 9 earth.
  const tiles = Array.from({ length: 16 }, (_, k) => ({ x: 50 + (k % 4), y: 9 + Math.floor(k / 4) }));
  const names = ['ann', 'ben', 'cat', 'dan', 'eve', 'fay'];
  const diggers = [];
  for (const name of names) {
    const bot = await c.bot(name);
    for (const item of ['wheelbarrow 1', 'ditching_spade 1']) await c.admin(`inventory:give ${name} watershed:${item}`);
    diggers.push({ name, bot, tiles: tiles.splice(0, 3) });
  }
  for (const item of ['stew_stake 1', 'carp_fry 9']) await c.admin(`inventory:give ann watershed:${item}`);
  for (let k = 0; k < 3; k++) {
    for (const d of diggers) if (d.tiles[k] !== undefined) await c.admin(`teleport ${d.name} ${d.tiles[k].x} ${d.tiles[k].y} ${MAP}`);
    await c.wait(150);
    for (let n = 0; n < 3; n++) {
      for (const d of diggers) if (d.tiles[k] !== undefined) await d.bot.intent('ground:dig', d.tiles[k]);
      await c.wait(1200);
    }
  }
  await c.admin('teleport fay 51 13 0 watershed:proving_slope');
  await c.wait(150);
  await diggers[5]?.bot.intent('ground:dig', { x: 51, y: 13 });
  await c.wait(1200);
  for (let y = 9; y < 13; y++)
    for (let x = 50; x < 54; x++) {
      await c.admin(`teleport ann ${x} ${y} ${MAP}`);
      await c.wait(120);
      await c.admin('water:pour ann 30');
    }
  for (const [k, name] of names.entries()) await c.admin(`teleport ${name} ${90 + k} 13 ${MAP}`);
  // Ann stocks it, a day passes, and somebody else looks.
  const ann = diggers[0]?.bot;
  await c.admin(`teleport ann 50 10 ${MAP}`);
  // Until the water has settled.
  await c.wait(25_000);
  c.expect((await ann?.intent('works:place', { x: 51, y: 9, kit: 'watershed:stew_stake' }))?.ok === true, 'the stake stands');
  await ann?.intent('works:stock', { entity: ann.entities().find((e) => e.components['works:pond'] !== undefined)?.id, count: 9 });
  await c.admin('valleyclock:clock 24');
  await c.wait(4500);
  await c.player.press('5');
  await c.player.click(51, 9);
  await c.wait(1000);
  await c.shot('pond', { clip: 'page' });
});
