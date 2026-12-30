import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { plots } from '../tools/wend.ts';
import { openGame, taught } from './support/game.ts';

const DAY = 24;
const YEAR = 28 * DAY;
const use = (world: TestWorld) => ({ clock: world.server.modules.use('valleyclock'), away: world.server.modules.use('away') });
const pass = async (world: TestWorld, hours: number): Promise<void> => {
  use(world).clock.pass(hours);
  await world.advance({ ticks: 3 });
};
const idOf = (world: TestWorld, name: string): string => use(world).away.characterOf(name) ?? '';
const kept = (world: TestWorld, name: string): boolean => use(world).away.list(idOf(world, name)).length > 0;

scenario('the list of a character unseen for a valley year is dropped, a tenant and one who is here keep theirs', async (t) => {
  const world = await t.startGame(await openGame());
  const [guest, tenant] = [await world.bot('guest'), await world.bot('tenant')];
  await world.bot('here');
  taught(world, tenant);
  const [home] = plots();
  world.command(`teleport tenant ${(home?.x ?? 0) + 5} ${(home?.y ?? 0) + 5}`);
  await world.advance({ ticks: 12 });
  expect(await tenant.intent('building:claim', {})).toEqual({ ok: true });
  for (const name of ['guest', 'tenant', 'here']) use(world).away.report(idOf(world, name), 'The rooks have been talking about you.');
  guest.close();
  tenant.close();
  await world.advance({ seconds: 12 });

  await pass(world, YEAR - DAY);
  // What is told in the meantime is not a visit.
  use(world).away.report(idOf(world, 'guest'), 'They have stopped.');
  expect(kept(world, 'guest')).toBe(true);
  world.restart();
  await world.advance({ ticks: 3 });
  await pass(world, 2 * DAY);
  expect(kept(world, 'guest')).toBe(false);
  expect(kept(world, 'tenant')).toBe(true);
  // The name stays, for notices, and the list begins again with the next report.
  expect(idOf(world, 'guest')).not.toBe('');
  use(world).away.report(idOf(world, 'guest'), 'They began again.');
  await pass(world, DAY);
  expect(kept(world, 'guest')).toBe(true);
}, 60_000);

scenario('a visit within the year keeps the list for another', async (t) => {
  const world = await t.startGame(await openGame());
  const guest = await world.bot('guest');
  use(world).away.report(idOf(world, 'guest'), 'The rooks have been talking about you.');
  guest.close();
  await pass(world, YEAR - DAY);
  const again = await world.bot('guest');
  await world.advance({ ticks: 3 });
  again.close();
  await world.advance({ seconds: 12 });
  await pass(world, YEAR - DAY);
  expect(kept(world, 'guest')).toBe(true);
  await pass(world, 2 * DAY);
  expect(kept(world, 'guest')).toBe(false);
}, 60_000);
