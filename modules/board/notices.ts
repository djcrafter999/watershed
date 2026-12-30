import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { type MapInstance, OK, Position, reject } from '@flagstone-engine/sim';
import { HOURS_A_DAY } from '../valleyclock/calendar.ts';
import { apart, type At, whoIs } from './who.ts';
import {
  type BoardApi,
  type boardModule,
  NOTICE_AGAINST,
  type Notice,
  NoticesEvent,
  NoticesRecord,
  PinIntent,
  RestoreIntent,
  SignIntent,
  type Who,
  type Writ,
  WRIT_HELD,
} from './shared.ts';

const RECORD = 'notices';
const PIN = 'watershed:snd_notice_pin';

/** Notices against somebody's work on common land, and the writs that come of them. */
export function notices(
  ctx: ServerContext<typeof boardModule>,
  /** Does this player stand at the board? */
  atBoard: (instance: MapInstance, entity: EntityId) => boolean,
): Pick<BoardApi, 'notices' | 'writs'> {
  const { config, store, world } = ctx;
  const audio = ctx.use('audio');
  const flags = ctx.use('flags');
  const ground = ctx.use('ground');
  const clock = ctx.use('valleyclock');
  const places = ctx.use('places');
  const tenancy = ctx.use('tenancy');
  const away = ctx.use('away');

  const saved = NoticesRecord.safeParse(store.get(RECORD));
  const book = saved.success ? saved.data : { next: 1, notices: [], writs: [] };
  const hours = (): number => clock.time().hours;
  const live = (): Writ[] => book.writs.filter((w) => hours() < w.until);

  /** Sets the flags the miller's opinions go by. */
  const mark = (entity: EntityId): void => {
    const me = whoIs(world.instanceOf(entity), entity)?.id;
    const against = book.notices.filter((n) => n.against.id === me).length;
    if ((flags.get(entity, NOTICE_AGAINST) ?? 0) !== against) flags.set(entity, NOTICE_AGAINST, against);
    const writ = live().some((w) => w.by.id === me);
    if (flags.is(entity, WRIT_HELD) !== writ) flags.set(entity, WRIT_HELD, writ);
  };
  const show = (instance: MapInstance, to: readonly EntityId[]): void => {
    const here = <T extends At & { map: string; by: Who; against: Who; until: number }>(list: readonly T[]) =>
      list
        .filter((n) => n.map === instance.key)
        .map((n) => ({ entry: n, line: { x: n.x, y: n.y, where: places.words(instance, n.x, n.y), by: n.by.name, against: n.against.name, until: n.until } }));
    ctx.notify(
      NoticesEvent,
      {
        notices: here(book.notices).map(({ entry, line }) => ({
          ...line,
          id: entry.id,
          signed: [entry.by, entry.against].filter((w) => entry.signed.includes(w.id)).map((w) => w.name),
        })),
        writs: here(live()).map(({ entry, line }) => ({ ...line, left: config.writTiles - entry.tiles.length })),
      },
      to,
    );
  };
  const changed = (): void => {
    store.set(RECORD, book);
    const online = ctx.players().map((p) => p.entity);
    for (const entity of online) mark(entity);
    for (const instance of world.instances.list()) {
      const here = online.filter((entity) => instance.entities.exists(entity));
      if (here.length > 0) show(instance, here);
    }
  };
  ctx.onPlayerEnter((_instance, player) => mark(player));
  ctx.onPlayerArrive((instance, player) => show(instance, [player]));

  const words = (n: Notice | Writ): string => {
    const instance = world.instances.list().find((i) => i.key === n.map);
    return instance === undefined ? `at ${n.x}, ${n.y}` : places.words(instance, n.x, n.y);
  };
  const close = (n: Notice): void => void book.notices.splice(book.notices.indexOf(n), 1);

  ctx.intent(PinIntent, (instance, entity, { x, y }) => {
    const by = whoIs(instance, entity);
    const pos = instance.entities.get(entity, Position);
    const field = ground.field(instance);
    if (by === undefined || pos === undefined || field === undefined || x >= field.width || y >= field.height) return reject('no_ground');
    if (tenancy.heldBy(instance, entity) === undefined) return reject('no_tenancy');
    if (pos.floor !== 0 || apart(pos, { x, y }) > 1) return reject('too_far');
    const i = y * field.width + x;
    if (tenancy.land(instance, entity, x, y) !== 'common' || field.lesson[i] === 1) return reject('not_common');
    if (field.looks[i] === 0) return reject('not_worked');
    const hand = ground.hand(instance, x, y);
    const maker = hand === undefined ? undefined : away.characterOf(hand.name);
    if (hand === undefined || maker === undefined) return reject('nobodys_work');
    if (maker === by.id) return reject('your_own_work');
    if (book.notices.some((n) => n.by.id === by.id)) return reject('one_notice');
    if (book.notices.filter((n) => n.against.id === maker).length >= config.maxAgainst) return reject('enough_notices');
    if (book.writs.some((w) => w.by.id === by.id && w.against.id === maker)) return reject('writ_rests');
    const notice: Notice = {
      id: book.next++,
      map: instance.key,
      x,
      y,
      by,
      against: { id: maker, name: hand.name },
      until: hours() + config.noticeDays * HOURS_A_DAY,
      signed: [],
    };
    book.notices.push(notice);
    changed();
    audio.play(PIN, null, [entity]);
    away.report(maker, `Notice: your work ${words(notice)} is said to spoil ${by.name}'s land. You have ${config.noticeDays} days to change it.`);
    return OK;
  });

  ctx.intent(SignIntent, (instance, entity, { notice: id }) => {
    const n = book.notices.find((other) => other.id === id);
    const me = whoIs(instance, entity)?.id;
    if (n === undefined) return reject('no_notice');
    if (me === undefined || (me !== n.by.id && me !== n.against.id)) return reject('not_your_notice');
    if (!atBoard(instance, entity)) return reject('not_at_board');
    if (n.signed.includes(me)) return reject('signed_already');
    n.signed.push(me);
    const [mine, other] = me === n.by.id ? [n.by, n.against] : [n.against, n.by];
    const both = n.signed.includes(other.id);
    if (both) close(n);
    changed();
    audio.play(PIN, null, [entity]);
    away.report(
      other.id,
      both ? `The notice ${words(n)} is closed: ${mine.name} signed it off too.` : `${mine.name} signed off the notice ${words(n)}. It closes when you sign it at the board too.`,
    );
    return OK;
  });

  // The maker answers by changing the named tile, or other work of theirs near it.
  ground.onWorked((instance, entity, work, x, y, was) => {
    if (work !== 'dig' && work !== 'tip') return;
    const me = whoIs(instance, entity);
    const answered = book.notices.filter(
      (n) =>
        n.against.id === me?.id &&
        n.map === instance.key &&
        ((n.x === x && n.y === y) || (was?.name === me.name && apart(n, { x, y }) <= config.reach)),
    );
    if (answered.length === 0) return;
    for (const n of answered) close(n);
    changed();
    for (const n of answered) {
      away.report(n.by.id, `${n.against.name} changed the work ${words(n)}. Your notice is answered.`);
      away.report(n.against.id, `You answered ${n.by.name}'s notice ${words(n)}.`);
    }
  });

  // Unanswered notices become writs, and writs run out.
  clock.onHour(({ hours: now }) => {
    const late = book.notices.filter((n) => now >= n.until);
    const over = book.writs.filter((w) => now >= w.until && now - 1 < w.until);
    const rested = book.writs.filter((w) => now >= w.until + config.restDays * HOURS_A_DAY);
    if (late.length + over.length + rested.length === 0) return;
    for (const w of rested) book.writs.splice(book.writs.indexOf(w), 1);
    for (const n of late) {
      close(n);
      const { map, x, y, by, against } = n;
      book.writs.push({ map, x, y, by, against, until: n.until + config.writDays * HOURS_A_DAY, tiles: [] });
    }
    changed();
    for (const n of late) {
      away.report(n.by.id, `Your notice ${words(n)} went unanswered. You have a writ: put back up to ${config.writTiles} tiles of ${n.against.name}'s work there, within ${config.writDays} days.`);
      away.report(n.against.id, `You left ${n.by.name}'s notice ${words(n)} unanswered. They may put back up to ${config.writTiles} tiles of your work there.`);
    }
    for (const w of over) away.report(w.by.id, `Your writ ${words(w)} has run out.`);
  });

  /** The tile each player is putting back now: that costs no wind. */
  const restoring = new Map<EntityId, number>();
  ctx.onPlayerLeave((_instance, player) => restoring.delete(player));
  tenancy.free((instance, entity, x, y) => restoring.get(entity) === y * instance.map.meta.width + x);
  ctx.intent(RestoreIntent, (instance, entity, { x, y }) => {
    const me = whoIs(instance, entity)?.id;
    const field = ground.field(instance);
    if (field === undefined || x >= field.width || y >= field.height) return reject('no_ground');
    const i = y * field.width + x;
    const mine = live().filter((w) => w.by.id === me && w.map === instance.key && apart(w, { x, y }) <= config.reach);
    if (mine.length === 0) return reject('no_writ');
    if (tenancy.land(instance, entity, x, y) !== 'common') return reject('not_common');
    const now = field.heights[i] ?? 0;
    const original = field.original[i] ?? 0;
    if (now === original) return reject('not_worked');
    const hand = ground.hand(instance, x, y)?.name;
    // Once begun, a tile bears the holder's own name, and stays under the writ.
    const theirs = mine.filter((w) => w.against.name === hand);
    const writ = mine.find((w) => w.tiles.includes(i)) ?? theirs.find((w) => w.tiles.length < config.writTiles);
    if (writ === undefined) return reject(theirs.length > 0 ? 'writ_spent' : 'not_their_work');
    // One piece of work at a time: the tile of the one that runs must stay.
    if (restoring.has(entity)) return reject('busy');
    restoring.set(entity, i);
    const r = ground.work(instance, entity, now > original ? 'dig' : 'tip', x, y, (done) => {
      restoring.delete(entity);
      if (!done || writ.tiles.includes(i)) return;
      writ.tiles.push(i);
      changed();
    });
    if (r.ok) return OK;
    restoring.delete(entity);
    return reject(r.code);
  });

  return { notices: () => book.notices, writs: live };
}
