import type { Bot } from '@flagstone-engine/bots';
import type { EntityId } from '@flagstone-engine/schema';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { scheduleText } from '../modules/board/sluice.ts';
import { Schedule } from '../modules/works/shared.ts';
import { give, idOf, openGame, startMap, taught } from './support/game.ts';

const no = (code: string) => ({ ok: false, code });
const OK = { ok: true };
const X = 250;
const Y = 200;
const use = (world: TestWorld) => {
  const m = world.server.modules;
  return { map: startMap(world), board: m.use('board'), works: m.use('works'), clock: m.use('valleyclock'), away: m.use('away') };
};
const go = async (world: TestWorld, name: string, x: number, y: number): Promise<void> => {
  world.command(`teleport ${name} ${x} ${y}`);
  await world.advance({ ticks: 2 });
};
const NIGHT = [true, false, false, true];
const NOON = [false, true, true, false];

/** Alice's sluice at X, Y, with bob beside it and carol too. */
async function sluice(world: TestWorld) {
  const [alice, bob, carol] = [await world.bot('alice'), await world.bot('bob'), await world.bot('carol')] as [Bot, Bot, Bot];
  taught(world, alice);
  give(world, alice, { sluice_kit: 1 });
  await go(world, 'alice', X, Y + 1);
  await go(world, 'bob', X + 3, Y);
  await go(world, 'carol', X - 1, Y);
  expect(await alice.intent('works:place', { x: X, y: Y, kit: 'watershed:sluice_kit' })).toEqual(OK);
  const id = (): EntityId => use(world).works.at(startMap(world), X, Y) as EntityId;
  return {
    alice,
    bob,
    carol,
    id,
    open: () => startMap(world).entities.get(id(), Schedule)?.open,
    offer: (bot: Bot, to: string, open: boolean[]) => bot.intent('board:offer', { x: X, y: Y, to, open }),
    agree: (bot: Bot, open: boolean[]) => bot.intent('board:agree', { x: X, y: Y, open }),
  };
}

scenario('an agreed schedule is changed by both together, not by one alone, and the sluice stays where it is', async (t) => {
  const world = await t.startGame(await openGame());
  const { alice, bob, carol, id, open, offer, agree } = await sluice(world);
  const stands = () => use(world).board.agreements();
  expect(await offer(bob, 'alice', NIGHT)).toEqual(no('not_your_sluice'));
  expect(await offer(alice, 'nobody', NIGHT)).toEqual(no('nobody_there'));
  expect(await offer(alice, 'bob', NIGHT)).toEqual(OK);
  // The offer is bob's, as it was read, and only while both are near.
  expect(await agree(carol, NIGHT)).toEqual(no('no_offer'));
  expect(await agree(bob, NOON)).toEqual(no('no_offer'));
  await go(world, 'bob', X + 4, Y);
  expect(await agree(bob, NIGHT)).toEqual(no('not_both_here'));
  expect(await offer(alice, 'bob', NIGHT)).toEqual(no('not_both_here'));
  await go(world, 'bob', X + 3, Y);
  expect(stands()).toEqual([]);
  expect(await agree(bob, NIGHT)).toEqual(OK);
  expect(open()).toEqual(NIGHT);
  expect(stands()).toMatchObject([{ owner: { name: 'alice' }, with: { name: 'bob' }, until: 28 * 24 }]);
  for (const name of ['alice', 'bob']) expect(use(world).away.list(use(world).away.characterOf(name) ?? '').at(-1)?.text).toContain('You signed an agreement');

  expect(await alice.intent('works:schedule', { entity: id(), open: NOON })).toEqual(no('agreed'));
  expect(await alice.intent('works:takeUp', { entity: id() })).toEqual(no('agreed'));
  expect(await offer(alice, 'carol', NOON)).toEqual(no('not_your_sluice'));
  expect(await offer(bob, 'alice', NOON)).toEqual(OK);
  expect(open()).toEqual(NIGHT);
  expect(await agree(alice, NOON)).toEqual(OK);
  expect(open()).toEqual(NOON);
  expect(stands()).toHaveLength(1);
  expect((await alice.intent('board:offer', { x: X, y: Y, to: 'bob', open: [true] })).ok).toBe(false);
});

scenario('an agreement survives a restart, lapses after 28 valley days, and both are told', async (t) => {
  const world = await t.startGame(await openGame());
  const { alice, bob, offer, agree } = await sluice(world);
  expect(await offer(alice, 'bob', NIGHT)).toEqual(OK);
  expect(await agree(bob, NIGHT)).toEqual(OK);
  await world.advance({ seconds: 12 });
  world.restart();
  const back = await world.bot('alice');
  await world.advance({ ticks: 2 });
  const { works, clock, away, board } = use(world);
  const id = works.at(startMap(world), X, Y);
  const last = (name: string) => away.list(away.characterOf(name) ?? '').at(-1)?.text;
  clock.pass(28 * 24 - 1);
  await world.advance({ ticks: 2 });
  expect(await back.intent('works:schedule', { entity: id, open: NOON })).toEqual(no('agreed'));
  clock.pass(1);
  await world.advance({ ticks: 2 });
  expect(board.agreements()).toEqual([]);
  expect(last('alice')).toContain('agreement with bob on the sluice');
  expect(last('bob')).toContain('has lapsed');
  expect(await back.intent('works:schedule', { entity: id, open: NOON })).toEqual(OK);
  expect(await back.intent('works:takeUp', { entity: id })).toEqual(OK);
  expect(idOf(back)).toBeGreaterThan(0);
});

scenario('a schedule in words', async () => {
  expect([[true, true, true, true], [false, false, false, false], [true, false, false, false], [true, false, true, true]].map(scheduleText)).toEqual([
    'open all day',
    'closed all day',
    'open in watch 1',
    'open in watches 1, 3 and 4',
  ]);
});
