import type {} from '@flagstone-engine/dialogue/shared';
import type {} from '@flagstone-engine/flags/shared';
import type {} from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/quests/shared';
import type {} from '@flagstone-engine/shops/shared';
import { z } from '@flagstone-engine/schema';
import { defineEvent, defineModule, type MapInstance } from '@flagstone-engine/sim';
import type {} from '../crops/shared.ts';
import type {} from '../ground/shared.ts';
import type {} from '../survey/shared.ts';
import type {} from '../tenancy/shared.ts';
import type {} from '../valleyclock/shared.ts';
import type {} from '../water/shared.ts';
import type {} from '../works/shared.ts';

export const LEVEL = 'watershed:lesson_level';
export const BANK = 'watershed:lesson_bank';
export const WET_DRY = 'watershed:lesson_wet_dry';
export const GATE = 'watershed:lesson_gate';
export const NEIGHBOUR = 'watershed:lesson_neighbour';

/** Set on a character that was given the seed of lesson three. */
export const SEED_GIVEN = 'watershed:lesson_seed_given';

/** Set by lesson five until the first wheel kit is bought. */
export const WHEEL_DISCOUNT = 'watershed:wheel_discount';

const TileSchema = z.strictObject({ x: z.number().int().min(0), y: z.number().int().min(0) });
/** Tiles to dig (`by` below 0) or tip on, and by how many spits, from where the marked tile is. */
const MarkSchema = z.strictObject({ dx: z.number().int(), dy: z.number().int(), by: z.number().int() });
export const LessonsConfigSchema = z.strictObject({
  map: z.string().default('watershed:wend_valley').describe('The map with the Lesson Ground.'),
  hollow: TileSchema.default({ x: 266, y: 217 }).describe('The marked hollow of lesson one.'),
  hollowPails: z.number().int().min(1).default(6).describe('Pails it has to hold.'),
  pond: TileSchema.default({ x: 270, y: 212 }).describe('The marked tile of the brook of lesson two.'),
  pondPails: z.number().int().min(1).default(12).describe('Pails it has to hold.'),
  ditch: z
    .array(MarkSchema)
    .default([1, 2, 3].map((dx) => ({ dx, dy: 0, by: -1 })))
    .describe('The tiles marked in lesson one, from the hollow.'),
  dam: z
    .array(MarkSchema)
    .default([
      { dx: 0, dy: -1, by: 2 },
      { dx: -1, dy: 0, by: 1 },
      { dx: 1, dy: 0, by: 1 },
      { dx: -1, dy: 1, by: 1 },
      { dx: 1, dy: 1, by: 1 },
    ])
    .describe('The tiles marked in lesson two, from the pond tile.'),
  leat: z
    .strictObject({ from: TileSchema, to: TileSchema })
    .default({ from: { x: 246, y: 182 }, to: { x: 272, y: 191 } })
    .describe("The box round the miller's leat, whose water counts as another's work in lesson five."),
  discount: z.number().int().min(0).default(40).describe('Coin given back on the first wheel kit after lesson five.'),
  crops: z.number().int().min(1).default(4).describe('Crops lesson three wants growing in their range.'),
  kinds: z.number().int().min(1).default(2).describe('Different kinds among them.'),
});

/** Where a lesson is learned, and the height each of its marked tiles has to come to. Told to a player who enters the map. */
export const GuideEvent = defineEvent({
  name: 'lessons:guide',
  schema: z.strictObject({
    /** Where the miller stands, to come back to. */
    miller: TileSchema.nullable(),
    guides: z.array(
      z.strictObject({ quest: z.string(), at: TileSchema, marks: z.array(z.strictObject({ x: z.number(), y: z.number(), dig: z.boolean(), to: z.number() })) }),
    ),
  }),
  broadcast: false,
});

export const lessonsModule = defineModule({
  id: 'lessons',
  version: '0.1.0',
  dependsOn: ['flags', 'inventory', 'quests', 'dialogue', 'ground', 'water', 'crops', 'valleyclock', 'tenancy', 'shops', 'survey', 'works'],
  configSchema: LessonsConfigSchema,
  events: { GuideEvent },
});

export interface LessonsApi {
  /** Puts the Lesson Ground's heights and water back to the original; false while a player stands on it. */
  reset(instance: MapInstance): boolean;
}
declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    lessons: LessonsApi;
  }
}
