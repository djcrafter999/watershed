import { capture } from '@flagstone-engine/cli';

const SLOW = 90_000;
/**
 * A bank of bare earth across Lady Beck in a downpour: the water stands
 * behind it, runs over it, and wears it down:
 *   npx flagstone capture captures/breach.ts --out docs/media/m6 --timeout-ms 300000
 * Writes bank-breach.gif.
 */
export const breach = capture(async (c) => {
  const bob = await c.bot('bob');
  await c.admin('flags:set bob watershed:lessons_done 5');
  await c.admin('weather:set watershed:downpour');
  await c.admin('inventory:give bob watershed:wheelbarrow');
  await c.admin('teleport bob 415 114');
  await c.wait(20_000);
  // Three spits in the beck and the banks one higher, so that the water goes over the middle.
  const bank = [417, 417, 416, 416, 416, 414, 414, 414, 413, 415, 415, 415];
  for (const [n, x] of bank.entries()) {
    if (n % 4 === 0) await c.admin('inventory:give bob watershed:earth 4');
    await c.admin(`teleport bob ${x} 114`);
    await c.wait(300);
    const tipped = await bob.intent('ground:tip', { x, y: 113 });
    c.expect(tipped.ok, `earth is tipped at ${x}: ${JSON.stringify(tipped)}`);
    await c.wait(1700);
  }
  await c.admin('teleport bob 419 115');
  await c.admin('teleport capture 418 114');
  const breaches = (): number => bob.events().filter((e) => e.name === 'ground:changed' && (e.data as { how: string | null }).how === 'worn').length;
  // Some 20 s to fill, then a minute of strong water. The rain stops first, so that the picture is clear.
  await c.wait(45_000);
  c.expect(breaches() === 0, 'the bank still stands');
  await c.admin('weather:set clear');
  await c.wait(3000);
  c.record({ fps: 5 });
  await c.waitFor(() => breaches() > 0, { timeoutMs: SLOW, message: 'the bank wears down' });
  await c.wait(6000);
  await c.stop('bank-breach');
});
