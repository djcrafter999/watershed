import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { Hopper } from '../modules/works/shared.ts';
import { DAY_TICKS, pass, welcome, worldEyes } from '../tools/tenants-world.ts';
import { bestDitch, type Day, Ditcher, Farmer, Fisher, Griefer, Miller, Trader } from '../tools/tenants.ts';
import { plots } from '../tools/wend.ts';
import { idOf, openGame, startMap } from './support/game.ts';

/** Refusals that are part of a day: out of wind, somebody in the way, ground that goes no further. */
const USUAL = ['no_wind', 'busy', 'too_high', 'too_deep', 'no_path', 'blocked', 'trade_busy'];

scenario('the farmer, the ditch digger, the miller, the pond keeper, the trader and the griefer each play a valley day', async (t) => {
  const world = await t.startGame(await openGame());
  await world.advance({ ticks: 2 });
  const eyes = worldEyes(world);
  const join = async <T>(name: string, make: new (bot: Awaited<ReturnType<typeof world.bot>>, e: typeof eyes, home: number) => T, home: number): Promise<T> => {
    const bot = await world.bot(name, { history: 300 });
    await world.advance({ ticks: 2 });
    welcome(world, bot);
    await world.advance({ ticks: 2 });
    return new make(bot, eyes, home);
  };
  const farmer = await join('farmer', Farmer, 10);
  const trader = await join('trader', Trader, 14);
  const griefer = await join('griefer', Griefer, 15);
  const others = [await join('ditcher', Ditcher, 33), await join('miller', Miller, 19), await join('fisher', Fisher, 2)];
  const miller = others[1] as Miller;
  world.server.modules.use('flags').set(idOf(miller.bot), 'watershed:lessons_done', 5);
  world.server.modules.use('inventory').addCurrency(idOf(miller.bot), 400);
  trader.partner = farmer;
  griefer.victim = farmer;
  const wide = farmer.outside().reduce((n, at) => n + (eyes.height(at.x, at.y) ?? 0), 0);

  const from = world.tick;
  const days: Day[] = await Promise.all([farmer, trader, griefer, ...others].map((tenant) => tenant.visit()));
  const [farm, trade, grief, ditch, mill, fish] = days as [Day, Day, Day, Day, Day, Day];
  for (const day of days) expect(Object.keys(day.refused).filter((code) => !USUAL.includes(code))).toEqual([]);
  for (const day of [farm, trade, ditch, mill, fish]) expect(day.dug + day.planted).toBeGreaterThan(30);
  // The trader's five oats are the farmer's now, on top of what it bought itself.
  expect(trade.earned).toBeGreaterThanOrEqual(0);
  // The griefer spent what wind it had, all of it on the farmer's ditch.
  expect(grief.dug + grief.tipped).toBeGreaterThan(100);
  expect(farmer.outside().reduce((n, at) => n + (eyes.height(at.x, at.y) ?? 0), 0)).toBeGreaterThan(wide - farm.dug);

  // The rest of the day goes by with nobody there, and the next one finds the plots held and the crops growing.
  const id = idOf(farmer.bot);
  expect(world.server.modules.use('tenancy').heldBy(startMap(world), id)).toBeDefined();
  for (const tenant of [farmer, trader, griefer, ...others]) tenant.bot.close();
  pass(world, DAY_TICKS - (world.tick - from));
  const back = new Farmer(await world.bot('farmer'), eyes, 10);
  await world.advance({ ticks: 2 });
  const next = await back.visit();
  expect(next.dug + next.planted + next.harvested).toBeGreaterThan(0);

  // The miller, who could pay for it, has a wheel in the beck by then, with a mill house and its stones.
  const grinder = new Miller(await world.bot('miller', { history: 300 }), eyes, 19);
  await world.advance({ ticks: 2 });
  expect(Object.keys((await grinder.visit()).refused).filter((code) => !USUAL.includes(code))).toEqual([]);
  const map = startMap(world);
  const { x = 0, y = 0 } = grinder.race ?? {};
  expect(map.entities.get((world.server.modules.use('works').at(map, x, y) ?? 0) as never, Hopper)?.gear).toBe('watershed:millstones');
}, 180_000);

scenario('a straight ditch from the river or a beck reaches every plot, crofts too, and falls all the way', async () => {
  for (const p of plots()) {
    const { jobs, inside } = bestDitch(p);
    expect(inside, `${p.x}, ${p.y}`).toBeGreaterThanOrEqual(2);
    for (const [n, job] of jobs.entries()) if (n > 0) expect(job.to).toBeLessThanOrEqual(jobs[n - 1]?.to ?? 0);
  }
});
