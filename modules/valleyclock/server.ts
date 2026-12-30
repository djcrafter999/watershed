import { type EntityId, z } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import type { MapInstance } from '@flagstone-engine/sim';
import { HOURS_A_DAY, HOURS_A_WATCH, HOURS_A_YEAR, timeAt, timeText } from './calendar.ts';
import { rollWeather } from './roll.ts';
import { type Climate, DRYING_HOURS, NowEvent, type TimeListener, type ValleyclockApi, valleyclockModule, type WeatherEffects } from './shared.ts';

/** The clock's record in the store: the milliseconds the valley has run. */
const CLOCK = 'clock';
/** The weather's record: the watch it is for, counted from the first, and the seed every watch is rolled from. */
const WEATHER = 'weather';
/** The time stamp at which rain last fell on each map, by instance. */
const RAINED = 'rained';
const RainedRecord = z.record(z.string(), z.number());
/** What the HUD shows of a kind of weather, which is the weather module's content. */
const WeatherName = z.object({ name: z.string() });
const WeatherRecord = z.object({ seed: z.number(), watch: z.number(), now: z.string(), next: z.string() });

export const valleyclock = defineServer(valleyclockModule, (ctx): ValleyclockApi => {
  const { config, store, world } = ctx;
  const saved = store.get(CLOCK);
  /** What the valley had run when this server started, and what `pass` added. */
  let before = typeof saved === 'number' ? saved : 0;
  const started = world.tick;
  const now = (): number => before + ((world.tick - started) * 1000) / world.tickRate;
  const hoursNow = (): number => Math.floor(now() / config.hourMs);
  const save = (): void => {
    store.set(CLOCK, now());
    if (!rainSaved) store.set(RAINED, Object.fromEntries(rained));
    rainSaved = true;
  };

  const weather = ctx.use('weather');
  const seasons = ctx.content('seasons');
  const roll = (seed: number, watch: number): string => {
    const { season } = timeAt(watch * HOURS_A_WATCH);
    const table = [...seasons.values()].find((s) => s.season === season);
    return table === undefined ? 'clear' : rollWeather(table, seed, watch);
  };
  const parsed = WeatherRecord.safeParse(store.get(WEATHER));
  let sky = parsed.success ? parsed.data : undefined;
  /** The weather up to this watch. What was forecast comes, whatever the tables say by now. */
  const skyAt = (hours: number): z.output<typeof WeatherRecord> => {
    const watch = Math.floor(hours / HOURS_A_WATCH);
    // A new valley begins with a clear watch.
    let s = sky ?? { seed: 0, watch: 0, now: 'clear', next: '' };
    if (sky === undefined) {
      const seed = world.rng.nextUint32();
      s = { ...s, seed, next: roll(seed, 1) };
    }
    while (s.watch < watch) s = { ...s, watch: s.watch + 1, now: s.next, next: roll(s.seed, s.watch + 2) };
    if (s !== sky) store.set(WEATHER, s);
    sky = s;
    return s;
  };
  const climates = ctx.content('climates');
  const climateOf = (instance: MapInstance): Climate | undefined => {
    const kind = weather.current(instance.map.id, instance.instanceKey);
    if (kind === null) return undefined;
    for (const c of climates.values()) if (c.weather === kind) return c;
    return undefined;
  };
  const rainedBefore = RainedRecord.safeParse(store.get(RAINED));
  const rained = new Map(Object.entries(rainedBefore.success ? rainedBefore.data : {}));
  let rainSaved = true;
  const rains = (instance: MapInstance, until: number): void => {
    if (climateOf(instance)?.soil !== 'wetter') return;
    rained.set(instance.key, until);
    rainSaved = false;
  };
  /** The watch whose weather each map has been given. */
  const given = new Map<MapInstance, number>();
  ctx.onInstanceReleased((instance) => given.delete(instance));

  const listeners: { every: number; run: TimeListener }[] = [];
  let struck = hoursNow();
  let ticked = world.tick;
  const saveTicks = world.ticksFor(config.saveMs);
  const tick = (): void => {
    ticked = world.tick;
    const hours = hoursNow();
    const strikes = struck < hours;
    while (struck < hours) {
      struck++;
      skyAt(struck);
      for (const { every, run } of listeners) if (struck % every === 0) run(timeAt(struck));
    }
    if (strikes || (world.tick - started) % saveTicks === 0) save();
  };
  ctx.system({
    id: 'valleyclock:tick',
    run: (instance) => {
      // Systems run for every map; the valley has one clock.
      if (ticked !== world.tick) tick();
      const { watch, now: kind } = skyAt(struck);
      const last = given.get(instance);
      if (last === watch) return rains(instance, now());
      // The weather before it lasted to the end of its watch, however far the clock was moved.
      if (last !== undefined) rains(instance, (last + 1) * HOURS_A_WATCH * config.hourMs);
      given.set(instance, watch);
      // A map that names no weather has none: a cellar stays dry.
      if (instance.map.meta.properties['weather'] !== undefined)
        weather.set(kind === 'clear' ? null : kind, instance.map.id, instance.instanceKey);
      rains(instance, now());
    },
  });

  const pass = (hours: number): void => {
    before += hours * config.hourMs;
    save();
  };
  ctx.command({
    name: 'valleyclock:clock',
    role: 'admin',
    usage: '[hours]',
    description: 'Shows the valley clock, or moves it on by some valley hours. It never goes back.',
    run: ([text]) => {
      if (text !== undefined) {
        const hours = Number(text);
        if (!Number.isInteger(hours) || hours < 1 || hours > HOURS_A_YEAR)
          return { ok: false, output: `Give 1 to ${HOURS_A_YEAR} hours: a watch is ${HOURS_A_WATCH}, a day ${HOURS_A_DAY}.` };
        pass(hours);
      }
      const { now: kind, next } = skyAt(hoursNow());
      return { ok: true, output: `The valley clock: ${timeText(timeAt(hoursNow()))}. Weather: ${kind}; next watch: ${next}.` };
    },
  });

  const effects = (instance: MapInstance): WeatherEffects => {
    const c = climateOf(instance);
    const last = rained.get(instance.key);
    return {
      springs: c?.springs ?? 1,
      becks: c?.becks ?? 1,
      seepage: c?.seepage ?? 1,
      wetter: c?.soil === 'wetter' || (last !== undefined && now() - last < DRYING_HOURS * config.hourMs),
      drier: c?.soil === 'drier',
    };
  };

  /** What each player was last told. */
  const told = new Map<EntityId, string>();
  ctx.onPlayerArrive((_instance, player) => told.delete(player));
  ctx.onPlayerLeave((_instance, player) => told.delete(player));
  ctx.system({
    id: 'valleyclock:tell',
    after: ['valleyclock:tick'],
    every: world.ticksFor(500),
    run: (instance) => {
      const kind = weather.current(instance.map.id, instance.instanceKey);
      const nameOf = (id: string | null): string => {
        const named = WeatherName.safeParse(id === null ? undefined : world.project.content.get('weather')?.get(id)?.value);
        return named.success ? named.data.name : 'Clear';
      };
      const { wetter, drier } = effects(instance);
      const news = { hours: hoursNow(), weather: nameOf(kind), next: nameOf(skyAt(hoursNow()).next), wetter, drier };
      const text = JSON.stringify(news);
      for (const { entity } of ctx.players()) {
        if (!instance.entities.exists(entity) || told.get(entity) === text) continue;
        told.set(entity, text);
        ctx.notify(NowEvent, news, [entity]);
      }
    },
  });

  return {
    config,
    now,
    time: () => timeAt(hoursNow()),
    onHour: (run) => void listeners.push({ every: 1, run }),
    onWatch: (run) => void listeners.push({ every: HOURS_A_WATCH, run }),
    onDay: (run) => void listeners.push({ every: HOURS_A_DAY, run }),
    forecast: () => {
      const { now: kind, next } = skyAt(hoursNow());
      return { now: kind, next };
    },
    effects,
    pass,
  };
});
