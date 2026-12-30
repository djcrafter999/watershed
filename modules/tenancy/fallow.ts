import { type EntityId, z } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { type MapInstance, Name, OK, PlayerControlled, Position, reject } from '@flagstone-engine/sim';
import { HOURS_A_DAY } from '../valleyclock/calendar.ts';
import { LandEvent, TakeIntent, type TenancyApi, type tenancyModule } from './shared.ts';

export interface Plot {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
const WhoSchema = z.strictObject({ id: z.string(), name: z.string() });
type Who = z.output<typeof WhoSchema>;
/** A plot that went fallow, until somebody holds it again. */
const FallowRecord = z.strictObject({
  /** Who held it last, and gets it back by standing on it. */
  last: WhoSchema.nullable(),
  /** Null in every record written now. In one from before engine 1.4.0: who took it up while the old claim stood. */
  tenant: WhoSchema.nullable(),
  /** Null in every record written now. In one from before engine 1.4.0: whose claim still stood. */
  claim: z.string().nullable(),
});
type Fallow = z.output<typeof FallowRecord>;

export interface Holdings {
  /** The character that holds a plot by the game's rules. */
  ownerOf(instance: MapInstance, plot: Plot): string | null;
  /** The fallow plot's record, if it is one. */
  at(instance: MapInstance, plot: Plot): Readonly<Fallow> | undefined;
  /** The holder is here, or has just claimed it. */
  visited(instance: MapInstance, plot: Plot, holder: Who): void;
  lastVisit(instance: MapInstance, plot: string): number | undefined;
}

/**
 * Tenancies that are left: posted, then fallow, then somebody else's. Who
 * holds a plot is the building module's claim. A plot that goes fallow is
 * freed there, and a record here says that it is fallow and who left it. The
 * record goes when the plot is given to a tenant.
 */
export function holdings(
  ctx: ServerContext<typeof tenancyModule>,
  game: {
    plotsOn(instance: MapInstance): readonly Plot[];
    holds(instance: MapInstance): boolean;
    /** Finished the lessons a tenancy needs. */
    taught(entity: EntityId): boolean;
    /** Looks again at what a player holds. */
    look(instance: MapInstance, entity: EntityId): void;
    listeners: readonly Parameters<TenancyApi['onFallow']>[0][];
  },
): Holdings {
  // Saved together with the building module's claims and the crops, so a crash takes all of them back to one moment.
  const { config, savedStore: store, world } = ctx;
  const building = ctx.use('building');
  const clock = ctx.use('valleyclock');
  const crops = ctx.use('crops');
  const away = ctx.use('away');
  const key = (kind: string, instance: MapInstance, plot: string): string => `${kind}:${instance.key}:${plot}`;
  const today = (): number => Math.floor(clock.time().hours / HOURS_A_DAY);

  /** Held in memory: every step a player takes asks for it. */
  const fallow = new Map<string, Fallow>();
  for (const k of store.keys('fallow:')) {
    const saved = FallowRecord.safeParse(store.get(k));
    if (saved.success) fallow.set(k, saved.data);
  }
  const at = (instance: MapInstance, plot: Plot): Fallow | undefined => fallow.get(key('fallow', instance, plot.id));
  const put = (instance: MapInstance, plot: Plot, f: Fallow | undefined): void => {
    const k = key('fallow', instance, plot.id);
    if (f === undefined) {
      fallow.delete(k);
      store.delete(k);
    } else {
      fallow.set(k, f);
      store.set(k, f);
    }
  };
  const ownerOf = (instance: MapInstance, plot: Plot): string | null => {
    const claim = building.plotOwner(instance.key, plot.id);
    // Claimed without being taken up, as an admin can: it is an ordinary tenancy again.
    if (claim !== null && at(instance, plot) !== undefined) put(instance, plot, undefined);
    return claim;
  };
  /** Makes a character the holder of a fallow plot. The building module checks no limit here, so the caller does. */
  const hand = (instance: MapInstance, plot: Plot, to: Who): boolean => {
    if (!building.givePlot(instance.key, plot.id, to.id).ok) return false;
    put(instance, plot, undefined);
    return true;
  };
  // Records from before engine 1.4.0, when an old claim could not be ended: the tenant gets the plot now, or it is freed.
  for (const instance of world.instances.list())
    for (const plot of game.plotsOn(instance)) {
      const f = at(instance, plot);
      if (f === undefined || (f.tenant === null && f.claim === null)) continue;
      if (f.tenant !== null && hand(instance, plot, f.tenant)) continue;
      if (building.plotOwner(instance.key, plot.id) === f.claim) building.freePlot(instance.key, plot.id);
      put(instance, plot, { last: f.last, tenant: null, claim: null });
    }

  const lastVisit = (instance: MapInstance, plot: string): number | undefined => {
    const day = store.get(key('visit', instance, plot));
    return typeof day === 'number' ? day : undefined;
  };
  const visited = (instance: MapInstance, plot: Plot, holder: Who): void => {
    store.set(key('visit', instance, plot.id), today());
    store.set(key('holder', instance, plot.id), holder);
    if (store.get(key('posted', instance, plot.id)) !== undefined) store.delete(key('posted', instance, plot.id));
  };
  const holderOf = (instance: MapInstance, plot: Plot, id: string): Who => {
    const saved = WhoSchema.safeParse(store.get(key('holder', instance, plot.id)));
    return saved.success && saved.data.id === id ? saved.data : { id, name: 'a tenant' };
  };
  const whoIs = (instance: MapInstance, entity: EntityId): Who | undefined => {
    const id = instance.entities.get(entity, PlayerControlled)?.characterId;
    return id === undefined ? undefined : { id, name: instance.entities.get(entity, Name)?.name ?? '' };
  };

  // A tenant finds what happened to the land, however long that took.
  away.keepFor((character) =>
    world.instances.list().some((instance) => game.holds(instance) && game.plotsOn(instance).some((plot) => (ownerOf(instance, plot) ?? at(instance, plot)?.last?.id) === character)),
  );

  // The countdown runs in valley days, so time the server is stopped does not count.
  clock.onHour(({ hours }) => {
    for (const instance of world.instances.list()) {
      if (!game.holds(instance)) continue;
      const turned = hours % HOURS_A_DAY === 0;
      if (turned) for (const { entity } of ctx.players()) if (instance.entities.exists(entity)) game.look(instance, entity);
      for (const plot of game.plotsOn(instance)) {
        if (!turned && at(instance, plot) === undefined) continue;
        const owner = ownerOf(instance, plot);
        if (owner === null) {
          // Again each hour, so nothing stays planted on it.
          if (at(instance, plot) !== undefined) crops.clear(instance, plot);
          continue;
        }
        if (!turned) continue;
        const day = Math.floor(hours / HOURS_A_DAY);
        const last = lastVisit(instance, plot.id);
        if (last === undefined) store.set(key('visit', instance, plot.id), day);
        const left = day - (last ?? day);
        const posted = key('posted', instance, plot.id);
        if (left >= config.fallowDays) {
          const holder = holderOf(instance, plot, owner);
          building.freePlot(instance.key, plot.id);
          put(instance, plot, { last: holder, tenant: null, claim: null });
          store.delete(posted);
          crops.clear(instance, plot);
          away.report(owner, `Nobody came to your tenancy ${plot.name} for ${config.fallowDays} days, and it is fallow. Your works there are kits again and kept for you. Step onto it to have it back, unless somebody took it up.`);
          for (const listener of game.listeners) listener(instance, owner);
        } else if (left >= config.postDays && store.get(posted) === undefined) {
          store.set(posted, true);
          away.report(owner, `Your tenancy ${plot.name} was posted on the board: nobody came for ${config.postDays} days. At ${config.fallowDays} it goes fallow.`);
        }
      }
    }
  });

  const plotUnder = (instance: MapInstance, entity: EntityId): Plot | undefined => {
    const pos = instance.entities.get(entity, Position);
    if (pos === undefined || pos.floor !== 0) return undefined;
    return game.plotsOn(instance).find((p) => pos.x >= p.x && pos.y >= p.y && pos.x < p.x + p.w && pos.y < p.y + p.h);
  };
  const holdsOne = (id: string): boolean => building.plots(id).length > 0;

  /** The old holder of a fallow plot has it back by standing on it. */
  const back = (instance: MapInstance, entity: EntityId, plot: Plot, f: Fallow, me: Who): void => {
    if (f.last?.id !== me.id || holdsOne(me.id) || !hand(instance, plot, me)) return;
    game.look(instance, entity);
    away.report(me.id, `${plot.name} is your tenancy again.`);
  };

  /** What each player was last told of the land that is left. */
  const told = new Map<EntityId, string>();
  ctx.onPlayerArrive((_instance, player) => told.delete(player));
  ctx.onPlayerLeave((_instance, player) => told.delete(player));
  ctx.system({
    id: 'tenancy:fallow',
    after: ['tenancy:asked'],
    every: world.ticksFor(500),
    run: (instance) => {
      if (!game.holds(instance)) return;
      const here = ctx.players().flatMap(({ entity }) => {
        const who = instance.entities.exists(entity) ? whoIs(instance, entity) : undefined;
        return who === undefined ? [] : [{ entity, who }];
      });
      if (here.length === 0) return;
      for (const { entity, who } of here) {
        const plot = plotUnder(instance, entity);
        const f = plot === undefined ? undefined : at(instance, plot);
        if (plot !== undefined && f !== undefined) back(instance, entity, plot, f, who);
      }
      const day = today();
      const going: { name: string; x: number; y: number; holder: string; days: number }[] = [];
      const open: { name: string; x: number; y: number }[] = [];
      for (const plot of game.plotsOn(instance)) {
        const owner = ownerOf(instance, plot);
        const spot = { name: plot.name, x: plot.x, y: plot.y };
        const left = owner === null ? 0 : day - (lastVisit(instance, plot.id) ?? day);
        if (owner === null && at(instance, plot) !== undefined) open.push(spot);
        else if (owner !== null && left >= config.postDays) going.push({ ...spot, holder: holderOf(instance, plot, owner).name, days: Math.max(0, config.fallowDays - left) });
      }
      for (const { entity } of here) {
        const plot = plotUnder(instance, entity);
        const on = plot === undefined || at(instance, plot) === undefined ? null : { name: plot.name };
        const news = { going, open, on };
        const text = JSON.stringify(news);
        if (told.get(entity) === text) continue;
        told.set(entity, text);
        ctx.notify(LandEvent, news, [entity]);
      }
    },
  });

  ctx.intent(TakeIntent, (instance, entity) => {
    const plot = game.holds(instance) ? plotUnder(instance, entity) : undefined;
    const f = plot === undefined ? undefined : at(instance, plot);
    const me = whoIs(instance, entity);
    if (plot === undefined || f === undefined || me === undefined || ownerOf(instance, plot) !== null) return reject('not_fallow');
    if (!game.taught(entity)) return reject('no_lessons');
    if (holdsOne(me.id)) return reject('one_tenancy');
    if (!hand(instance, plot, me)) return reject('not_fallow');
    game.look(instance, entity);
    if (f.last !== null && f.last.id !== me.id) away.report(f.last.id, `${me.name} took up ${plot.name}, your old tenancy, and holds it now.`);
    return OK;
  });
  ctx.command({
    name: 'tenancy:fallow',
    role: 'admin',
    usage: '',
    description: 'Lists the fallow plots nobody took up, and who left each.',
    run: () => {
      const lines = world.instances.list().flatMap((instance) =>
        !game.holds(instance)
          ? []
          : game.plotsOn(instance).flatMap((plot) => {
              if (ownerOf(instance, plot) !== null) return [];
              const f = at(instance, plot);
              return f === undefined ? [] : [`${plot.name}: left by ${f.last?.name ?? 'its last tenant'}`];
            }),
      );
      return { ok: true, output: lines.length === 0 ? 'No plot is fallow.' : lines.join('\n') };
    },
  });
  return { ownerOf, at, visited, lastVisit };
}
