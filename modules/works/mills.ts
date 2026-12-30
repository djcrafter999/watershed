import { Built } from '@flagstone-engine/building/shared';
import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { type MapInstance, OK, Position, reject, Sprite } from '@flagstone-engine/sim';
import { MeanFlow } from './mean.ts';
import type { Standing } from './server.ts';
import {
  GearIntent,
  Hopper,
  HOPPER,
  LOAD_WORK,
  LoadIntent,
  LookIntent,
  MAX_POWER,
  MILL_HOUSE,
  UnloadIntent,
  Works,
  type WorksApi,
  WheelEvent,
  type WheelState,
  WORKS_SPRITE,
  type worksModule,
} from './shared.ts';

const EMPTY = { gear: null, load: null, loads: 0, products: 0, done: 0 };
interface Wheel extends WheelState {
  readonly house: boolean;
  /** Work done since the hopper was last settled. */
  readonly work: number;
}

/** Mill wheels: their power, and the hoppers of those with gear and a mill house. */
export function mills(
  ctx: ServerContext<typeof worksModule>,
  works: {
    all(instance: MapInstance): Standing[];
    own(instance: MapInstance, entity: EntityId, id: number): Standing | string;
    count(instance: MapInstance, entity: EntityId): void;
    milled: Parameters<WorksApi['onMilled']>[0];
    /** Tells the owner of a works, once a valley day for each `about`. */
    tell(instance: MapInstance, w: Standing, about: string, text: (where: string) => string): void;
  },
): (id: EntityId) => WheelState | undefined {
  const { world } = ctx;
  const { wheelFlow, houseRange } = ctx.config;
  const inventory = ctx.use('inventory');
  const ground = ctx.use('ground');
  const water = ctx.use('water');
  const clock = ctx.use('valleyclock');
  const gears = [...ctx.content('mill_gear').values()];
  const parts = world.ticksFor(water.config.stepMs);
  const flows = new MeanFlow();
  const wheels = new Map<EntityId, Wheel>();

  const housesOn = (instance: MapInstance) =>
    instance.entities.with(Built, Position).flatMap((id) => (instance.entities.get(id, Built)?.buildable === MILL_HOUSE ? (instance.entities.get(id, Position) ?? []) : []));
  const houseBy = (instance: MapInstance, x: number, y: number, houses = housesOn(instance)): boolean =>
    houses.some((h) => Math.max(Math.abs(h.x - x), Math.abs(h.y - y)) <= houseRange);

  /** Turns the work done since the last time into products, and writes the hopper. */
  const settle = (instance: MapInstance, id: EntityId): void => {
    const wheel = wheels.get(id);
    const hopper = instance.entities.get(id, Hopper);
    if (wheel === undefined || hopper === undefined || wheel.work === 0) return;
    wheels.set(id, { ...wheel, work: 0 });
    const work = hopper.done + wheel.work;
    const made = Math.min(Math.floor(work / LOAD_WORK), hopper.loads, HOPPER - hopper.products);
    const loads = hopper.loads - made;
    const products = hopper.products + made;
    // A wheel that ran out of loads or of room did nothing more.
    const done = loads === 0 || products === HOPPER ? 0 : work - made * LOAD_WORK;
    if (made > 0 || done !== hopper.done) instance.entities.set(id, Hopper, { ...hopper, loads, products, done });
    const product = gears.find((g) => g.gear === hopper.gear && g.load === hopper.load)?.product;
    const owner = instance.entities.get(id, Works);
    if (made > 0 && product !== undefined && owner !== undefined) works.milled(instance, { id: owner.owner, name: owner.ownerName }, product, made);
  };

  let settled = -1;
  const due = new Set<string>();
  ctx.system({
    id: 'works:mills',
    after: ['water:flow', 'works:apply'],
    run: (instance) => {
      if (world.tick % parts !== 0) return;
      const { hours } = clock.time();
      if (hours !== settled) {
        settled = hours;
        for (const other of world.instances.list()) due.add(other.key);
      }
      const hour = due.delete(instance.key);
      const houses = housesOn(instance);
      for (const { id, x, y, kind, owner, kindId } of works.all(instance)) {
        if (kind.turns === undefined) continue;
        const old = wheels.get(id);
        const { flow, dx, dy } = flows.add(id, { x, y }, water.flow(instance, x, y), water.to(instance, x, y));
        const drop = flow === 0 ? 0 : Math.max(0, (ground.height(instance, x, y) ?? 0) - (ground.height(instance, x + dx, y + dy) ?? 0));
        const power = flow < wheelFlow ? 0 : Math.min(MAX_POWER, Math.floor(flow * drop));
        const hopper = instance.entities.get(id, Hopper);
        const house = hopper !== undefined && houseBy(instance, x, y, houses);
        const mills = house && hopper.loads > 0 && hopper.products < HOPPER;
        wheels.set(id, { flow, drop, power, house, work: (old?.work ?? 0) + (mills ? (power * water.config.stepMs) / 1000 : 0) });
        const animation = power > 0 ? kind.turns : kind.animation;
        if (instance.entities.get(id, Sprite)?.animation !== animation) instance.entities.set(id, Sprite, { spriteId: WORKS_SPRITE, animation });
        if (!hour) continue;
        settle(instance, id);
        const now = instance.entities.get(id, Hopper);
        if (hopper === undefined || now === undefined || now.products === hopper.products) continue;
        const w = { id, x, y, kind, owner, kindId };
        if (now.loads === 0) works.tell(instance, w, 'empty', (where) => `Your mill ${where} ran out of loads. ${now.products} products are ready.`);
        else if (now.products === HOPPER) works.tell(instance, w, 'full', (where) => `The hopper of your mill ${where} is full, and it stopped.`);
      }
      if (!hour) return;
      const exists = (id: EntityId): boolean => world.instances.list().some((i) => i.entities.exists(id));
      for (const id of wheels.keys()) if (!exists(id)) wheels.delete(id);
      flows.prune(exists);
    },
  });
  // ENGINE-GAP: https://github.com/djcrafter999/watershed/issues/8. A module is not told that the
  // server stops, but each player leaves when it does. Remove when the engine has a hook for a stop.
  ctx.onPlayerLeave((_instance, player) => {
    if (ctx.players().some((p) => p.entity !== player)) return;
    for (const instance of world.instances.list()) for (const id of instance.entities.with(Hopper)) settle(instance, id);
  });

  /** The character's own wheel beside it, settled up to now, or why not. */
  const ownWheel = (instance: MapInstance, entity: EntityId, id: number): Standing | string => {
    const w = works.own(instance, entity, id);
    if (typeof w === 'string') return w;
    if (w.kind.turns === undefined) return 'no_wheel';
    settle(instance, w.id);
    return w;
  };
  ctx.intent(LookIntent, (instance, entity, { entity: id }) => {
    const w = works.own(instance, entity, id);
    // Anyone may look, but only from beside it.
    if (w === 'no_works' || w === 'too_far') return reject(w);
    const wheel = wheels.get(id as EntityId);
    if (wheel === undefined) return OK;
    settle(instance, id as EntityId);
    const at = works.all(instance).find((s) => s.id === id);
    if (at === undefined) return OK;
    const { flow, drop, power } = wheel;
    ctx.notify(WheelEvent, { entity: id, flow, drop, power, house: houseBy(instance, at.x, at.y) }, [entity]);
    return OK;
  });
  ctx.intent(GearIntent, (instance, entity, { entity: id, gear }) => {
    const w = ownWheel(instance, entity, id);
    if (typeof w === 'string') return reject(w);
    const hopper = instance.entities.get(w.id, Hopper);
    if (gear === null) {
      if (hopper === undefined || hopper.gear === null) return reject('no_gear');
      if (hopper.loads + hopper.products > 0) return reject('hopper_in_use');
      if (inventory.give(entity, hopper.gear, 1) > 0) return reject('bag_full');
      instance.entities.set(w.id, Hopper, EMPTY);
    } else {
      if (hopper !== undefined && hopper.gear !== null) return reject('has_gear');
      if (!gears.some((g) => g.gear === gear) || inventory.count(entity, gear) < 1) return reject('no_gear');
      if (!houseBy(instance, w.x, w.y)) return reject('no_mill_house');
      inventory.take(entity, gear, 1);
      instance.entities.set(w.id, Hopper, { ...EMPTY, gear });
    }
    works.count(instance, entity);
    return OK;
  });
  ctx.intent(LoadIntent, (instance, entity, { entity: id, load, count }) => {
    const w = ownWheel(instance, entity, id);
    if (typeof w === 'string') return reject(w);
    const hopper = instance.entities.get(w.id, Hopper);
    if (hopper === undefined || hopper.gear === null) return reject('no_gear');
    if (!gears.some((g) => g.gear === hopper.gear && g.load === load)) return reject('wrong_load');
    if (hopper.load !== null && hopper.load !== load) return reject('hopper_in_use');
    if (hopper.loads + count > HOPPER) return reject('hopper_full');
    if (!inventory.take(entity, load, count)) return reject('no_load');
    instance.entities.set(w.id, Hopper, { ...hopper, load, loads: hopper.loads + count });
    return OK;
  });
  ctx.intent(UnloadIntent, (instance, entity, { entity: id, what }) => {
    const w = ownWheel(instance, entity, id);
    if (typeof w === 'string') return reject(w);
    const hopper = instance.entities.get(w.id, Hopper);
    const kind = gears.find((g) => g.gear === hopper?.gear && g.load === hopper?.load);
    if (hopper === undefined || kind === undefined || hopper[what] === 0) return reject('hopper_empty');
    const left = inventory.give(entity, what === 'loads' ? kind.load : kind.product, hopper[what]);
    if (left === hopper[what]) return reject('bag_full');
    const next = { ...hopper, [what]: left };
    // A load that is taken out takes the work on it along.
    if (next.loads === 0) next.done = 0;
    if (next.loads + next.products === 0) next.load = null;
    instance.entities.set(w.id, Hopper, next);
    return OK;
  });

  return (id) => {
    const wheel = wheels.get(id);
    return wheel === undefined ? undefined : { flow: wheel.flow, drop: wheel.drop, power: wheel.power };
  };
}
