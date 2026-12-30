import type { EntityId } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import { Name, OK, PlayerControlled } from '@flagstone-engine/sim';
import type { z } from '@flagstone-engine/schema';
import { HOURS_A_DAY } from '../valleyclock/calendar.ts';
import { type AwayApi, type AwayEntry, AwayEvent, awayModule, AwayRecord, SeenIntent } from './shared.ts';

export const away = defineServer(awayModule, (ctx): AwayApi => {
  const { store, world } = ctx;
  const clock = ctx.use('valleyclock');
  const recordOf = (character: string): string => `away:${character}`;
  /** Work on the ground is kept under names; this finds the character. */
  const nameKey = (name: string): string => `name:${name}`;
  const read = (character: string): z.output<typeof AwayRecord> => {
    const saved = AwayRecord.safeParse(store.get(recordOf(character)));
    return saved.success ? saved.data : { entries: [], fresh: 0 };
  };
  const send = (player: EntityId, { entries, fresh }: z.output<typeof AwayRecord>, live: boolean): void =>
    ctx.notify(AwayEvent, { entries: entries.map(({ hours, text }) => ({ hours, text })), fresh, live }, [player]);
  const characterOf = (player: EntityId): string | undefined => world.instanceOf(player)?.entities.get(player, PlayerControlled)?.characterId;

  ctx.onPlayerArrive((_instance, player) => {
    const character = characterOf(player);
    if (character === undefined) return;
    const list = read(character);
    if (list.entries.length > 0) store.set(recordOf(character), { ...list, seen: clock.time().hours });
    send(player, list, false);
    const name = world.instanceOf(player)?.entities.get(player, Name)?.name;
    if (name !== undefined && store.get(nameKey(name)) !== character) store.set(nameKey(name), character);
  });
  ctx.intent(SeenIntent, (_instance, player) => {
    const character = characterOf(player);
    if (character === undefined) return OK;
    const list = read(character);
    if (list.fresh > 0) store.set(recordOf(character), { ...list, fresh: 0 });
    return OK;
  });

  // The lists of those who left for good would pile up. Names stay: work on the ground is found by them.
  const kept: ((character: string) => boolean)[] = [];
  clock.onDay(({ hours }) => {
    const here = new Set(ctx.players().map((p) => characterOf(p.entity)));
    for (const key of store.keys('away:')) {
      const character = key.slice('away:'.length);
      const list = read(character);
      const seen = here.has(character) ? hours : (list.seen ?? list.entries.at(-1)?.hours ?? 0);
      if (here.has(character)) store.set(key, { ...list, seen });
      else if (hours - seen >= ctx.config.forgetDays * HOURS_A_DAY && !kept.some((rule) => rule(character))) store.delete(key);
    }
  });

  return {
    keepFor: (rule) => void kept.push(rule),
    report: (character, text, key, options) => {
      const { hours } = clock.time();
      const old = read(character);
      const day = Math.floor(hours / HOURS_A_DAY);
      if (key !== undefined && old.entries.some((e) => e.key === key && Math.floor(e.hours / HOURS_A_DAY) === day)) return;
      const gone = (e: AwayEntry): boolean => options?.replace === true && key !== undefined && e.key === key;
      const unseen = old.entries.slice(old.entries.length - old.fresh).filter((e) => !gone(e)).length;
      const entries = [...old.entries.filter((e) => !gone(e)), { hours, text, ...(key === undefined ? {} : { key }) }].slice(-ctx.config.keep);
      const now = { entries, fresh: Math.min(unseen + 1, entries.length), seen: old.seen ?? hours };
      store.set(recordOf(character), now);
      const player = ctx.players().find((p) => characterOf(p.entity) === character)?.entity;
      if (player !== undefined) send(player, now, true);
    },
    list: (character) => read(character).entries,
    characterOf: (name) => {
      const character = store.get(nameKey(name));
      return typeof character === 'string' ? character : undefined;
    },
  };
});
