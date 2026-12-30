import { Built } from '@flagstone-engine/building/shared';
import { type EntityId, getTile } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import { type MapInstance, OK, Position, reject } from '@flagstone-engine/sim';
import { CHUNK, chunkOf, type GroundField } from '../ground/shared.ts';
import { anHour, inWeather, wetnessAt } from './grow.ts';
import {
  type CropsApi,
  CropsChunk,
  CropsHour,
  cropsModule,
  HARVEST_COUNT,
  HarvestIntent,
  LEARNED_AT,
  packCrops,
  PictureEvent,
  type Planted,
  PlantIntent,
  ROOK_RANGE,
  unpackCrops,
} from './shared.ts';

interface Fields {
  readonly field: GroundField;
  /** The crops of each chunk, by place in the chunk. */
  readonly chunks: Map<number, Planted>[];
  /** The valley hour the crops have grown to, bar the last `step` hours of the chunks in `waiting`. */
  hour: number;
  step: number;
  waiting: number[];
}

export const crops = defineServer(cropsModule, (ctx): CropsApi => {
  const { world } = ctx;
  const inventory = ctx.use('inventory');
  const flags = ctx.use('flags');
  const ground = ctx.use('ground');
  const water = ctx.use('water');
  const clock = ctx.use('valleyclock');
  const kinds = ctx.content('crops');
  const rules: Parameters<CropsApi['rule']>[0][] = [];
  const turned: Parameters<CropsApi['onTurn']>[0][] = [];
  const cutters: Parameters<CropsApi['onHarvest']>[0][] = [];
  const refused = (instance: MapInstance, entity: EntityId, x: number, y: number): string | undefined => {
    for (const rule of rules) {
      const code = rule(instance, entity, x, y);
      if (code !== undefined) return code;
    }
    return undefined;
  };
  const all = new Map<string, Fields>();

  const keepHour = (instance: MapInstance, f: Fields): void => {
    const first = ground.chunkEntity(instance, 0);
    if (first !== undefined) instance.entities.set(first, CropsHour, { hour: f.hour, step: f.step, waiting: [...f.waiting] });
  };
  /** An instance's crops, read from the chunk entities in the first tick. */
  const fieldsOf = (instance: MapInstance): Fields | undefined => {
    const field = ground.field(instance);
    if (field === undefined) return undefined;
    const old = all.get(instance.key);
    if (old?.field === field) return old;
    const chunks = Array.from({ length: field.chunks }, (_, chunk) => {
      const entity = ground.chunkEntity(instance, chunk);
      const saved = entity === undefined ? undefined : instance.entities.get(entity, CropsChunk);
      return saved === undefined ? new Map<number, Planted>() : unpackCrops(saved);
    });
    const first = ground.chunkEntity(instance, 0);
    const saved = first === undefined ? undefined : instance.entities.get(first, CropsHour);
    const made: Fields = {
      field,
      chunks,
      hour: saved?.hour ?? clock.time().hours,
      step: saved?.step ?? 0,
      waiting: [...(saved?.waiting ?? [])],
    };
    all.set(instance.key, made);
    if (saved === undefined) keepHour(instance, made);
    return made;
  };
  const inside = (f: GroundField, x: number, y: number): boolean => x >= 0 && y >= 0 && x < f.width && y < f.height;
  const place = (x: number, y: number): number => (y % CHUNK) * CHUNK + (x % CHUNK);

  const picture = (f: Fields, chunk: number) => ({ chunk, ...packCrops(f.chunks[chunk] ?? new Map()) });
  /** A chunk's crops changed: into its saved component, and to the players near it. */
  const changed = (instance: MapInstance, f: Fields, chunk: number): void => {
    const p = picture(f, chunk);
    const entity = ground.chunkEntity(instance, chunk);
    if (entity !== undefined) instance.entities.set(entity, CropsChunk, { kinds: p.kinds, planted: p.planted });
    const to = ground.watchers(instance, chunk);
    if (to.length > 0) ctx.notify(PictureEvent, p, to);
  };
  ground.onNear((instance, player, chunks) => {
    const f = fieldsOf(instance);
    if (f === undefined) return;
    for (const chunk of chunks) if ((f.chunks[chunk]?.size ?? 0) > 0) ctx.notify(PictureEvent, picture(f, chunk), [player]);
  });

  const wetness = (instance: MapInstance, x: number, y: number): number => {
    const pails = water.tiles(instance);
    const f = ground.field(instance);
    if (pails === undefined || f === undefined) return 0;
    return inWeather(wetnessAt(pails, f.width, f.height, x, y), clock.effects(instance));
  };

  /** Does this stand within `range` tiles? */
  const built = (instance: MapInstance, x: number, y: number, range: number, buildable: string): boolean => {
    for (let j = y - range; j <= y + range; j++)
      for (let i = x - range; i <= x + range; i++)
        if (instance.index.at(i, j, 0).some((id) => instance.entities.get(id, Built)?.buildable === buildable)) return true;
    return false;
  };

  /** Lets some valley hours pass for a chunk's crops, with the water as it is. */
  const growChunk = (instance: MapInstance, f: Fields, chunk: number, hours: number): void => {
    const crops = f.chunks[chunk];
    if (crops === undefined || crops.size === 0) return;
    const x0 = (chunk % f.field.chunksWide) * CHUNK;
    const y0 = Math.floor(chunk / f.field.chunksWide) * CHUNK;
    let moved = false;
    for (const [at, c] of [...crops]) {
      const kind = kinds.get(c.crop);
      if (kind === undefined) continue; // its content is gone: leave it as it is
      const x = x0 + (at % CHUNK);
      const y = y0 + Math.floor(at / CHUNK);
      const ripens = c.growth + hours >= kind.hours;
      const runs = kind.needsFlow && water.runs(instance, x, y);
      const round = {
        // A crop of the stream does not mind that a stream's tile is empty between two pulses.
        wetness: runs ? Math.max(4, wetness(instance, x, y)) : wetness(instance, x, y),
        met: (!kind.needsFlow || runs) && (kind.beside === undefined || built(instance, x, y, 1, kind.beside)),
        guarded: ripens && kind.rooks !== undefined && built(instance, x, y, ROOK_RANGE, kind.rooks),
      };
      let next: Planted | undefined = c;
      for (let n = 0; n < hours && next !== undefined; n++) next = anHour(next, kind, round);
      if (next === c) continue;
      moved = true;
      if (next === undefined) crops.delete(at);
      else crops.set(at, next);
      const turn = next === undefined ? 'dead' : c.growth < kind.hours && next.growth >= kind.hours ? 'ripe' : undefined;
      if (turn !== undefined) for (const listener of turned) listener(instance, x, y, c.crop, turn);
    }
    if (moved) changed(instance, f, chunk);
  };

  ctx.system({
    id: 'crops:grow',
    after: ['valleyclock:tick', 'water:flow'],
    run: (instance) => {
      const f = fieldsOf(instance);
      if (f === undefined) return;
      const { hours } = clock.time();
      if (f.waiting.length === 0) {
        // After a crash the clock can be a little behind the crops: they wait for it.
        if (hours <= f.hour) return;
        f.step = hours - f.hour;
        f.hour = hours;
        f.waiting = f.chunks.flatMap((c, chunk) => (c.size > 0 ? [chunk] : []));
      }
      // One chunk a tick, so a full valley's hour is spread over ten seconds.
      const chunk = f.waiting.shift();
      if (chunk !== undefined) growChunk(instance, f, chunk, f.step);
      keepHour(instance, f);
    },
  });
  const passHours = (instance: MapInstance, hours: number): void => {
    const f = fieldsOf(instance);
    if (f === undefined) return;
    for (let chunk = 0; chunk < f.chunks.length; chunk++) growChunk(instance, f, chunk, hours);
  };

  const near = (instance: MapInstance, entity: EntityId, x: number, y: number): boolean => {
    const pos = instance.entities.get(entity, Position);
    return pos !== undefined && pos.floor === 0 && Math.max(Math.abs(pos.x - x), Math.abs(pos.y - y)) <= 1;
  };
  const builtOn = (instance: MapInstance, x: number, y: number): boolean =>
    instance.index.at(x, y, 0).some((id) => instance.entities.has(id, Built)) ||
    instance.map.meta.layers.some((l) => instance.tileAt(x, y, 0, l.id) !== getTile(instance.map, 0, l.id, x, y));

  ctx.intent(PlantIntent, (instance, entity, { x, y, seed }) => {
    const f = fieldsOf(instance);
    if (f === undefined || !inside(f.field, x, y)) return reject('no_ground');
    if (!near(instance, entity, x, y)) return reject('too_far');
    const why = refused(instance, entity, x, y);
    if (why !== undefined) return reject(why);
    const kind = [...kinds].find(([, c]) => c.seed === seed);
    if (kind === undefined) return reject('not_a_seed');
    if (kind[1].learned !== undefined && !flags.is(entity, kind[1].learned)) return reject('not_learned');
    const chunk = chunkOf(f.field.chunksWide, x, y);
    const here = f.chunks[chunk];
    if (here === undefined || here.has(place(x, y))) return reject('planted');
    if (builtOn(instance, x, y)) return reject('blocked');
    if (!inventory.take(entity, seed, 1)) return reject('no_seed');
    here.set(place(x, y), { crop: kind[0], growth: 0, wilt: 0 });
    changed(instance, f, chunk);
    return OK;
  });
  ctx.intent(HarvestIntent, (instance, entity, { x, y }) => {
    const f = fieldsOf(instance);
    if (f === undefined || !inside(f.field, x, y)) return reject('no_ground');
    if (!near(instance, entity, x, y)) return reject('too_far');
    const why = refused(instance, entity, x, y);
    if (why !== undefined) return reject(why);
    const chunk = chunkOf(f.field.chunksWide, x, y);
    const here = f.chunks[chunk];
    const c = here?.get(place(x, y));
    const kind = c === undefined ? undefined : kinds.get(c.crop);
    if (here === undefined || c === undefined || kind === undefined) return reject('no_crop');
    if (c.growth < kind.hours) return reject('not_ripe');
    const { item } = kind.harvest;
    const count = kind.harvest.count - c.wilt; // less what the rooks took
    const left = inventory.give(entity, item, count);
    if (left > 0) {
      // All of it or none: what did fit goes back, and the crop stands.
      if (left < count) inventory.take(entity, item, count - left);
      return reject('bag_full');
    }
    if (kind.regrowsTo === undefined) here.delete(place(x, y));
    else here.set(place(x, y), { crop: c.crop, growth: kind.regrowsTo, wilt: 0 });
    for (const listener of cutters) listener(instance, entity, item, count);
    const cut = flags.add(entity, HARVEST_COUNT);
    for (const [harvests, flag] of LEARNED_AT) if (cut >= harvests && !flags.is(entity, flag)) flags.set(entity, flag);
    changed(instance, f, chunk);
    return OK;
  });

  ctx.command({
    name: 'crops:hours',
    role: 'admin',
    usage: '<hours>',
    description: 'Lets valley hours pass for the crops at once, with the water as it is.',
    run: ([text]) => {
      const hours = Number(text);
      if (!Number.isInteger(hours) || hours < 1 || hours > 1000) return { ok: false, output: 'Give 1 to 1000 hours.' };
      for (const instance of world.instances.list()) passHours(instance, hours);
      return { ok: true, output: `${hours} valley hours passed for the crops.` };
    },
  });

  return {
    wetness,
    at: (instance, x, y) => {
      const f = fieldsOf(instance);
      if (f === undefined || !inside(f.field, x, y)) return undefined;
      return f.chunks[chunkOf(f.field.chunksWide, x, y)]?.get(place(x, y));
    },
    rule: (check) => void rules.push(check),
    onHarvest: (listener) => void cutters.push(listener),
    onTurn: (listener) => void turned.push(listener),
    clear: (instance, { x: x0, y: y0, w, h }) => {
      const f = fieldsOf(instance);
      if (f === undefined) return;
      const cleared = new Set<number>();
      for (let y = y0; y < y0 + h; y++)
        for (let x = x0; x < x0 + w; x++) {
          const chunk = inside(f.field, x, y) ? chunkOf(f.field.chunksWide, x, y) : -1;
          if (f.chunks[chunk]?.delete(place(x, y)) === true) cleared.add(chunk);
        }
      for (const chunk of cleared) changed(instance, f, chunk);
    },
    passHours,
  };
});
