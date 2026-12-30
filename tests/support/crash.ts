import { appendFileSync } from 'node:fs';
import { Built } from '@flagstone-engine/building/shared';
import { SqliteStorage } from '@flagstone-engine/server';
import { Position } from '@flagstone-engine/sim';
import { startGame, type TestWorld } from '@flagstone-engine/testkit';
import { Hopper, MILL_HOUSE } from '../../modules/works/shared.ts';
import { give, idOf, onSlope, slope } from './game.ts';

/**
 * A mill at work in a process of its own that ends as a power cut would
 * end it, for `tests/crash.test.ts`:
 *   node crash.ts <database> <log> save <n>    inside the nth save, half written
 *   node crash.ts <database> <log> tick <n>    n ticks in, between saves
 * It logs what each save is about to hold.
 */
const X = 30;
const WHEEL = 62;
const FIELD = { x: 40, y: 58 };
const FLOUR_PRICE = 5;

/** What must agree after a crash: grain, flour and coin wherever they are, the land and the crop. */
export function stock(world: TestWorld, player: number) {
  const m = world.server.modules;
  const map = slope(world);
  const wheel = m.use('works').at(map, X, WHEEL);
  const hopper = wheel === undefined ? undefined : map.entities.get(wheel, Hopper);
  const bag = m.use('inventory');
  const count = (item: string): number => bag.count(player as never, `watershed:${item}`);
  return {
    barley: count('barley'),
    flour: count('flour'),
    coin: bag.currency(player as never),
    loads: hopper?.loads ?? 0,
    products: hopper?.products ?? 0,
    height: m.use('ground').height(map, FIELD.x + 2, FIELD.y),
    growth: m.use('crops').at(map, FIELD.x, FIELD.y)?.growth,
  };
}
/** Every sheaf there ever was: in the bag, in the hopper, ground, or sold. */
export const sheaves = (s: ReturnType<typeof stock>): number => s.barley + s.loads + s.products + s.flour + s.coin / FLOUR_PRICE;

async function work(database: string, log: string, when: 'save' | 'tick', n: number): Promise<never> {
  const storage = new SqliteStorage({ path: database });
  const world = await startGame(await onSlope(), { storage });
  const alice = await world.bot('alice');
  await world.advance({ ticks: 2 });
  const map = slope(world);
  const m = world.server.modules;
  const [works, water, ground, bag, clock] = [m.use('works'), m.use('water'), m.use('ground'), m.use('inventory'), m.use('valleyclock')];
  const id = idOf(alice);
  const must = async (name: string, data: unknown): Promise<void> => {
    const r = await alice.intent(name, data);
    if (!r.ok) throw new Error(`${name}: ${r.code}`);
  };
  if (works.at(map, X, WHEEL) === undefined) {
    for (let y = 60; y <= 64; y++) for (const x of [X - 1, X, X + 1]) ground.setHeight(map, x, y, x === X && y > 60 && y < 64 ? (y > WHEEL ? 9 : 14) : 19);
    give(world, alice, { wheel_kit: 1, millstones: 1, barley: 90, barley_seed: 1 });
    // What is sold is counted from nothing.
    bag.addCurrency(id, -bag.currency(id));
    world.command(`teleport alice ${FIELD.x} ${FIELD.y}`);
    await world.advance({ ticks: 2 });
    await must('crops:plant', { ...FIELD, seed: 'watershed:barley_seed' });
    world.command(`teleport alice ${X} ${WHEEL}`);
    await world.advance({ ticks: 2 });
    await must('works:place', { x: X, y: WHEEL, kit: 'watershed:wheel_kit' });
    const house = map.entities.create();
    map.entities.set(house, Built, { buildable: MILL_HOUSE } as never);
    map.entities.set(house, Position, { x: X + 2, y: WHEEL, floor: 0, facing: 'south' });
    await must('works:gear', { entity: works.at(map, X, WHEEL), gear: 'watershed:millstones' });
  }
  const entity = works.at(map, X, WHEEL);

  const die = (): unknown => process.kill(process.pid, 'SIGKILL');
  const inner = storage as unknown as { saveInstance(...args: unknown[]): void };
  const saveInstance = inner.saveInstance;
  const save = storage.save.bind(storage);
  let saves = 0;
  storage.save = (batch, now) => {
    saves++;
    if (when === 'save' && saves === n) {
      // The characters and half of the map are written, and the save is not finished.
      inner.saveInstance = (...args) => {
        saveInstance.apply(storage, args);
        die();
      };
    }
    save(batch, now);
    appendFileSync(log, `${JSON.stringify(stock(world, id))}\n`);
  };
  const tick = world.server.tick.bind(world.server);
  let ticks = 0;
  world.server.tick = () => {
    if (when === 'tick' && ++ticks === n) die();
    if (world.tick % 40 === 0) for (const [dy, pails] of [[-1, 0], [0, 16], [1, 0]] as const) water.setPails(map, X, WHEEL + dy, pails);
    return tick();
  };
  for (let round = 0; ; round++) {
    // An hour's milling, then the flour out and sold, and the hopper filled up.
    for (let part = 0; part < 7; part++) {
      ground.setHeight(map, FIELD.x + 2, FIELD.y, 15 + ((round + part) % 5));
      await world.advance({ ticks: 37 });
      const { barley, loads, products } = stock(world, id);
      if (part === 2 && products > 0) await must('works:unload', { entity, what: 'products' });
      if (part === 4 && barley > 0 && loads + products < 20) await must('works:load', { entity, load: 'watershed:barley', count: Math.min(9, barley) });
      const { flour } = stock(world, id);
      if (part === 5 && flour > 0) {
        bag.take(id, 'watershed:flour', flour);
        bag.addCurrency(id, flour * FLOUR_PRICE);
      }
    }
    clock.pass(1);
  }
}

const [, script, database, log, when, n] = process.argv;
if (script?.endsWith('support/crash.ts') === true) await work(database ?? '', log ?? '', when === 'save' ? 'save' : 'tick', Number(n));
