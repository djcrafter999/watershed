import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { type MapInstance, Position } from '@flagstone-engine/sim';
import { DUG, type GroundField } from '../ground/shared.ts';
import { HOURS_A_DAY, SEASONS, timeAt } from '../valleyclock/calendar.ts';
import { Pond, Works } from '../works/shared.ts';
import { type BoardApi, type boardModule, type Entry, LedgerEvent, LedgerRecord } from './shared.ts';
import { whoIs } from './who.ts';

const RECORD = 'ledger';
const FLOUR = 'watershed:flour';

/** The longest ditch: dug tiles that touch, all last worked by one character. */
export function longestDitch(field: Pick<GroundField, 'width' | 'height' | 'looks'>, handAt: (x: number, y: number) => string | undefined): Entry | null {
  const { width, height, looks } = field;
  const seen = new Set<number>();
  let best: Entry | null = null;
  for (let start = 0; start < width * height; start++) {
    if (looks[start] !== DUG || seen.has(start)) continue;
    const name = handAt(start % width, Math.floor(start / width));
    if (name === undefined) continue;
    const todo = [start];
    seen.add(start);
    let count = 0;
    for (let i = todo.pop(); i !== undefined; i = todo.pop()) {
      count++;
      const x = i % width;
      const y = Math.floor(i / width);
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const) {
        const n = ny * width + nx;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height || looks[n] !== DUG || seen.has(n) || handAt(nx, ny) !== name) continue;
        seen.add(n);
        todo.push(n);
      }
    }
    if (best === null || count > best.count) best = { name, count };
  }
  return best;
}

/** The Miller's Ledger: four records worked out each valley day, and the valley's tally each autumn. */
export function ledger(ctx: ServerContext<typeof boardModule>, say: (from: string, text: string) => void): Pick<BoardApi, 'ledger'> {
  const { config, store, world } = ctx;
  const clock = ctx.use('valleyclock');
  const ground = ctx.use('ground');
  const saved = LedgerRecord.safeParse(store.get(RECORD));
  const book = saved.success ? saved.data : { season: 0, flour: {}, crops: {}, harvest: {}, records: { ditch: null, pond: null, flour: null, crops: null }, tally: null };
  const seasonOf = (hours: number): number => (timeAt(hours).year - 1) * SEASONS.length + SEASONS.indexOf(timeAt(hours).season);

  const show = (to: readonly EntityId[] | 'all'): void => ctx.notify(LedgerEvent, { records: book.records, tally: book.tally?.text ?? null }, to);
  ctx.onPlayerArrive((_instance, player) => show([player]));

  const add = (counts: Record<string, Entry>, id: string, name: string, count: number): void => {
    counts[id] = { name, count: (counts[id]?.count ?? 0) + count };
    store.set(RECORD, book);
  };
  ctx.use('works').onMilled((_instance, owner, product, count) => {
    if (product === FLOUR) add(book.flour, owner.id, owner.name, count);
  });
  const nameOf = (type: string, id: string): string => {
    const value = world.project.content.get(type)?.get(id)?.value;
    return typeof value === 'object' && value !== null && 'name' in value && typeof value.name === 'string' ? value.name.toLowerCase() : id;
  };
  ctx.use('crops').onHarvest((instance, entity, item, count) => {
    const who = whoIs(instance, entity);
    if (who === undefined) return;
    book.harvest[item] = (book.harvest[item] ?? 0) + count;
    add(book.crops, who.id, who.name, 1);
  });
  /** The first to reach the highest count. */
  const most = (counts: Record<string, Entry>): Entry | null => Object.values(counts).reduce<Entry | null>((best, e) => (best === null || e.count > best.count ? e : best), null);

  const measure = (instance: MapInstance): void => {
    const field = ground.field(instance);
    if (field === undefined) return;
    book.records.ditch = longestDitch(field, (x, y) => ground.hand(instance, x, y)?.name);
    book.records.pond = null;
    for (const id of instance.entities.with(Pond)) {
      const deep = instance.entities.get(id, Pond)?.deep ?? 0;
      const name = instance.entities.get(id, Works)?.ownerName;
      if (name !== undefined && instance.entities.has(id, Position) && deep > (book.records.pond?.count ?? 0)) book.records.pond = { name, count: deep };
    }
  };
  clock.onDay(({ hours, season, year }) => {
    const ended = seasonOf(hours);
    if (ended !== book.season) {
      // The day that ends autumn has its harvest in: read it before the counts of the season go.
      if (season === 'winter' && book.tally?.year !== year) {
        const crops = Object.entries(book.harvest).sort(([, a], [, b]) => b - a).map(([item, count]) => `${count} ${nameOf('items', item)}`);
        const best = most(book.crops);
        const text = crops.length === 0 ? 'Nobody brought anything in this autumn. The rooks did well.' : `The valley brought in ${crops.join(', ')}. ${best?.name ?? 'Nobody'} cut the most crops, ${best?.count ?? 0}.`;
        book.tally = { year, text };
        say('The autumn tally', text);
      }
      Object.assign(book, { season: ended, flour: {}, crops: {}, harvest: {} });
    }
    book.records.flour = most(book.flour);
    book.records.crops = most(book.crops);
    // Days that passed all at once are measured once, on the last.
    if (Math.floor(clock.time().hours / HOURS_A_DAY) === Math.floor(hours / HOURS_A_DAY)) {
      for (const instance of world.instances.list()) if (instance.mapId === config.map) measure(instance);
      show('all');
    }
    store.set(RECORD, book);
  });
  return { ledger: () => ({ ...book.records, tally: book.tally?.text ?? null }) };
}
