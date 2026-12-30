import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { type ComponentValue, type MapInstance, OK, reject } from '@flagstone-engine/sim';
import type { GroundField } from '../ground/shared.ts';
import { HOURS_A_DAY } from '../valleyclock/calendar.ts';
import { MeanFlow } from './mean.ts';
import type { Standing } from './server.ts';
import {
  CARP,
  CARP_FRY,
  DEEP,
  EEL,
  FISH_NET,
  HERON,
  NetIntent,
  Pond,
  POND_LIMIT,
  POND_TILES,
  StockIntent,
  TakeEelsIntent,
  Trap,
  TRAP_FLOW,
  TRAP_HOLDS,
  type worksModule,
} from './shared.ts';

type Fish = ComponentValue<typeof Pond>;
interface Measured {
  /** The pond's tiles: still and deep, joined side by side. */
  readonly tiles: ReadonlySet<number>;
  /** A shallow wet tile at its edge, where a heron can stand. */
  readonly edge: number | undefined;
}
/** The most hours made up for at once, a season. */
const MOST_HOURS = 7 * HOURS_A_DAY;

/** The still, deep water a tile is part of. When it runs just now, as where a ditch comes in, a tile beside it will do. */
export function measure(field: GroundField, pails: Uint8Array, flow: (i: number) => number, from: number): Measured {
  const { width } = field;
  const deep = (i: number): boolean => (pails[i] ?? 0) >= DEEP && flow(i) <= 1;
  const tiles = new Set<number>();
  const start = [from, from + 1, from + width, from - 1, from - width].find(deep);
  if (start === undefined) return { tiles, edge: undefined };
  tiles.add(start);
  let edge: number | undefined;
  // A Set gives what is added while it is read, too.
  for (const i of tiles)
    for (const j of [i + 1, i + width, i - 1, i - width]) {
      if (tiles.has(j)) continue;
      const p = pails[j] ?? 0;
      if (p > 0 && p < DEEP) edge ??= j;
      if (tiles.size < POND_LIMIT && deep(j)) tiles.add(j);
    }
  return { tiles, edge };
}

/** One valley hour for the fish of a pond with this many deep tiles; `room` is how many it can hold. */
export function fishHour(fish: Fish, hour: number, deep: number, room: number, heron: boolean): Fish {
  let { carp, fry } = fish;
  const all = carp + fry;
  const lose = (n: number): void => {
    const small = Math.min(n, fry);
    fry -= small;
    carp -= Math.min(carp, n - small);
  };
  if (all > 0 && deep < POND_TILES) lose(Math.ceil(all / 4));
  else if (all > 0 && hour % HOURS_A_DAY === 0) {
    const grown = Math.ceil(fry / 3);
    carp += grown;
    fry += Math.max(0, Math.min(Math.max(1, Math.floor(all / 10)), room - all)) - grown;
    // A heron takes one that is worth its while.
    if (heron && carp > 0) carp--;
    else if (heron) fry--;
  }
  return { deep, carp, fry, hour };
}

/** Stew stakes with their ponds, carp and herons, and eel traps. */
export function ponds(
  ctx: ServerContext<typeof worksModule>,
  works: {
    all(instance: MapInstance): Standing[];
    own(instance: MapInstance, entity: EntityId, id: number): Standing | string;
    /** Tells the owner of a works, once a valley day for each `about`. */
    tell(instance: MapInstance, w: Standing, about: string, text: (where: string) => string): void;
  },
): void {
  const { world } = ctx;
  const inventory = ctx.use('inventory');
  const ground = ctx.use('ground');
  const water = ctx.use('water');
  const clock = ctx.use('valleyclock');
  const npc = ctx.use('npc');
  const parts = world.ticksFor(water.config.stepMs);
  const audio = ctx.use('audio');
  const flows = new MeanFlow();
  /** The heron at each stake. */
  const herons = new Map<EntityId, EntityId>();

  const look = (instance: MapInstance, field: GroundField, w: Standing): Measured => {
    const pails = water.tiles(instance);
    if (pails === undefined) return { tiles: new Set(), edge: undefined };
    return measure(field, pails, (i) => water.flow(instance, i % field.width, Math.floor(i / field.width)), w.y * field.width + w.x);
  };
  const fishOf = (instance: MapInstance, id: EntityId): number => {
    const fish = instance.entities.get(id, Pond);
    return fish === undefined ? 0 : fish.carp + fish.fry;
  };
  const stakes = (instance: MapInstance): Standing[] => works.all(instance).filter((w) => instance.entities.has(w.id, Pond));
  /** A stake's pond as it is now, with the other stakes that stand in it. */
  const pondOf = (instance: MapInstance, field: GroundField, w: Standing) => {
    const found = look(instance, field, w);
    const others = stakes(instance).filter((s) => s.id !== w.id && found.tiles.has(s.y * field.width + s.x));
    return { ...found, deep: found.tiles.size, others, room: found.tiles.size - others.reduce((n, s) => n + fishOf(instance, s.id), 0) };
  };

  const keepHeron = (instance: MapInstance, field: GroundField, id: EntityId, edge: number | undefined): void => {
    const heron = herons.get(id);
    const alive = heron !== undefined && instance.entities.exists(heron);
    if (edge === undefined) {
      if (alive) npc.despawn(heron);
      herons.delete(id);
      return;
    }
    if (alive || [...herons.values()].filter((h) => instance.entities.exists(h)).length >= ctx.config.herons) return;
    const made = npc.spawn(instance, HERON, { x: edge % field.width, y: Math.floor(edge / field.width), floor: 0 });
    if (made !== null) herons.set(id, made);
  };

  const hourOf = new Map<string, number>();
  ctx.system({
    id: 'works:ponds',
    after: ['water:flow', 'works:apply'],
    run: (instance) => {
      if (world.tick % parts !== 0) return;
      const field = ground.field(instance);
      if (field === undefined) return;
      const { entities } = instance;
      const all = works.all(instance);
      for (const w of all) if (entities.has(w.id, Trap)) flows.add(w.id, w, water.flow(instance, w.x, w.y), water.to(instance, w.x, w.y));
      const { hours } = clock.time();
      if (hourOf.get(instance.key) === hours) return;
      hourOf.set(instance.key, hours);
      flows.prune((id) => world.instances.list().some((i) => i.entities.exists(id)));
      for (const { id } of all) {
        const trap = entities.get(id, Trap);
        if (trap === undefined || trap.hour === hours) continue;
        const days = Math.max(0, Math.floor(hours / HOURS_A_DAY) - Math.floor(trap.hour / HOURS_A_DAY));
        entities.set(id, Trap, { hour: hours, eels: flows.get(id).flow >= TRAP_FLOW ? Math.min(TRAP_HOLDS, trap.eels + days) : trap.eels });
      }
      const seen = new Set<EntityId>();
      for (const w of all) {
        let fish = entities.get(w.id, Pond);
        if (fish === undefined) continue;
        const pond = pondOf(instance, field, w);
        const before = fish.carp + fish.fry;
        // One heron for a pond, however many stakes stand in it.
        const heron = pond.edge !== undefined && !pond.others.some((s) => seen.has(s.id));
        const fished = heron && before > 0 && Math.floor(hours / HOURS_A_DAY) > Math.floor(fish.hour / HOURS_A_DAY);
        for (let h = Math.max(fish.hour, hours - MOST_HOURS) + 1; h <= hours; h++) fish = fishHour(fish, h, pond.deep, pond.room, heron);
        if (fish.deep !== pond.deep || fish.hour !== hours) fish = { ...fish, deep: pond.deep, hour: hours };
        entities.set(w.id, Pond, fish);
        const left = fish.carp + fish.fry;
        if (left < before && pond.deep < POND_TILES)
          works.tell(instance, w, left === 0 ? 'lost' : 'dying', (where) =>
            left === 0 ? `Your pond ${where} ran dry, and its last fish are dead.` : `Your pond ${where} is too small for its fish, and they are dying. ${left} are left.`,
          );
        const stands = heron && fish.carp + fish.fry > 0;
        if (stands) seen.add(w.id);
        keepHeron(instance, field, w.id, stands ? pond.edge : undefined);
        const bird = herons.get(w.id);
        if (fished && bird !== undefined && entities.exists(bird)) audio.play('watershed:snd_heron_call', bird);
      }
      for (const [id, heron] of herons) {
        if (world.instances.list().some((i) => i.entities.exists(id))) continue;
        if (entities.exists(heron)) npc.despawn(heron);
        herons.delete(id);
      }
    },
  });

  /** The character's own stake beside it, with its pond measured, or why not. */
  const ownPond = (instance: MapInstance, entity: EntityId, id: number) => {
    const w = works.own(instance, entity, id);
    if (typeof w === 'string') return w;
    const fish = instance.entities.get(w.id, Pond);
    const field = ground.field(instance);
    if (fish === undefined || field === undefined) return 'no_pond';
    return { w, fish, pond: pondOf(instance, field, w) };
  };
  ctx.intent(StockIntent, (instance, entity, { entity: id, count }) => {
    const p = ownPond(instance, entity, id);
    if (typeof p === 'string') return reject(p);
    const { w, fish, pond } = p;
    if (pond.deep < POND_TILES) return reject('pond_small');
    if (fish.carp + fish.fry + count > pond.room) return reject('pond_full');
    if (!inventory.take(entity, CARP_FRY, count)) return reject('no_fry');
    instance.entities.set(w.id, Pond, { ...fish, deep: pond.deep, fry: fish.fry + count });
    return OK;
  });
  ctx.intent(NetIntent, (instance, entity, { entity: id }) => {
    const p = ownPond(instance, entity, id);
    if (typeof p === 'string') return reject(p);
    if (inventory.count(entity, FISH_NET) < 1) return reject('no_net');
    if (p.fish.carp < 1) return reject(p.fish.fry > 0 ? 'only_fry' : 'no_fish');
    if (inventory.give(entity, CARP, 1) > 0) return reject('bag_full');
    instance.entities.set(p.w.id, Pond, { ...p.fish, deep: p.pond.deep, carp: p.fish.carp - 1 });
    return OK;
  });
  ctx.intent(TakeEelsIntent, (instance, entity, { entity: id }) => {
    const w = works.own(instance, entity, id);
    if (typeof w === 'string') return reject(w);
    const trap = instance.entities.get(w.id, Trap);
    if (trap === undefined || trap.eels === 0) return reject('no_eels');
    const left = inventory.give(entity, EEL, trap.eels);
    if (left === trap.eels) return reject('bag_full');
    instance.entities.set(w.id, Trap, { ...trap, eels: left });
    return OK;
  });
}
