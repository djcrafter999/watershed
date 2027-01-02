import { capture } from '@flagstone-engine/cli';

/**
 * Names and speech on the map: a small crowd at Sallow Mill, and a name in
 * front of the river in a downpour:
 *   npx flagstone capture captures/names.ts --out docs/media/map-text
 * Writes names-mill.png and names-rain.png; the pictures there put before and after side by side.
 */
export const names = capture(async (c) => {
  const bots = [];
  for (const [name, x, y] of [['ann', 262, 200], ['bob', 264, 200], ['cat', 266, 201], ['dan', 261, 202]] as const) {
    bots.push(await c.bot(name));
    await c.admin(`teleport ${name} ${x} ${y}`);
  }
  await c.admin('teleport capture 264 202');
  await c.wait(2500);
  const said = await bots[2]?.intent('chat:say', { channel: 'local', text: 'Shall we open the sluice?' });
  c.expect(said?.ok === true, `cat speaks: ${JSON.stringify(said)}`);
  await c.wait(600);
  await c.shot('names-mill', { clip: 'page' });
  await c.admin('weather:set watershed:downpour');
  await c.admin('teleport ann 240 184');
  await c.admin('teleport capture 238 184');
  await c.wait(6000);
  await c.shot('names-rain', { clip: 'page' });
});
