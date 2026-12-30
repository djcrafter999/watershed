import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { type MapInstance, OK, Position, reject } from '@flagstone-engine/sim';
import { HOURS_A_DAY } from '../valleyclock/calendar.ts';
import { Schedule, Works } from '../works/shared.ts';
import { AgreeIntent, type Agreement, AgreementsEvent, AgreementsRecord, type BoardApi, type boardModule, OfferIntent } from './shared.ts';
import { apart, whoIs } from './who.ts';

const RECORD = 'agreements';
/** A schedule one player offers another. It stands until it is answered, replaced, or one of them leaves. */
interface Offer {
  readonly map: string;
  readonly x: number;
  readonly y: number;
  readonly from: EntityId;
  readonly to: EntityId;
  readonly open: readonly boolean[];
}

/** Sluice agreements: a schedule two characters signed, that neither changes alone. */
export function agreements(ctx: ServerContext<typeof boardModule>): Pick<BoardApi, 'agreements'> & { lapse(character: string): void } {
  const { config, store, world } = ctx;
  const works = ctx.use('works');
  const clock = ctx.use('valleyclock');
  const places = ctx.use('places');
  const away = ctx.use('away');
  const saved = AgreementsRecord.safeParse(store.get(RECORD));
  let signed: readonly Agreement[] = saved.success ? saved.data : [];
  let offers: readonly Offer[] = [];
  const standing = (map: string, x: number, y: number): Agreement | undefined => signed.find((a) => a.map === map && a.x === x && a.y === y);

  const show = (instance: MapInstance, to: readonly EntityId[]): void =>
    ctx.notify(
      AgreementsEvent,
      {
        agreements: signed
          .filter((a) => a.map === instance.key)
          .map((a) => ({ x: a.x, y: a.y, where: places.words(instance, a.x, a.y), owner: a.owner.name, with: a.with.name, until: a.until })),
        offers: offers
          .filter((o) => o.map === instance.key)
          .map(({ x, y, from, to: other, open }) => ({ x, y, from: whoIs(instance, from)?.name ?? '', to: whoIs(instance, other)?.name ?? '', open: [...open] })),
      },
      to,
    );
  const showAll = (): void => {
    for (const instance of world.instances.list()) {
      const here = ctx.players().map((p) => p.entity).filter((entity) => instance.entities.exists(entity));
      if (here.length > 0) show(instance, here);
    }
  };
  const keep = (next: readonly Agreement[]): void => {
    signed = next;
    store.set(RECORD, [...next]);
    showAll();
  };
  ctx.onPlayerArrive((instance, player) => show(instance, [player]));
  ctx.onPlayerLeave((_instance, player) => {
    const left = offers.filter((o) => o.from !== player && o.to !== player);
    if (left.length === offers.length) return;
    offers = left;
    showAll();
  });

  const near = (instance: MapInstance, entity: EntityId, x: number, y: number): boolean => {
    const at = instance.entities.exists(entity) ? instance.entities.get(entity, Position) : undefined;
    return at !== undefined && at.floor === 0 && apart(at, { x, y }) <= config.signRange;
  };
  /** The sluice on a tile, with its owner's character. */
  const sluiceAt = (instance: MapInstance, x: number, y: number) => {
    const id = works.at(instance, x, y);
    const owner = id === undefined || !instance.entities.has(id, Schedule) ? undefined : instance.entities.get(id, Works);
    return id === undefined || owner === undefined ? undefined : { id, owner: { id: owner.owner, name: owner.ownerName } };
  };

  ctx.intent(OfferIntent, (instance, entity, { x, y, to, open }) => {
    const sluice = sluiceAt(instance, x, y);
    const me = whoIs(instance, entity);
    if (sluice === undefined || me === undefined) return reject('no_gate');
    const other = ctx.findPlayer(to)?.entity;
    const they = other === undefined ? undefined : whoIs(instance, other);
    if (other === undefined || they === undefined || they.id === me.id) return reject('nobody_there');
    const old = standing(instance.key, x, y);
    const parties = old === undefined ? undefined : [old.owner.id, old.with.id];
    if (parties === undefined ? me.id !== sluice.owner.id : !parties.includes(me.id) || !parties.includes(they.id)) return reject('not_your_sluice');
    if (!near(instance, entity, x, y) || !near(instance, other, x, y)) return reject('not_both_here');
    offers = [...offers.filter((o) => o.map !== instance.key || o.x !== x || o.y !== y), { map: instance.key, x, y, from: entity, to: other, open }];
    showAll();
    return OK;
  });

  ctx.intent(AgreeIntent, (instance, entity, { x, y, open }) => {
    // The schedule agreed to is said again, so an offer replaced a moment ago is not signed unread.
    const offer = offers.find((o) => o.map === instance.key && o.x === x && o.y === y && o.to === entity && o.open.every((watch, i) => watch === open[i]));
    const sluice = sluiceAt(instance, x, y);
    const me = whoIs(instance, entity);
    if (offer === undefined || sluice === undefined || me === undefined) return reject('no_offer');
    if (!near(instance, entity, x, y) || !near(instance, offer.from, x, y)) return reject('not_both_here');
    const old = standing(instance.key, x, y);
    // Between offer and answer an agreement with somebody else may have been signed, or have lapsed.
    if (old === undefined ? whoIs(instance, offer.from)?.id !== sluice.owner.id : old.owner.id !== me.id && old.with.id !== me.id) return reject('no_offer');
    offers = offers.filter((o) => o !== offer);
    works.setSchedule(instance, sluice.id, open);
    if (old !== undefined) {
      showAll();
      return OK;
    }
    const until = clock.time().hours + config.agreementDays * HOURS_A_DAY;
    keep([...signed, { map: instance.key, x, y, owner: sluice.owner, with: me, until }]);
    const where = places.words(instance, x, y);
    for (const [who, other] of [[sluice.owner, me], [me, sluice.owner]] as const)
      away.report(who.id, `You signed an agreement with ${other.name} on the sluice ${where}. It stands for ${config.agreementDays} days.`);
    return OK;
  });

  const end = (over: readonly Agreement[], why: string): void => {
    if (over.length === 0) return;
    keep(signed.filter((a) => !over.includes(a)));
    for (const a of over) {
      const instance = world.instances.list().find((i) => i.key === a.map);
      const where = instance === undefined ? `at ${a.x}, ${a.y}` : places.words(instance, a.x, a.y);
      for (const [who, other] of [[a.owner, a.with], [a.with, a.owner]] as const) away.report(who.id, `Your agreement with ${other.name} on the sluice ${where} has lapsed${why}.`);
    }
  };
  clock.onHour(({ hours }) => end(signed.filter((a) => hours >= a.until), ''));

  works.gateRule((instance, id) => {
    const at = instance.entities.get(id, Position);
    return at !== undefined && standing(instance.key, at.x, at.y) !== undefined ? 'agreed' : undefined;
  });
  return {
    agreements: () => signed,
    lapse: (character) => end(signed.filter((a) => a.owner.id === character || a.with.id === character), ': a tenancy went fallow'),
  };
}
