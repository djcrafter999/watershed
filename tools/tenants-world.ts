import type { Bot } from '@flagstone-engine/bots';
import type { EntityId } from '@flagstone-engine/schema';
import type { MapInstance } from '@flagstone-engine/sim';
import type { TestWorld } from '@flagstone-engine/testkit';
import type {} from '../modules/crops/shared.ts';
import type {} from '../modules/ground/shared.ts';
import type {} from '../modules/valleyclock/shared.ts';
import type {} from '../modules/water/shared.ts';
import type { Eyes } from './tenants.ts';

/** Scripted tenants (`tenants.ts`) in a test world, which plays a day as fast as the machine can. */

export const HOUR_TICKS = 12_000;
export const DAY_TICKS = 24 * HOUR_TICKS;

const valleyOf = (world: TestWorld): MapInstance => {
  const map = world.instance();
  if (map === undefined) throw new Error('The valley is not running.');
  return map;
};

/** Sees the land as the server has it. Asks anew each time, so it goes on after a restart. */
export function worldEyes(world: TestWorld): Eyes {
  const use = () => world.server.modules;
  const kinds = world.project.content.get('crops');
  return {
    height: (x, y) => use().use('ground').height(valleyOf(world), x, y),
    pails: (x, y) => use().use('water').pails(valleyOf(world), x, y) ?? 0,
    wetness: (x, y) => use().use('crops').wetness(valleyOf(world), x, y),
    crop: (x, y) => {
      const c = use().use('crops').at(valleyOf(world), x, y);
      const kind = c === undefined ? undefined : (kinds?.get(c.crop as never)?.value as { seed: string; hours: number } | undefined);
      return c === undefined || kind === undefined ? undefined : { seed: kind.seed, ripe: c.growth >= kind.hours };
    },
  };
}

/** Counts lessons as done, the first two or as many as said, and hands over what those two give and the first seeds. After five the miller sells works. */
export function welcome(world: TestWorld, bot: Bot, lessons = 2): void {
  const m = world.server.modules;
  const id = bot.self().id as EntityId;
  m.use('flags').set(id, 'watershed:lessons_done', lessons);
  m.use('flags').set(id, 'watershed:knows_osier');
  for (const [item, n] of [['spade', 1], ['hand_barrow', 1], ['osier_setts', 6], ['barley_seed', 8], ['turnip_seed', 8]] as const) m.use('inventory').give(id, `watershed:${item}`, n);
}

/** Lets time pass with nobody at the keys. The server ticks at once, without waiting for bots. */
export function pass(world: TestWorld, ticks: number): void {
  for (let n = 0; n < ticks; n++) world.server.tick();
}
