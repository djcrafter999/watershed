import { type EntityId, ref, z } from '@flagstone-engine/schema';
import { defineComponent, defineEvent, defineIntent, defineModule, type MapInstance } from '@flagstone-engine/sim';
import type {} from '../ground/shared.ts';
import { DIGITS, digit, pack2, unpack2 } from '../ground/shared.ts';
import type {} from '../valleyclock/shared.ts';
import type {} from '../water/shared.ts';

/** Hours in a row far out of its range that kill a crop. */
export const WILT_HOURS = 12;
/** Hours a ripe crop stands before it goes to seed and is lost: 12 valley days. */
export const RIPE_HOURS = 288;
/** Rooks take 1 of the yield each time this many hours pass. */
export const ROOK_HOURS = 24;
/** Tiles from a crop within which what keeps the rooks off must stand. */
export const ROOK_RANGE = 5;
/** Counts a character's harvests; at these counts it learns a new crop. */
export const HARVEST_COUNT = 'watershed:harvest_count';
export const LEARNED_AT: readonly (readonly [harvests: number, flag: string])[] = [
  [10, 'watershed:knows_flax'],
  [40, 'watershed:knows_hops'],
];

const Wetness = z.number().int().min(0).max(5);
/** `content/crops/<name>.json`. Wetness: 0 parched, 1 dry, 2 moist, 3 wet, 4 flooded, 5 drowned. */
export const CropSchema = z.strictObject({
  name: z.string().min(1).describe('Shown crop name.'),
  seed: ref('items', 'The seed it is planted from.'),
  wetness: z.strictObject({ min: Wetness, max: Wetness }).describe('The wetness it grows in, 0 parched to 5 drowned.'),
  hours: z.number().int().min(1).max(3800).describe('Valley hours of growth until it is ripe.'),
  harvest: z
    .strictObject({ item: ref('items'), count: z.number().int().min(1) })
    .describe('What a ripe crop gives.'),
  needsFlow: z.boolean().default(false).describe('It gains growth only where water runs.'),
  beside: ref('buildables').optional().describe('It gains growth only with this built on one of the eight tiles round it.'),
  regrowsTo: z.number().int().min(1).optional().describe('After a harvest it stands at this many hours of growth; without it the tile is cleared.'),
  rooks: ref('buildables').optional().describe('Rooks take from it while it stands ripe, unless this is built within 5 tiles. Without it they leave the crop alone.'),
  learned: z.string().optional().describe('The flag a character needs to plant it; without it everyone may.'),
});
export type Crop = z.output<typeof CropSchema>;

/** A crop standing on a tile. */
export interface Planted {
  readonly crop: string;
  /** Valley hours grown; past the crop's `hours`, how long it has stood ripe. */
  readonly growth: number;
  /** Hours in a row it has been far out of its range; once ripe, what the rooks took of the yield. */
  readonly wilt: number;
}

/**
 * The crops of one chunk, on the ground module's entity for it, so the
 * engine saves them in the same save as the bags. `planted` has six
 * characters a crop: two for its place in the chunk, one for its kind (its
 * place in `kinds`), two for growth and one for wilt.
 */
export const CropsChunk = defineComponent({
  id: 'crops:chunk',
  schema: z.strictObject({ kinds: z.array(z.string()), planted: z.string() }),
  version: 1,
  persist: true,
  sync: 'none',
});
/**
 * The valley hour the crops have grown to, on the entity of chunk 0: in the
 * same save as the crops, so none gains or loses an hour when the server
 * stops or crashes. `waiting` are the chunks that have still to grow the
 * last `step` hours of it.
 */
export const CropsHour = defineComponent({
  id: 'crops:hour',
  schema: z.strictObject({
    hour: z.number().int().min(0),
    step: z.number().int().min(0),
    waiting: z.array(z.number().int()),
  }),
  version: 1,
  persist: true,
  sync: 'none',
});
export type CropsChunkValue = z.output<typeof CropsChunk.schema>;

export function packCrops(crops: ReadonlyMap<number, Planted>): CropsChunkValue {
  const kinds = [...new Set([...crops.values()].map((c) => c.crop))].sort();
  let planted = '';
  for (const [place, c] of [...crops].sort(([a], [b]) => a - b))
    planted += pack2(place) + DIGITS.charAt(kinds.indexOf(c.crop)) + pack2(c.growth) + DIGITS.charAt(c.wilt);
  return { kinds, planted };
}
export function unpackCrops({ kinds, planted }: CropsChunkValue): Map<number, Planted> {
  const out = new Map<number, Planted>();
  for (let p = 0; p + 6 <= planted.length; p += 6) {
    const crop = kinds[digit(planted, p + 2)];
    if (crop !== undefined)
      out.set(unpack2(planted, p), { crop, growth: unpack2(planted, p + 3), wilt: digit(planted, p + 5) });
  }
  return out;
}

const tile = { x: z.number().int().min(0), y: z.number().int().min(0) };
/** Plants a seed from the bag on the player's tile or one beside it. */
export const PlantIntent = defineIntent({
  name: 'crops:plant',
  schema: z.strictObject({ ...tile, seed: z.string().max(128) }),
});
/** Takes a ripe crop from the player's tile or one beside it. */
export const HarvestIntent = defineIntent({ name: 'crops:harvest', schema: z.strictObject(tile) });

/** All the crops of a chunk near the player: on coming near it, and when they change. */
export const PictureEvent = defineEvent({
  name: 'crops:picture',
  schema: z.strictObject({ chunk: z.number(), kinds: z.array(z.string()), planted: z.string() }),
  broadcast: false,
});

export const cropsModule = defineModule({
  id: 'crops',
  version: '0.1.0',
  dependsOn: ['inventory', 'flags', 'ground', 'water', 'valleyclock'],
  optionalDependsOn: ['building'],
  components: { CropsChunk, CropsHour },
  contentTypes: { crops: CropSchema },
  intents: { PlantIntent, HarvestIntent },
  events: { PictureEvent },
});

/** What other modules and scripts get from ctx.use('crops'). */
export interface CropsApi {
  /** 0 parched, 1 dry, 2 moist, 3 wet, 4 flooded, 5 drowned. */
  wetness(instance: MapInstance, x: number, y: number): number;
  at(instance: MapInstance, x: number, y: number): Planted | undefined;
  /** Asks this too before a character plants or cuts: a code refuses it. */
  rule(check: (instance: MapInstance, entity: EntityId, x: number, y: number) => string | undefined): void;
  /** Runs when a character cut a crop, with what it gave. */
  onHarvest(listener: (instance: MapInstance, entity: EntityId, item: string, count: number) => void): void;
  /** Runs when a crop ripened, or withered away. */
  onTurn(listener: (instance: MapInstance, x: number, y: number, crop: string, turn: 'ripe' | 'dead') => void): void;
  /** Takes away every crop in an area. */
  clear(instance: MapInstance, area: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }): void;
  /** Lets this many valley hours pass for the crops now. */
  passHours(instance: MapInstance, hours: number): void;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    crops: CropsApi;
  }
}
