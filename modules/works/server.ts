import { PlaceIntent as BuildIntent } from '@flagstone-engine/building/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import { type MapInstance, Name, OK, PlayerControlled, Position, reject, Sprite } from '@flagstone-engine/sim';
import { chunkOf } from '../ground/shared.ts';
import { gauges } from './gauges.ts';
import { fallowKits } from './kept.ts';
import { mills } from './mills.ts';
import { ponds } from './ponds.ts';
import {
  GateEvent,
  Gauge,
  Hopper,
  MILLS_BUILT,
  PlaceIntent,
  Pond,
  Schedule,
  ScheduleIntent,
  TakeUpIntent,
  Trap,
  WATCHES,
  Works,
  WORKS_OWNED,
  WORKS_SPRITE,
  type WorksApi,
  type WorksKind,
  worksModule,
} from './shared.ts';

export interface Standing {
  readonly id: EntityId;
  readonly x: number;
  readonly y: number;
  readonly owner: string;
  readonly kindId: string;
  readonly kind: WorksKind;
}

export const works = defineServer(worksModule, (ctx): WorksApi => {
  const { config, world } = ctx;
  const inventory = ctx.use('inventory');
  const flags = ctx.use('flags');
  const ground = ctx.use('ground');
  const water = ctx.use('water');
  const crops = ctx.use('crops');
  const clock = ctx.use('valleyclock');
  const tenancy = ctx.use('tenancy');
  const places = ctx.use('places');
  const away = ctx.use('away');
  const kinds = ctx.content('works');

  const characterOf = (instance: MapInstance, entity: EntityId): string | undefined =>
    instance.entities.get(entity, PlayerControlled)?.characterId;
  const standing = (instance: MapInstance, id: EntityId): Standing | undefined => {
    const w = instance.entities.get(id, Works);
    const at = instance.entities.get(id, Position);
    const kind = w === undefined ? undefined : kinds.get(w.kind);
    return w === undefined || at === undefined || kind === undefined ? undefined : { id, x: at.x, y: at.y, owner: w.owner, kindId: w.kind, kind };
  };
  const all = (instance: MapInstance): Standing[] => [...instance.entities.with(Works)].flatMap((id) => standing(instance, id) ?? []);
  const at = (instance: MapInstance, x: number, y: number): EntityId | undefined =>
    instance.index.at(x, y, 0).find((id) => instance.entities.has(id, Works));
  const near = (instance: MapInstance, entity: EntityId, x: number, y: number): boolean => {
    const pos = instance.entities.get(entity, Position);
    return pos !== undefined && pos.floor === 0 && Math.max(Math.abs(pos.x - x), Math.abs(pos.y - y)) <= 1;
  };
  const isOpen = (instance: MapInstance, id: EntityId): boolean | undefined =>
    instance.entities.get(id, Schedule)?.open[clock.time().watch - 1];

  /** What the water was last told of each map's works: the tile and how high it stands. */
  const told = new Map<string, { field: unknown; tiles: Map<number, string> }>();
  /** Tells the water how high each works stands now, and shows gates as they are. */
  const apply = (instance: MapInstance): void => {
    const field = ground.field(instance);
    if (field === undefined) return;
    const old = told.get(instance.key);
    const before = old?.field === field ? old.tiles : new Map<number, string>();
    const now = new Map<number, string>();
    for (const { id, x, y, kind } of all(instance)) {
      const shut = kind.closed !== undefined && isOpen(instance, id) === false;
      const animation = shut && kind.closed !== undefined ? kind.closed : kind.animation;
      if (kind.closed !== undefined && instance.entities.get(id, Sprite)?.animation !== animation) {
        instance.entities.set(id, Sprite, { spriteId: WORKS_SPRITE, animation });
        ctx.notify(GateEvent, { x, y, open: !shut }, [...ground.watchers(instance, chunkOf(field.chunksWide, x, y))]);
      }
      const spits = kind.closed === undefined || shut ? kind.raises : 0;
      if (spits === 0) continue;
      const notch = kind.on === 'bed';
      const i = y * field.width + x;
      const text = `${spits} ${notch}`;
      now.set(i, text);
      if (before.get(i) !== text) water.raise(instance, x, y, spits, notch);
    }
    for (const i of before.keys()) if (!now.has(i)) water.raise(instance, i % field.width, Math.floor(i / field.width), 0);
    told.set(instance.key, { field, tiles: now });
  };
  let struck = -1;
  const due = new Set<string>();
  ctx.system({
    id: 'works:apply',
    after: ['valleyclock:tick', 'ground:load'],
    before: ['water:flow'],
    run: (instance) => {
      const { hours } = clock.time();
      if (hours !== struck) {
        struck = hours;
        for (const other of world.instances.list()) due.add(other.key);
      }
      // A map that is new, or was reset, has not been told yet.
      if (due.delete(instance.key) || told.get(instance.key)?.field !== ground.field(instance)) apply(instance);
    },
  });

  const count = (instance: MapInstance, entity: EntityId): void => {
    const me = characterOf(instance, entity);
    const mine = all(instance).filter((w) => w.owner === me);
    const geared = mine.filter((w) => (instance.entities.get(w.id, Hopper)?.gear ?? null) !== null);
    for (const [flag, n] of [[WORKS_OWNED, mine.length], [MILLS_BUILT, geared.length]] as const)
      if ((flags.get(entity, flag) ?? 0) !== n) flags.set(entity, flag, n);
  };

  /** Why this kind of works cannot stand here, or undefined. */
  const refusal = (instance: MapInstance, entity: EntityId, kindId: string, kind: WorksKind, x: number, y: number): string | undefined => {
    const field = ground.field(instance);
    if (field === undefined || !instance.map.meta.persistence.entities || x >= field.width || y >= field.height) return 'no_ground';
    if (!near(instance, entity, x, y)) return 'too_far';
    if (inventory.count(entity, kind.kit) < 1) return 'no_kit';
    const i = y * field.width + x;
    if (field.bed[i] === 1 ? kind.on === 'land' : kind.on === 'bed') return kind.on === 'land' ? 'on_the_bed' : 'off_the_bed';
    if (field.lesson[i] === 1 || field.quarry[i] === 1) return 'not_here';
    const land = tenancy.land(instance, entity, x, y);
    if (land === 'other') return 'not_yours';
    if (land === 'untaught') return 'no_lessons';
    if (crops.at(instance, x, y) !== undefined) return 'planted';
    const others = instance.index.at(x, y, 0).filter((id) => !instance.entities.has(id, PlayerControlled));
    if (others.length > 0 || instance.featuresAt(x, y, 0).some((f) => f.type !== 'building_plot' && f.type !== 'place') || !instance.isFree(x, y, 0, entity)) return 'blocked';
    if (water.pails(instance, x, y) < kind.pails) return 'too_shallow';
    const standingNow = all(instance);
    if (standingNow.some((w) => w.kindId === kindId && Math.max(Math.abs(w.x - x), Math.abs(w.y - y)) < kind.apart)) return 'too_close';
    if (standingNow.length >= config.perMap) return 'valley_full';
    const me = characterOf(instance, entity);
    return standingNow.filter((w) => w.owner === me).length >= config.perCharacter ? 'too_many_works' : undefined;
  };
  ctx.intent(PlaceIntent, (instance, entity, { x, y, kit }) => {
    const found = [...kinds].find(([, k]) => k.kit === kit);
    const owner = characterOf(instance, entity);
    if (found === undefined || owner === undefined) return reject('no_kit');
    const [kindId, kind] = found;
    const why = refusal(instance, entity, kindId, kind, x, y);
    if (why !== undefined) return reject(why);
    inventory.take(entity, kit, 1);
    const id = instance.entities.create();
    instance.entities.set(id, Position, { x, y, floor: 0, facing: 'south' });
    instance.entities.set(id, Sprite, { spriteId: WORKS_SPRITE, animation: kind.animation });
    instance.entities.set(id, Works, { kind: kindId, owner, ownerName: instance.entities.get(entity, Name)?.name ?? '' });
    if (kind.closed !== undefined) instance.entities.set(id, Schedule, { open: new Array<boolean>(WATCHES).fill(true) });
    const { hours } = clock.time();
    if (kind.keeps === 'pond') instance.entities.set(id, Pond, { deep: 0, carp: 0, fry: 0, hour: hours });
    if (kind.keeps === 'eels') instance.entities.set(id, Trap, { eels: 0, hour: hours });
    if (kind.keeps === 'marks') instance.entities.set(id, Gauge, { high: null, low: null });
    apply(instance);
    count(instance, entity);
    return OK;
  });

  /** A works in reach that this character owns, or why not. */
  const own = (instance: MapInstance, entity: EntityId, id: number): Standing | string => {
    const w = instance.entities.exists(id as EntityId) ? standing(instance, id as EntityId) : undefined;
    if (w === undefined) return 'no_works';
    if (!near(instance, entity, w.x, w.y)) return 'too_far';
    return w.owner === characterOf(instance, entity) ? w : 'not_your_works';
  };
  const gateRules: Parameters<WorksApi['gateRule']>[0][] = [];
  const held = (instance: MapInstance, id: EntityId, act: 'schedule' | 'takeUp'): string | undefined => {
    for (const rule of gateRules) {
      const code = rule(instance, id, act);
      if (code !== undefined) return code;
    }
    return undefined;
  };
  const setSchedule = (instance: MapInstance, id: EntityId, open: readonly boolean[]): boolean => {
    if (!instance.entities.has(id, Schedule)) return false;
    instance.entities.set(id, Schedule, { open: [...open] });
    apply(instance);
    return true;
  };
  ctx.intent(TakeUpIntent, (instance, entity, { entity: id }) => {
    const w = own(instance, entity, id);
    if (typeof w === 'string') return reject(w);
    const why = held(instance, w.id, 'takeUp');
    if (why !== undefined) return reject(why);
    if ((instance.entities.get(w.id, Hopper)?.gear ?? null) !== null) return reject('has_gear');
    const pond = instance.entities.get(w.id, Pond);
    if (pond !== undefined && pond.carp + pond.fry > 0) return reject('has_fish');
    if ((instance.entities.get(w.id, Trap)?.eels ?? 0) > 0) return reject('has_eels');
    if (inventory.give(entity, w.kind.kit, 1) > 0) return reject('bag_full');
    instance.entities.destroy(w.id);
    apply(instance);
    count(instance, entity);
    return OK;
  });
  ctx.intent(ScheduleIntent, (instance, entity, { entity: id, open }) => {
    const w = own(instance, entity, id);
    if (typeof w === 'string') return reject(w);
    if (w.kind.closed === undefined) return reject('no_gate');
    const why = held(instance, w.id, 'schedule');
    if (why !== undefined) return reject(why);
    setSchedule(instance, w.id, open);
    return OK;
  });

  const tell = (instance: MapInstance, w: Standing, about: string, text: (where: string) => string): void => {
    away.report(w.owner, text(places.words(instance, w.x, w.y)), `works:${instance.key}:${w.x},${w.y}:${about}`);
  };
  const millers: Parameters<WorksApi['onMilled']>[0][] = [];
  const wheel = mills(ctx, { all, own, count, tell, milled: (...made) => millers.forEach((listener) => listener(...made)) });
  ponds(ctx, { all, own, tell });
  gauges(ctx, { all, own, tell });
  const kept = fallowKits(ctx, { all, apply });
  ctx.onPlayerArrive((instance, player) => count(instance, player));

  // Nothing else is done on a tile where a works stands.
  ground.rule((instance, _entity, work, x, y) =>
    (work === 'dig' || work === 'tip') && at(instance, x, y) !== undefined ? 'works_here' : undefined,
  );
  crops.rule((instance, _entity, x, y) => (at(instance, x, y) === undefined ? undefined : 'works_here'));
  ctx.guard(BuildIntent, (instance, _entity, { x, y }) => (at(instance, x, y) === undefined ? undefined : 'blocked'));

  return {
    list: all,
    config,
    at,
    isOpen,
    gateRule: (check) => void gateRules.push(check),
    setSchedule,
    kept,
    onMilled: (listener) => void millers.push(listener),
    wheel,
    owned: (instance, player) => {
      const me = characterOf(instance, player);
      return all(instance).filter((w) => w.owner === me).map((w) => w.id);
    },
  };
});
