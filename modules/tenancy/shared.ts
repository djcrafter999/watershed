import type {} from '@flagstone-engine/building/shared';
import { type EntityId, z } from '@flagstone-engine/schema';
import { defineEvent, defineIntent, defineModule, type MapInstance } from '@flagstone-engine/sim';
import type {} from '../away/shared.ts';
import type {} from '../crops/shared.ts';
import type {} from '../ground/shared.ts';
import type {} from '../valleyclock/shared.ts';

export const LESSONS_DONE = 'watershed:lessons_done';
export const TENANCY_HELD = 'watershed:tenancy_held';
/** Wind at the last stamp. */
export const WIND = 'watershed:wind';
/** Steps of WIND_MS the valley had run when wind was last worked out, plus 1: 0 is a character who never spent any. */
export const WIND_STAMP = 'watershed:wind_stamp';

export const TenancyConfigSchema = z.strictObject({
  lessons: z.number().int().min(0).default(2).describe('Lessons to finish before working common land and claiming a tenancy.'),
  maxTiles: z.number().int().min(0).default(48).describe('Most built tiles on one tenancy.'),
  maxObjects: z.number().int().min(0).default(24).describe('Most built objects on one tenancy.'),
  maxWind: z.number().int().min(1).default(180).describe('Most wind a character has.'),
  postDays: z.number().int().min(1).default(120).describe('Valley days without a visit after which a tenancy is posted as going fallow.'),
  fallowDays: z.number().int().min(2).default(180).describe('Valley days without a visit after which it is fallow.'),
  windMs: z.number().int().min(1000).default(240_000).describe('Uptime in which 1 wind comes back.'),
});
export type TenancyConfig = z.output<typeof TenancyConfigSchema>;

/** Something was refused that the player's own window has no words for. */
export const RefusedEvent = defineEvent({
  name: 'tenancy:refused',
  schema: z.strictObject({ code: z.string() }),
  broadcast: false,
});

/** A player's wind, and the plot it holds. */
export const StateEvent = defineEvent({
  name: 'tenancy:state',
  schema: z.strictObject({
    wind: z.number().int().min(0),
    plot: z.strictObject({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }).nullable(),
  }),
  broadcast: false,
});

const spot = { name: z.string(), x: z.number(), y: z.number() };
/** Tenancies going fallow, fallow plots nobody took up, and what the player stands on. */
export const LandEvent = defineEvent({
  name: 'tenancy:land',
  schema: z.strictObject({
    going: z.array(z.strictObject({ ...spot, holder: z.string(), days: z.number() })),
    open: z.array(z.strictObject(spot)),
    /** The fallow plot under the player. */
    on: z.strictObject({ name: z.string() }).nullable(),
  }),
  broadcast: false,
});
/** Takes up the fallow plot the player stands on. */
export const TakeIntent = defineIntent({ name: 'tenancy:take', schema: z.strictObject({}) });

export const tenancyModule = defineModule({
  id: 'tenancy',
  version: '0.1.0',
  dependsOn: ['building', 'flags', 'ground', 'crops', 'valleyclock', 'away'],
  configSchema: TenancyConfigSchema,
  mapProperties: { tenancies: z.boolean().describe('The rules of tenancies, lessons and wind hold on this map.') },
  intents: { TakeIntent },
  events: { RefusedEvent, StateEvent, LandEvent },
});

/** What other modules and scripts get from ctx.use('tenancy'). */
export interface TenancyApi {
  readonly config: TenancyConfig;
  /** The wind a character has now. */
  wind(entity: EntityId): number;
  /** Whose land a tile is to a character: `common` land, also on maps without tenancies, or common land it was not `taught` to work yet. */
  land(instance: MapInstance, entity: EntityId, x: number, y: number): 'own' | 'other' | 'common' | 'untaught';
  /** Asks this before work costs wind: true makes it free. */
  free(check: (instance: MapInstance, entity: EntityId, x: number, y: number) => boolean): void;
  /** The character whose tenancy a tile is on. */
  ownerAt(instance: MapInstance, x: number, y: number): string | undefined;
  /** Every plot of a map with its holder, if it has one, and whether it is fallow land. */
  plots(instance: MapInstance): readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly holder: string | undefined; readonly fallow: boolean }[];
  /** The plot a character holds on this map. */
  heldBy(instance: MapInstance, entity: EntityId): string | undefined;
  /** The character that left the plot a tile is on, while it is fallow. */
  leftBy(instance: MapInstance, x: number, y: number): string | undefined;
  /** Runs when a character's tenancy went fallow. */
  onFallow(listener: (instance: MapInstance, character: string) => void): void;
  /** The valley day a plot's holder last entered the world, or claimed it. */
  lastVisit(instance: MapInstance, plot: string): number | undefined;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    tenancy: TenancyApi;
  }
}
