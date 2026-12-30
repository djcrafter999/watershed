import type { EntityId } from '@flagstone-engine/schema';
import { Bag, DropIntent, GroundItem, PickUpIntent } from '@flagstone-engine/inventory/shared';
import { ConfirmIntent, type TradeView } from '@flagstone-engine/trade/shared';
import { defineServer } from '@flagstone-engine/server';
import { type MapInstance, Name, OK, Position, reject, Sprite } from '@flagstone-engine/sim';
import { HOURS_A_DAY } from '../valleyclock/calendar.ts';
import { Field } from './field.ts';
import {
  ChangedEvent,
  type How,
  ChunkEvent,
  CoverIntent,
  DITCHING_SPADE,
  chunkOf,
  chunksRound,
  DigIntent,
  EARTH,
  FACED,
  type GroundApi,
  GroundChunk,
  groundModule,
  GroundHands,
  HAND_BARROW,
  LOOKS,
  MADE,
  NearEvent,
  RefusedEvent,
  SPADE,
  STONE,
  TipIntent,
  TURF,
  TURFED,
  type Work,
  WHEELBARROW,
  WorkedEvent,
  WorkingEvent,
  type WorkResult,
  type WorkRule,
} from './shared.ts';

interface Ground {
  readonly field: Field;
  /** The saved entity of each chunk. */
  readonly entities: EntityId[];
}
const fail = (code: string): WorkResult => ({ ok: false, code });

export const ground = defineServer(groundModule, (ctx): GroundApi => {
  const { config, world } = ctx;
  const inventory = ctx.use('inventory');
  const clock = ctx.use('valleyclock');
  const heightmaps = ctx.content('heightmaps');
  const grounds = new Map<string, Ground>();
  const nearListeners: ((instance: MapInstance, player: EntityId, chunks: readonly number[]) => void)[] = [];
  /** The chunks near each player, as last worked out. */
  const near = new Map<EntityId, ReadonlySet<number>>();
  const busy = new Set<EntityId>();
  const rules: WorkRule[] = [];
  const workedListeners: Parameters<GroundApi['onWorked']>[0][] = [];

  const heightmapOf = (map: MapInstance['map']) => {
    const id = map.meta.properties.heightmap;
    return typeof id === 'string' ? heightmaps.get(id) : undefined;
  };
  for (const map of world.project.maps.values()) {
    const h = heightmapOf(map);
    if (h !== undefined && (h.width !== map.meta.width || h.height !== map.meta.height))
      throw new Error(`The heightmap of ${map.id} is ${h.width} by ${h.height}; the map is not.`);
  }

  /** Reads an instance's chunk entities, or makes them. Never before the first tick: they are restored after setup. */
  const load = (instance: MapInstance): Ground | undefined => {
    const heightmap = heightmapOf(instance.map);
    if (heightmap === undefined) return undefined;
    const plots = instance.map.entities.filter((e) => e.type === 'building_plot');
    const field = new Field(
      heightmap,
      plots.map((p) => ({ x: p.x, y: p.y, w: Number(p.props.width), h: Number(p.props.height) })),
    );
    const saved = new Map<number, EntityId>();
    for (const id of instance.entities.with(GroundChunk)) {
      const c = instance.entities.get(id, GroundChunk);
      if (c === undefined || c.chunk >= field.chunks) continue;
      saved.set(c.chunk, id);
      field.unpack(c.chunk, c.worked);
      const hands = instance.entities.get(id, GroundHands);
      if (hands !== undefined) field.unpackHands(c.chunk, hands);
    }
    const entities = Array.from({ length: field.chunks }, (_, chunk) => {
      const old = saved.get(chunk);
      if (old !== undefined) return old;
      const id = instance.entities.create();
      // On the north edge row, outside every plot, where nobody builds. No sprite: nothing is drawn.
      instance.entities.set(id, Position, { x: chunk % field.width, y: 0, floor: 0, facing: 'south' });
      instance.entities.set(id, GroundChunk, { chunk, worked: '' });
      return id;
    });
    const made = { field, entities };
    grounds.set(instance.key, made);
    return made;
  };
  const groundOf = (instance: MapInstance): Ground | undefined => {
    if (world.tick === 0) return undefined;
    const g = grounds.get(instance.key);
    // `instance reset` clears a map without telling the game: start again from the original.
    if (g !== undefined && g.entities[0] !== undefined && instance.entities.exists(g.entities[0])) return g;
    return load(instance);
  };

  const watchers = (instance: MapInstance, chunk: number): EntityId[] => {
    const out: EntityId[] = [];
    for (const [player, chunks] of near) if (chunks.has(chunk) && instance.entities.exists(player)) out.push(player);
    return out;
  };

  const today = (): number => Math.floor(clock.time().hours / HOURS_A_DAY);
  const setHeight = (instance: MapInstance, x: number, y: number, height: number, by?: string, how: How = null): boolean => {
    const g = groundOf(instance);
    if (g === undefined || !g.field.inside(x, y)) return false;
    const { field } = g;
    const i = y * field.width + x;
    if (!field.allows(i, height)) return false;
    if (field.heights[i] === height) return true;
    const cause = by === undefined ? how : height < (field.heights[i] ?? 0) ? 'dig' : 'tip';
    field.set(i, height);
    if (by !== undefined && field.looks[i] !== 0) field.setHand(i, { name: by, day: today() });
    changed(instance, g, x, y, cause);
    return true;
  };
  /** A worked tile changed: into its chunk's saved component, and to the players near it. */
  const changed = (instance: MapInstance, { field, entities }: Ground, x: number, y: number, how: How): void => {
    const i = y * field.width + x;
    const chunk = chunkOf(field.chunksWide, x, y);
    const entity = entities[chunk];
    if (entity !== undefined) {
      instance.entities.set(entity, GroundChunk, { chunk, worked: field.pack(chunk) });
      instance.entities.set(entity, GroundHands, field.packHands(chunk));
    }
    const to = watchers(instance, chunk);
    if (to.length > 0) ctx.notify(ChangedEvent, { x, y, height: field.heights[i] ?? 0, look: field.looks[i] ?? 0, by: field.hand(i)?.name ?? null, how }, to);
  };
  const setLook = (instance: MapInstance, x: number, y: number, code: number, by?: string): boolean => {
    const g = groundOf(instance);
    if (g === undefined || !g.field.inside(x, y)) return false;
    const i = y * g.field.width + x;
    if ((g.field.looks[i] ?? 0) < MADE) return false;
    g.field.looks[i] = code;
    if (by !== undefined) g.field.setHand(i, { name: by, day: today() });
    changed(instance, g, x, y, by === undefined ? null : 'cover');
    return true;
  };

  /** The most earth to be carried with this many of an item in the bag. */
  const limitWith = (count: (item: string) => number): number =>
    count(WHEELBARROW) > 0 ? config.carryWheelbarrow : count(HAND_BARROW) > 0 ? config.carryHandBarrow : config.carryBare;
  const carryLimit = (entity: EntityId): number => limitWith((item) => inventory.count(entity, item));
  const ditching = (entity: EntityId): boolean => inventory.count(entity, DITCHING_SPADE) > 0;
  const canDig = (entity: EntityId): boolean => ditching(entity) || inventory.count(entity, SPADE) > 0;

  const nameOf = (instance: MapInstance, entity: EntityId): string => instance.entities.get(entity, Name)?.name ?? '';
  /** Why this work cannot be done now, or ok. Asked when the work begins and again when it is done. */
  const check = (instance: MapInstance, entity: EntityId, work: Work, x: number, y: number): WorkResult => {
    const g = groundOf(instance);
    if (g === undefined || !g.field.inside(x, y)) return fail('no_ground');
    const pos = instance.entities.get(entity, Position);
    if (pos === undefined || pos.floor !== 0 || Math.max(Math.abs(pos.x - x), Math.abs(pos.y - y)) > 1)
      return fail('too_far');
    const i = y * g.field.width + x;
    if (g.field.bed[i] === 1) return fail('river_bed');
    for (const rule of rules) {
      const code = rule(instance, entity, work, x, y);
      if (code !== undefined) return fail(code);
    }
    const now = g.field.heights[i] ?? 0;
    const look = g.field.looks[i] ?? 0;
    if (work === 'turf' || work === 'stone') {
      if (inventory.count(entity, work === 'turf' ? TURF : STONE) < 1) return fail(`no_${work}`);
      return look === MADE ? { ok: true } : fail(look > MADE ? 'covered' : 'not_made');
    }
    if (g.field.quarry[i] === 1) {
      if (work === 'tip') return fail('quarry');
      return canDig(entity) ? { ok: true } : fail('no_spade');
    }
    // The cap holds back new tiles only: work goes on where somebody worked already.
    if (look === 0 && g.field.common[i] === 1 && g.field.workedBy(nameOf(instance, entity)) >= config.maxWorked)
      return fail('too_many_worked');
    if (work === 'dig') {
      if (!canDig(entity)) return fail('no_spade');
      if (inventory.count(entity, EARTH) >= carryLimit(entity)) return fail('too_much_earth');
      return g.field.allows(i, now - 1) ? { ok: true } : fail('too_deep');
    }
    if (inventory.count(entity, EARTH) < 1) return fail('no_earth');
    return g.field.allows(i, now + 1) ? { ok: true } : fail('too_high');
  };

  const finish = (instance: MapInstance, entity: EntityId, work: Work, x: number, y: number): WorkResult => {
    const may = check(instance, entity, work, x, y);
    if (!may.ok) return may;
    const field = groundOf(instance)?.field;
    const i = y * instance.map.meta.width + x;
    const height = field?.heights[i] ?? 0;
    const by = nameOf(instance, entity);
    if (work === 'turf' || work === 'stone') {
      if (!inventory.take(entity, work === 'turf' ? TURF : STONE, 1)) return fail(`no_${work}`);
      setLook(instance, x, y, work === 'turf' ? TURFED : FACED, by);
      return { ok: true };
    }
    if (field?.quarry[i] === 1) return inventory.give(entity, STONE, 1) > 0 ? fail('bag_full') : { ok: true };
    // The earth moves first, so a full bag leaves the ground as it is.
    if (work === 'dig' && inventory.give(entity, EARTH, 1) > 0) return fail('bag_full');
    if (work === 'tip' && !inventory.take(entity, EARTH, 1)) return fail('no_earth');
    setHeight(instance, x, y, work === 'dig' ? height - 1 : height + 1, by);
    return { ok: true };
  };

  /** Turns whoever works a tile towards it, and shows the spade while the work lasts. */
  const pose = (instance: MapInstance, entity: EntityId, animation: 'dig' | 'idle', at?: { x: number; y: number }): void => {
    const { entities } = instance;
    const pos = entities.get(entity, Position);
    const sprite = entities.get(entity, Sprite);
    if (pos === undefined || sprite === undefined) return;
    if (at !== undefined && (at.x !== pos.x || at.y !== pos.y))
      entities.set(entity, Position, { ...pos, facing: at.y > pos.y ? 'south' : at.y < pos.y ? 'north' : at.x > pos.x ? 'east' : 'west' });
    entities.set(entity, Sprite, { ...sprite, animation });
  };
  const begin = (instance: MapInstance, entity: EntityId, work: Work, x: number, y: number, after?: (done: boolean) => void): WorkResult => {
    if (busy.has(entity)) return fail('busy');
    const may = check(instance, entity, work, x, y);
    if (!may.ok) return may;
    const ms = work !== 'dig' ? config.tipMs : ditching(entity) ? config.ditchingMs : config.digMs;
    busy.add(entity);
    pose(instance, entity, 'dig', { x, y });
    ctx.notify(WorkingEvent, { x, y, work, ms }, [entity]);
    instance.scheduler.after(ms, () => {
      busy.delete(entity);
      if (!instance.entities.exists(entity)) return after?.(false);
      pose(instance, entity, 'idle');
      const field = groundOf(instance)?.field;
      const was = field?.hand(y * field.width + x);
      const done = finish(instance, entity, work, x, y);
      if (done.ok) for (const listener of workedListeners) listener(instance, entity, work, x, y, was);
      after?.(done.ok);
      ctx.notify(WorkedEvent, { x, y, work, stopped: done.ok ? null : done.code }, [entity]);
    });
    return { ok: true };
  };
  const answer = (r: WorkResult) => (r.ok ? OK : reject(r.code));
  ctx.intent(DigIntent, (instance, entity, { x, y }) => answer(begin(instance, entity, 'dig', x, y)));
  ctx.intent(TipIntent, (instance, entity, { x, y }) => answer(begin(instance, entity, 'tip', x, y)));
  ctx.intent(CoverIntent, (instance, entity, { x, y, with: work }) => answer(begin(instance, entity, work, x, y)));

  // Earth on the ground may not be picked up past the carrying limit.
  ctx.guard(PickUpIntent, (instance, player, { entity }) => {
    const item = instance.entities.get(entity as EntityId, GroundItem);
    if (item?.item !== EARTH) return undefined;
    const carried = inventory.count(player, EARTH) + item.count;
    return carried > carryLimit(player) ? 'too_much_earth' : undefined;
  });

  /** Would a bag that changes by this much hold more earth than may be carried? One that is over already may get no worse. */
  const overloaded = (entity: EntityId, change: (item: string) => number): boolean => {
    const after = (item: string): number => inventory.count(entity, item) + change(item);
    const limit = limitWith(after);
    return after(EARTH) > limit && (change(EARTH) > 0 || limit < carryLimit(entity));
  };
  const refuse = (entity: EntityId, code: string): string => {
    ctx.notify(RefusedEvent, { code }, [entity]);
    return code;
  };
  // A barrow with more earth in it than can be carried without it stays in the bag.
  ctx.guard(DropIntent, (instance, player, { bag, count }) => {
    const slot = instance.entities.get(player, Bag)?.slots[bag];
    if (slot === undefined || slot === null) return undefined;
    const gone = Math.min(slot.count, count ?? slot.count);
    return overloaded(player, (item) => (item === slot.item ? -gone : 0)) ? refuse(player, 'barrow_full') : undefined;
  });
  // Neither side of a trade ends it with more earth than it may carry.
  const trade = ctx.has('trade') ? ctx.use('trade') : undefined;
  const swapOf = ({ mine, theirs }: TradeView) => (item: string): number => {
    const sum = (side: TradeView['mine']): number => side.items.reduce((n, i) => n + (i.item === item ? i.count : 0), 0);
    return sum(theirs) - sum(mine);
  };
  ctx.guard(ConfirmIntent, (_instance, player) => {
    const open = trade?.current(player);
    if (open === undefined) return undefined;
    const swap = swapOf(open);
    if (overloaded(player, swap)) return refuse(player, 'trade_earth');
    return overloaded(open.partner as EntityId, (item) => -swap(item)) ? refuse(player, 'trade_earth_theirs') : undefined;
  });

  const look = (instance: MapInstance, player: EntityId): void => {
    const g = groundOf(instance);
    const pos = instance.entities.get(player, Position);
    if (g === undefined || pos === undefined) {
      near.delete(player);
      return;
    }
    const before = near.get(player);
    const now = chunksRound(g.field.width, g.field.height, pos.x, pos.y);
    const fresh = before === undefined ? now : now.filter((c) => !before.has(c));
    if (fresh.length === 0 && before?.size === now.length) return;
    near.set(player, new Set(now));
    ctx.notify(NearEvent, { chunks: now }, [player]);
    if (fresh.length > 0) for (const listener of nearListeners) listener(instance, player, fresh);
  };
  // The client forgets everything when it is sent a map, so all nine chunks go out again.
  ctx.onPlayerArrive((instance, player) => {
    near.delete(player);
    look(instance, player);
  });
  ctx.onPlayerLeave((_instance, player) => {
    near.delete(player);
    busy.delete(player);
  });
  ctx.system({
    id: 'ground:load',
    run: (instance) => {
      groundOf(instance);
    },
  });
  ctx.system({
    id: 'ground:near',
    after: ['ground:load'],
    every: world.ticksFor(1000),
    run: (instance) => {
      for (const p of ctx.players()) if (instance.entities.exists(p.entity)) look(instance, p.entity);
    },
  });
  nearListeners.push((instance, player, chunks) => {
    const g = groundOf(instance);
    if (g !== undefined) for (const chunk of chunks) ctx.notify(ChunkEvent, g.field.picture(chunk), [player]);
  });

  return {
    config,
    field: (instance) => groundOf(instance)?.field,
    height: (instance, x, y) => {
      const f = groundOf(instance)?.field;
      return f?.inside(x, y) === true ? f.heights[y * f.width + x] : undefined;
    },
    look: (instance, x, y) => {
      const f = groundOf(instance)?.field;
      return (f?.inside(x, y) === true ? LOOKS[f.looks[y * f.width + x] ?? 0] : null) ?? null;
    },
    setHeight: (instance, x, y, height, by) => setHeight(instance, x, y, height, by),
    wear: (instance, x, y) => setHeight(instance, x, y, (groundOf(instance)?.field.heights[y * instance.map.meta.width + x] ?? 0) - 1, undefined, 'worn'),
    hand: (instance, x, y) => {
      const f = groundOf(instance)?.field;
      return f?.inside(x, y) === true ? f.hand(y * f.width + x) : undefined;
    },
    workedBy: (instance, name) => groundOf(instance)?.field.workedBy(name) ?? 0,
    setLook,
    rule: (check) => void rules.push(check),
    onWorked: (listener) => void workedListeners.push(listener),
    work: begin,
    chunkEntity: (instance, chunk) => groundOf(instance)?.entities[chunk],
    carryLimit,
    watchers,
    onNear: (listener) => nearListeners.push(listener),
  };
});
