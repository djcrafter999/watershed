import type { MapInstance } from '@flagstone-engine/sim';
import type {} from '../valleyclock/shared.ts';
import { defineComponent, defineEvent, defineIntent, defineModule } from '@flagstone-engine/sim';
import { type EntityId, ref, z } from '@flagstone-engine/schema';

/** Tiles along a chunk's side: the engine's map chunks (docs/engine-notes.md, Chunk entities). */
export const CHUNK = 32;
/** Heights run from 0 to this many spits. */
export const MAX_HEIGHT = 48;
/** A tile goes at most this far above or below its original height. */
export const MAX_DELTA = 6;

export const SPADE = 'watershed:spade';
export const DITCHING_SPADE = 'watershed:ditching_spade';
export const HAND_BARROW = 'watershed:hand_barrow';
export const WHEELBARROW = 'watershed:wheelbarrow';
export const EARTH = 'watershed:earth';
export const TURF = 'watershed:turf';
export const STONE = 'watershed:stone';

/** Base 64 without characters JSON escapes: one digit per character in packed text. */
export const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
const VALUES = new Map([...DIGITS].map((c, i) => [c, i]));
/** The value of one base 64 digit (0 for anything else). */
export const digit = (text: string, at: number): number => VALUES.get(text.charAt(at)) ?? 0;
/** Two base 64 digits: 0 to 4,095. */
export const pack2 = (n: number): string => DIGITS.charAt(n >> 6) + DIGITS.charAt(n & 63);
/** Three base 64 digits: 0 to 262,143. */
export const pack3 = (n: number): string => DIGITS.charAt((n >> 12) & 63) + pack2(n & 4095);
export const unpack3 = (text: string, at: number): number => digit(text, at) * 4096 + unpack2(text, at + 1);
export const unpack2 = (text: string, at: number): number => digit(text, at) * 64 + digit(text, at + 1);

/** How worked ground looks, by code: 0 is original ground. Codes are saved: never renumber them. */
export const LOOKS = [
  null,
  'watershed:tile_dug',
  'watershed:tile_made',
  'watershed:tile_turfed',
  'watershed:tile_faced',
] as const;
export type Look = (typeof LOOKS)[number];
export const DUG = 1;
export const MADE = 2;
/** Made ground under turf, and under stone. */
export const TURFED = 3;
export const FACED = 4;

const Area = z.strictObject({
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  w: z.number().int().min(1).default(1),
  h: z.number().int().min(1).default(1),
});

/** `content/heightmaps/<name>.json`: the original shape of a map. Written by tools/heightmaps.ts, never sent whole to browsers. */
export const HeightmapSchema = z
  .strictObject({
    width: z.number().int().min(1).describe('Tiles across; the same as the map.'),
    height: z.number().int().min(1).describe('Tiles down; the same as the map.'),
    rows: z
      .array(z.string().regex(/^[0-9A-Za-m]+$/, 'One character per tile, 0-9 A-Z a-m for 0 to 48 spits.'))
      .describe('One string per row, one character per tile: 0-9, A-Z, a-m for 0 to 48 spits.'),
    springs: z
      .array(
        z.strictObject({
          x: z.number().int().min(0),
          y: z.number().int().min(0),
          pails: z.number().int().min(1).max(255).describe('Pails it gives each flow step in clear weather.'),
        }),
      )
      .default([])
      .describe('Where water rises.'),
    outfall: z.array(Area).default([]).describe('Tiles that take away all water that reaches them.'),
    bed: z.array(Area).default([]).describe('The river bed: it has a current toward the outfall, and nobody works it.'),
    becks: z.array(Area).default([]).describe('The becks: they have a current too, and may be worked.'),
    quarry: z.array(Area).default([]).describe('The Quarry Face: digging there gives stone and changes no height.'),
    lesson: z.array(Area).default([]).describe('The Lesson Ground: anyone may work it, at no cost.'),
    water: z
      .array(z.string())
      .default([])
      .describe('The water a new world starts with: one string per 32 by 32 chunk, as the water module packs it. Left out, the map starts dry.'),
  })
  .refine((m) => m.rows.length === m.height && m.rows.every((r) => r.length === m.width), {
    message: 'rows must be `height` strings of `width` characters.',
  });
export type Heightmap = z.output<typeof HeightmapSchema>;
/** What a field is made of: the Lesson Ground and the water it starts with may be left out. */
export type Shape = Omit<Heightmap, 'water' | 'lesson'> & Partial<Pick<Heightmap, 'water' | 'lesson'>>;

export const GroundConfigSchema = z.strictObject({
  digMs: z.number().int().min(50).default(1500).describe('How long one dig with the spade takes.'),
  tipMs: z.number().int().min(50).default(1000).describe('How long tipping one earth takes.'),
  carryBare: z.number().int().min(0).default(2).describe('Most earth carried without a barrow.'),
  ditchingMs: z.number().int().min(50).default(1000).describe('How long it takes with the ditching spade.'),
  carryWheelbarrow: z.number().int().min(0).default(10).describe('Most earth carried with the wheelbarrow.'),
  carryHandBarrow: z.number().int().min(0).default(6).describe('Most earth carried with the hand barrow.'),
  maxWorked: z.number().int().min(0).default(400).describe('Most worked tiles on common land that a character was the last to work.'),
});
export type GroundConfig = z.output<typeof GroundConfigSchema>;

/**
 * One 32 by 32 chunk's worked ground, on an unseen entity of its own, so
 * the engine saves it in the same save as the players' bags. `worked` has
 * four characters per worked tile: two for its place in the chunk, one for
 * its height minus the original plus 6, one for its look.
 */
export const GroundChunk = defineComponent({
  id: 'ground:chunk',
  schema: z.strictObject({ chunk: z.number().int().min(0), worked: z.string() }),
  version: 1,
  persist: true,
  sync: 'none',
});

/**
 * Who last worked each worked tile of the chunk, and when: seven characters
 * a tile, two for its place, two for the character's place in `names` and
 * three for the valley day, counted from 0.
 */
export const GroundHands = defineComponent({
  id: 'ground:hands',
  schema: z.strictObject({ names: z.array(z.string()), hands: z.string() }),
  version: 1,
  persist: true,
  sync: 'none',
});
/** The last character to work a tile, and the valley day, counted from 0. */
export interface Hand {
  readonly name: string;
  readonly day: number;
}

const tile = { x: z.number().int().min(0), y: z.number().int().min(0) };
export const DigIntent = defineIntent({ name: 'ground:dig', schema: z.strictObject(tile) });
export const TipIntent = defineIntent({ name: 'ground:tip', schema: z.strictObject(tile) });

/** Lays turf or stone from the bag on bare made ground. */
export const CoverIntent = defineIntent({
  name: 'ground:cover',
  schema: z.strictObject({ ...tile, with: z.enum(['turf', 'stone']) }),
});
const Work = z.enum(['dig', 'tip', 'turf', 'stone']);
export type Work = z.output<typeof Work>;

/** The chunks near the player changed: the client forgets every other one. Sent before the new chunks' pictures. */
export const NearEvent = defineEvent({
  name: 'ground:near',
  schema: z.strictObject({ chunks: z.array(z.number()) }),
  broadcast: false,
});
/** A chunk near the player: 1,024 height digits, and five characters per worked tile: place, look, and who last worked it (0, or its place in `names` plus 1). */
export const ChunkEvent = defineEvent({
  name: 'ground:chunkSent',
  schema: z.strictObject({ chunk: z.number(), heights: z.string(), looks: z.string(), names: z.array(z.string()) }),
  broadcast: false,
});
/** One tile near the player changed. */
/** What changed a tile: a character's work, running water, or neither (put back by a lesson or a command). */
const How = z.enum(['dig', 'tip', 'cover', 'worn']).nullable();
export type How = z.output<typeof How>;
export const ChangedEvent = defineEvent({
  name: 'ground:changed',
  schema: z.strictObject({ ...tile, height: z.number(), look: z.number(), by: z.string().nullable(), how: How }),
  broadcast: false,
});
/** The player began a piece of work. */
export const WorkingEvent = defineEvent({
  name: 'ground:working',
  schema: z.strictObject({ ...tile, work: Work, ms: z.number() }),
  broadcast: false,
});
/** The work ended: done, or stopped for a reason (`too_far` when the player walked off). */
export const WorkedEvent = defineEvent({
  name: 'ground:worked',
  schema: z.strictObject({ ...tile, work: Work, stopped: z.string().nullable() }),
  broadcast: false,
});

/** A trade or a drop was refused for the earth's sake: the window it was asked in has no words for it. */
export const RefusedEvent = defineEvent({
  name: 'ground:refused',
  schema: z.strictObject({ code: z.string() }),
  broadcast: false,
});

export const groundModule = defineModule({
  id: 'ground',
  version: '0.1.0',
  dependsOn: ['inventory', 'valleyclock'],
  optionalDependsOn: ['trade'],
  configSchema: GroundConfigSchema,
  components: { GroundChunk, GroundHands },
  contentTypes: { heightmaps: HeightmapSchema },
  serverOnlyContent: ['heightmaps'],
  mapProperties: { heightmap: ref('heightmaps', "The map's original heights, springs and outfall.") },
  intents: { DigIntent, TipIntent, CoverIntent },
  events: { NearEvent, ChunkEvent, ChangedEvent, WorkingEvent, WorkedEvent, RefusedEvent },
});

/** The live ground of one map instance. The arrays are the module's own: read them, never write them. */
export interface GroundField {
  readonly width: number;
  readonly height: number;
  /** Chunks across. */
  readonly chunksWide: number;
  readonly chunks: number;
  readonly original: Uint8Array;
  readonly heights: Uint8Array;
  /** Look code by tile (see LOOKS). */
  readonly looks: Uint8Array;
  /** 1 outside every building plot. */
  readonly common: Uint8Array;
  /** 1 on the Quarry Face. */
  readonly quarry: Uint8Array;
  /** 1 on the Lesson Ground. */
  readonly lesson: Uint8Array;
  readonly springs: Heightmap['springs'];
  /** The water it starts with, by chunk; empty for a map that starts dry. */
  readonly water: Heightmap['water'];
  /** Tiles of the outfall, by index. */
  readonly outfall: readonly number[];
  /** 1 on the tiles of the river bed. */
  readonly bed: Uint8Array;
  /** For each tile of the river and the becks the next one downstream, or itself at the end; -1 elsewhere. */
  readonly downstream: Int32Array;
}

export type WorkResult = { readonly ok: true } | { readonly ok: false; readonly code: string };

/** Why this character may not do this work here, or undefined. */
export type WorkRule = (instance: MapInstance, entity: EntityId, work: Work, x: number, y: number) => string | undefined;

/** What other modules and scripts get from ctx.use('ground'). */
export interface GroundApi {
  readonly config: GroundConfig;
  /** The ground of an instance: undefined on a map without a heightmap, and before the first tick. */
  field(instance: MapInstance): GroundField | undefined;
  height(instance: MapInstance, x: number, y: number): number | undefined;
  look(instance: MapInstance, x: number, y: number): Look;
  /** Sets a tile's height within the limits; false if it may not go there. Moves no earth. `by` becomes its last hand; without one that stays. */
  setHeight(instance: MapInstance, x: number, y: number, height: number, by?: string): boolean;
  /** Running water takes a spit off a tile. */
  wear(instance: MapInstance, x: number, y: number): boolean;
  /** Who last worked a worked tile, if a character did. */
  hand(instance: MapInstance, x: number, y: number): Hand | undefined;
  /** Worked tiles on common land that this character was the last to work. */
  workedBy(instance: MapInstance, name: string): number;
  /** Turfs or faces made ground, by look code; false on other ground. Uses up nothing. */
  setLook(instance: MapInstance, x: number, y: number, look: typeof TURFED | typeof FACED, by?: string): boolean;
  /** Asks this too before any work and again when it is done: a code refuses it. */
  rule(check: WorkRule): void;
  /** Runs when a character finished a piece of work. `was` is who worked the tile last before that. */
  onWorked(listener: (instance: MapInstance, entity: EntityId, work: Work, x: number, y: number, was: Hand | undefined) => void): void;
  /** Lets a character begin a piece of work as if its player had asked. `after` runs when it ended, done or not. */
  work(instance: MapInstance, entity: EntityId, work: Work, x: number, y: number, after?: (done: boolean) => void): WorkResult;
  /** The saved entity of a chunk, where other modules keep their own component for it. */
  chunkEntity(instance: MapInstance, chunk: number): EntityId | undefined;
  /** The most earth a character may carry with what is in the bag. */
  carryLimit(entity: EntityId): number;
  /** The players with this chunk among the nine round them. */
  watchers(instance: MapInstance, chunk: number): readonly EntityId[];
  /** Runs when chunks come near a player (all nine on arrival): send what the player needs to draw them. */
  onNear(listener: (instance: MapInstance, player: EntityId, chunks: readonly number[]) => void): void;
}

/** The chunk a tile is in. */
export const chunkOf = (chunksWide: number, x: number, y: number): number =>
  Math.floor(y / CHUNK) * chunksWide + Math.floor(x / CHUNK);
/** The chunks within one chunk of a tile. */
export function chunksRound(width: number, height: number, x: number, y: number): number[] {
  const wide = Math.ceil(width / CHUNK);
  const high = Math.ceil(height / CHUNK);
  const cx = Math.floor(x / CHUNK);
  const cy = Math.floor(y / CHUNK);
  const out: number[] = [];
  for (let j = Math.max(0, cy - 1); j <= Math.min(high - 1, cy + 1); j++)
    for (let i = Math.max(0, cx - 1); i <= Math.min(wide - 1, cx + 1); i++) out.push(j * wide + i);
  return out;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    ground: GroundApi;
  }
}
