import { AbandonIntent, BuildableSchema, Built, ClaimIntent, PlaceIntent } from '@flagstone-engine/building/shared';
import { type EntityId, getTile } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import { type MapInstance, Name, PlayerControlled, Position } from '@flagstone-engine/sim';
import { holdings, type Plot } from './fallow.ts';
import {
  LESSONS_DONE,
  RefusedEvent,
  StateEvent,
  TENANCY_HELD,
  type TenancyApi,
  tenancyModule,
  WIND,
  WIND_STAMP,
} from './shared.ts';

export const tenancy = defineServer(tenancyModule, (ctx): TenancyApi => {
  const { config, world } = ctx;
  const building = ctx.use('building');
  const flags = ctx.use('flags');
  const ground = ctx.use('ground');
  const crops = ctx.use('crops');
  const clock = ctx.use('valleyclock');
  // The building module's plots and buildables: a module gets only its own from ctx, so they are read from the maps and the project.
  const plotsOn = (instance: MapInstance): Plot[] =>
    instance.map.entities
      .filter((e) => e.type === 'building_plot')
      .map((e) => ({ id: e.id, name: typeof e.props.name === 'string' ? e.props.name : e.id, x: e.x, y: e.y, w: Number(e.props.width), h: Number(e.props.height) }));
  const isTile = (buildable: string): boolean | undefined => {
    const b = BuildableSchema.safeParse(world.project.content.get('buildables')?.get(buildable)?.value);
    return b.success ? b.data.tile !== undefined : undefined;
  };

  const holds = (instance: MapInstance): boolean => instance.map.meta.properties.tenancies === true;
  const characterOf = (instance: MapInstance, entity: EntityId): string | undefined =>
    instance.entities.get(entity, PlayerControlled)?.characterId;
  const plotAt = (instance: MapInstance, x: number, y: number): Plot | undefined =>
    plotsOn(instance).find((p) => x >= p.x && y >= p.y && x < p.x + p.w && y < p.y + p.h);
  const taught = (entity: EntityId): boolean => flags.get(entity, LESSONS_DONE) >= config.lessons;
  const fallowListeners: Parameters<TenancyApi['onFallow']>[0][] = [];
  const held = holdings(ctx, { plotsOn, holds, taught, look: (instance, entity) => visit(instance, entity), listeners: fallowListeners });
  const { ownerOf } = held;

  // Wind
  const steps = (): number => Math.floor(clock.now() / config.windMs);
  const wind = (entity: EntityId): number => {
    const stamp = flags.get(entity, WIND_STAMP);
    if (stamp === 0) return config.maxWind;
    // After a crash the clock can be a little behind the character: nothing is lost by that.
    const back = Math.max(0, steps() - (stamp - 1));
    return Math.min(config.maxWind, flags.get(entity, WIND) + back);
  };
  const spend = (entity: EntityId, cost: number): void => {
    const left = Math.max(0, wind(entity) - cost);
    flags.set(entity, WIND, left);
    flags.set(entity, WIND_STAMP, steps() + 1);
  };
  const freed: Parameters<TenancyApi['free']>[0][] = [];
  /** Wind this work costs: a dig or a tip 1, stone from the quarry 2, turfing and facing none. */
  const costOf = (instance: MapInstance, entity: EntityId, work: string, x: number, y: number): number => {
    const f = ground.field(instance);
    const i = f === undefined ? -1 : y * f.width + x;
    if (!holds(instance) || f?.lesson[i] === 1 || (work !== 'dig' && work !== 'tip') || freed.some((check) => check(instance, entity, x, y))) return 0;
    return f?.quarry[i] === 1 ? 2 : 1;
  };

  // Who may work where
  ground.rule((instance, entity, work, x, y) => {
    const f = ground.field(instance);
    if (!holds(instance) || f === undefined || f.lesson[y * f.width + x] === 1) return undefined;
    const plot = plotAt(instance, x, y);
    const owner = plot === undefined ? null : ownerOf(instance, plot);
    if (plot !== undefined && owner !== null && owner !== characterOf(instance, entity)) {
      // Who the holder allowed to build may work the ground too.
      if (!building.mayBuild(entity, { x, y, floor: 0 }).ok) return 'not_yours';
    } else if (owner === null && !taught(entity)) return 'no_lessons';
    return wind(entity) < costOf(instance, entity, work, x, y) ? 'no_wind' : undefined;
  });
  ground.onWorked((instance, entity, work, x, y) => {
    const cost = costOf(instance, entity, work, x, y);
    if (cost > 0) spend(entity, cost);
  });
  crops.rule((instance, entity, x, y) => {
    if (!holds(instance)) return undefined;
    const plot = plotAt(instance, x, y);
    return plot !== undefined && ownerOf(instance, plot) === characterOf(instance, entity) ? undefined : 'not_your_field';
  });

  // Holding a tenancy
  const heldBy = (instance: MapInstance, entity: EntityId): string | undefined => {
    const character = characterOf(instance, entity);
    if (character === undefined || !holds(instance)) return undefined;
    return plotsOn(instance).find((p) => ownerOf(instance, p) === character)?.id;
  };
  /** Sets the flag that says whether a player holds a tenancy, and the day of the visit. */
  const visit = (instance: MapInstance, entity: EntityId): void => {
    if (!holds(instance)) return;
    const id = heldBy(instance, entity);
    const plot = plotsOn(instance).find((p) => p.id === id);
    if (flags.is(entity, TENANCY_HELD) !== (plot !== undefined)) flags.set(entity, TENANCY_HELD, plot !== undefined);
    const character = characterOf(instance, entity);
    if (plot !== undefined && character !== undefined) held.visited(instance, plot, { id: character, name: instance.entities.get(entity, Name)?.name ?? '' });
  };
  ctx.onPlayerEnter(visit);
  /** Players who asked to claim or give up a plot: looked at again once the building module has answered. */
  const asked = new Set<EntityId>();
  ctx.onPlayerLeave((_instance, player) => asked.delete(player));
  ctx.system({
    id: 'tenancy:asked',
    run: (instance) => {
      for (const entity of [...asked]) {
        if (!instance.entities.exists(entity)) continue;
        asked.delete(entity);
        visit(instance, entity);
      }
    },
  });

  /** What each player was last told of its wind and plot. */
  const told = new Map<EntityId, string>();
  ctx.onPlayerArrive((_instance, player) => told.delete(player));
  ctx.onPlayerLeave((_instance, player) => told.delete(player));
  ctx.system({
    id: 'tenancy:tell',
    after: ['tenancy:asked'],
    every: world.ticksFor(500),
    run: (instance) => {
      if (!holds(instance)) return;
      for (const { entity } of ctx.players()) {
        if (!instance.entities.exists(entity)) continue;
        const id = heldBy(instance, entity);
        const p = id === undefined ? undefined : plotsOn(instance).find((q) => q.id === id);
        const news = { wind: wind(entity), plot: p === undefined ? null : { x: p.x, y: p.y, w: p.w, h: p.h } };
        const text = JSON.stringify(news);
        if (told.get(entity) === text) continue;
        told.set(entity, text);
        ctx.notify(StateEvent, news, [entity]);
      }
    },
  });

  /** What stands built on a plot. */
  const builtOn = (instance: MapInstance, p: Plot): { tiles: number; objects: number } => {
    let tiles = 0;
    let objects = 0;
    for (let y = p.y; y < p.y + p.h; y++)
      for (let x = p.x; x < p.x + p.w; x++) {
        if (instance.map.meta.layers.some((l) => instance.tileAt(x, y, 0, l.id) !== getTile(instance.map, 0, l.id, x, y))) tiles++;
        for (const id of instance.index.at(x, y, 0)) if (instance.entities.has(id, Built)) objects++;
      }
    return { tiles, objects };
  };
  const refuse = (entity: EntityId, code: string): string => {
    ctx.notify(RefusedEvent, { code }, [entity]);
    return code;
  };
  ctx.guard(ClaimIntent, (instance, entity) => {
    if (!holds(instance)) return undefined;
    if (!taught(entity)) return refuse(entity, 'no_lessons');
    const at = instance.entities.get(entity, Position);
    const under = at === undefined ? undefined : plotAt(instance, at.x, at.y);
    const f = under === undefined ? undefined : held.at(instance, under);
    if (f !== undefined) return refuse(entity, 'take_it_up');
    asked.add(entity);
    return undefined;
  });
  ctx.guard(AbandonIntent, (instance, entity) => {
    if (holds(instance)) asked.add(entity);
    return undefined;
  });
  ctx.guard(PlaceIntent, (instance, entity, { buildable, x, y }) => {
    if (!holds(instance)) return undefined;
    const plot = plotAt(instance, x, y);
    const tile = isTile(buildable);
    if (plot === undefined || tile === undefined) return undefined;
    const { tiles, objects } = builtOn(instance, plot);
    if (tile) return tiles >= config.maxTiles ? refuse(entity, 'too_many_tiles') : undefined;
    return objects >= config.maxObjects ? refuse(entity, 'too_many_objects') : undefined;
  });

  ctx.command({
    name: 'tenancy:claim',
    role: 'admin',
    usage: '<player>',
    description: 'Claims the free plot a player stands on for that player, lessons or not.',
    run: ([name]) => {
      const entity = ctx.findPlayer(name ?? '')?.entity;
      if (entity === undefined) return { ok: false, output: 'No such player is in the game.' };
      const r = building.claim(entity);
      if (r.ok) asked.add(entity);
      return r.ok ? { ok: true, output: `${name} holds the tenancy.` } : { ok: false, output: `Not claimed: ${r.code}.` };
    },
  });
  ctx.command({
    name: 'tenancy:lessons',
    role: 'admin',
    usage: '<player> <lessons>',
    description: 'Sets how many of the lessons a player has finished.',
    run: ([name, text]) => {
      const entity = ctx.findPlayer(name ?? '')?.entity;
      const lessons = Number(text);
      if (entity === undefined) return { ok: false, output: 'No such player is in the game.' };
      if (!Number.isInteger(lessons) || lessons < 0 || lessons > 20) return { ok: false, output: 'Give 0 to 20 lessons.' };
      flags.set(entity, LESSONS_DONE, lessons);
      return { ok: true, output: `${name} has finished ${lessons} lessons.` };
    },
  });

  return {
    config,
    wind,
    free: (check) => void freed.push(check),
    land: (instance, entity, x, y) => {
      if (!holds(instance)) return 'common';
      const plot = plotAt(instance, x, y);
      const owner = plot === undefined ? null : ownerOf(instance, plot);
      if (owner !== null) return owner === characterOf(instance, entity) ? 'own' : 'other';
      return taught(entity) ? 'common' : 'untaught';
    },
    ownerAt: (instance, x, y) => {
      const plot = plotAt(instance, x, y);
      return (plot === undefined ? null : ownerOf(instance, plot)) ?? undefined;
    },
    plots: (instance) =>
      holds(instance)
        ? plotsOn(instance).map((p) => {
            const holder = ownerOf(instance, p) ?? undefined;
            return { x: p.x, y: p.y, w: p.w, h: p.h, holder, fallow: holder === undefined && held.at(instance, p) !== undefined };
          })
        : [],
    heldBy,
    leftBy: (instance, x, y) => {
      const plot = plotAt(instance, x, y);
      return plot === undefined ? undefined : held.at(instance, plot)?.last?.id;
    },
    onFallow: (listener) => void fallowListeners.push(listener),
    lastVisit: held.lastVisit,
  };
});
