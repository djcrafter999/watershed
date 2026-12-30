import { ref, z } from '@flagstone-engine/schema';
import { defineEvent, defineModule, type MapInstance } from '@flagstone-engine/sim';
import type {} from '@flagstone-engine/weather/shared';
import { SEASONS, type ValleyTime } from './calendar.ts';

export const ValleyclockConfigSchema = z.strictObject({
  hourMs: z.number().int().min(1000).default(600_000).describe('How long one valley hour takes while the server runs.'),
  saveMs: z.number().int().min(1000).default(10_000).describe('How often the clock is saved.'),
});
export type ValleyclockConfig = z.output<typeof ValleyclockConfigSchema>;

/** `content/seasons/<name>.json`: how often each kind of weather comes in a season. */
export const SeasonSchema = z.strictObject({
  season: z.enum(SEASONS).describe('The season of the year this table is for.'),
  weather: z
    .array(
      z.strictObject({
        id: z.union([z.literal('clear'), ref('weather')]).describe('A kind of weather, or "clear".'),
        weight: z.number().int().min(1).describe('Its share of the watches, against the other weights.'),
      }),
    )
    .min(1)
    .describe('The weather rolled for each watch.'),
});
export type SeasonTable = z.output<typeof SeasonSchema>;

const Times = z.number().min(0).max(10).multipleOf(0.01);
/** `content/climates/<name>.json`: what a kind of weather does to the valley. Weather without one does nothing. */
export const ClimateSchema = z.strictObject({
  weather: ref('weather', 'The kind of weather.'),
  springs: Times.default(1).describe('Multiplies what the springs give.'),
  becks: Times.default(1).describe('Multiplies what the springs of the becks give.'),
  seepage: z.number().int().min(0).max(10).default(1).describe('Pails a wet tile off the river bed loses in a real minute.'),
  soil: z.enum(['same', 'wetter', 'drier']).default('same').describe('What it does to the wetness of the soil.'),
});
export type Climate = z.output<typeof ClimateSchema>;
/** Valley hours the soil stays wetter once rain ends. */
export const DRYING_HOURS = 2;

/** What the weather does on a map now. */
export interface WeatherEffects {
  readonly springs: number;
  readonly becks: number;
  readonly seepage: number;
  /** It rains, or did in the last two valley hours. */
  readonly wetter: boolean;
  readonly drier: boolean;
}

/** A kind of weather by its ID, or "clear". */
export interface Forecast {
  readonly now: string;
  /** The next watch's, already decided. */
  readonly next: string;
}

/** The hour and the weather on a player's map, for the HUD and the survey overlay. */
export const NowEvent = defineEvent({
  name: 'valleyclock:now',
  schema: z.strictObject({
    hours: z.number().int().min(0),
    /** The weather's shown name. */
    weather: z.string(),
    /** The next watch's. */
    next: z.string(),
    wetter: z.boolean(),
    drier: z.boolean(),
  }),
  broadcast: false,
});

export const valleyclockModule = defineModule({
  id: 'valleyclock',
  version: '0.1.0',
  dependsOn: ['weather'],
  configSchema: ValleyclockConfigSchema,
  contentTypes: { seasons: SeasonSchema, climates: ClimateSchema },
  events: { NowEvent },
});

export type TimeListener = (time: ValleyTime) => void;

/** What other modules and scripts get from ctx.use('valleyclock'). */
export interface ValleyclockApi {
  readonly config: ValleyclockConfig;
  /**
   * Milliseconds the valley has run, in all. This is the time stamp to save
   * for anything timed in valley hours or days: it goes on after a restart.
   * After a crash it can be up to `saveMs` behind a stamp saved elsewhere.
   */
  now(): number;
  /** The calendar now. */
  time(): ValleyTime;
  /**
   * Called as each valley hour, watch or day begins, once for each when
   * several pass at once. After a crash one that was struck in the last
   * seconds can come again or be lost with the listener's own save, so what
   * must happen exactly once compares a saved stamp with `time().hours`.
   */
  onHour(listener: TimeListener): void;
  onWatch(listener: TimeListener): void;
  onDay(listener: TimeListener): void;
  /** This watch's weather as rolled, and the next's. An admin can set other weather on a map until the watch ends. */
  forecast(): Forecast;
  /** What the weather on this map does now, an admin's weather too. */
  effects(instance: MapInstance): WeatherEffects;
  /** Moves the clock on; the hours strike in the next tick. */
  pass(hours: number): void;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    valleyclock: ValleyclockApi;
  }
}
