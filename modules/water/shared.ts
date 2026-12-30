import type {} from '../ground/shared.ts';
import type {} from '../valleyclock/shared.ts';
import { DIGITS, digit, pack2, unpack2 } from '../ground/shared.ts';
import { z } from '@flagstone-engine/schema';
import { defineEvent, defineModule, type MapInstance } from '@flagstone-engine/sim';

/** Pails that stand one spit deep on a tile. */
export const PAILS_PER_SPIT = 8;
/** The most pails a tile holds. */
export const MAX_PAILS = 255;
/** The most pails that leave a tile in one flow step. */
export const MAX_FLOW = 16;

export const WaterConfigSchema = z.strictObject({
  stepMs: z.number().int().min(100).default(2000).describe('How long one flow step takes, spread evenly over its ticks.'),
  saveMs: z.number().int().min(1000).default(60_000).describe('Every chunk whose water changed is saved once in this time.'),
});
export type WaterConfig = z.output<typeof WaterConfigSchema>;

/** Pails a weir lets by in each flow step while the river before it holds water. */
export const NOTCH = 2;
/** A tile that water ran over in this many flow steps counts as a running stream. */
export const RUN_STEPS = 4;
/** Flow steps in a row of strong flow that take a spit off made ground. */
export const WEAR_STEPS = 30;
/** Running water comes in pulses, one step strong and the next weak, so wear goes by the mean flow of this many steps. */
export const WEAR_MEAN = 4;
/** The flow that wears bare made ground, and turfed. Stone-faced ground never wears. */
export const WEAR_FLOW = 6;
export const WEAR_FLOW_TURFED = 12;

/** What the weather does to the water. */
export interface Sky {
  /** Multiplies what the springs give, and those of the becks. */
  readonly springs: number;
  readonly becks: number;
  /** Pails a wet tile off the river bed loses in a minute. */
  readonly seepage: number;
}

/** Which way a tile's water last ran: the order flow steps look round in. */
export const DIRECTIONS = [
  { dx: 0, dy: 1 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: -1 },
  { dx: -1, dy: 0 },
] as const;

/** A tile's water as players get it: pails, and flow with its direction. */
export interface TileWater {
  readonly pails: number;
  readonly flow: number;
  readonly dir: number;
}
/** Five characters a tile: two for its place in the chunk, two for pails and still or running, one for flow and direction. */
export function packTile(place: number, pails: number, flow: number, dir: number): string {
  const running = flow > 0 ? 1 : 0;
  return pack2(place) + pack2(pails * 2 + running) + DIGITS.charAt(running === 0 ? 0 : (flow - 1) * 4 + dir);
}
export function unpackTiles(text: string, fn: (place: number, water: TileWater) => void): void {
  for (let p = 0; p + 5 <= text.length; p += 5) {
    const n = unpack2(text, p + 2);
    const f = digit(text, p + 4);
    fn(unpack2(text, p), { pails: n >> 1, flow: (n & 1) === 0 ? 0 : (f >> 2) + 1, dir: f & 3 });
  }
}

/** All the water of chunks that came near the player: `[chunk, packed tiles that hold water or run]`. */
export const PictureEvent = defineEvent({
  name: 'water:picture',
  schema: z.strictObject({ chunks: z.array(z.tuple([z.number(), z.string()])) }),
  broadcast: false,
});
/** The tiles near the player that changed in the last flow step, by chunk. */
export const ChangesEvent = defineEvent({
  name: 'water:changes',
  schema: z.strictObject({ chunks: z.array(z.tuple([z.number(), z.string()])) }),
  broadcast: false,
});

export const waterModule = defineModule({
  id: 'water',
  version: '0.1.0',
  dependsOn: ['ground', 'valleyclock'],
  configSchema: WaterConfigSchema,
  events: { PictureEvent, ChangesEvent },
});

/** What the water of a map comes to. */
export interface WaterTotals {
  readonly wetTiles: number;
  readonly pails: number;
  /** Pails the springs gave, the outfall and edges took, and the ground drank since the server started. */
  readonly given: number;
  readonly taken: number;
  readonly seeped: number;
  readonly steps: number;
}

/** What other modules and scripts get from ctx.use('water'). */
export interface WaterApi {
  readonly config: WaterConfig;
  pails(instance: MapInstance, x: number, y: number): number;
  /** Pails that left the tile in the last flow step, 0 to 16. */
  flow(instance: MapInstance, x: number, y: number): number;
  /** The tile its water last ran to, if it ever ran. */
  to(instance: MapInstance, x: number, y: number): { readonly x: number; readonly y: number } | undefined;
  /** Did water run over the tile in the last RUN_STEPS flow steps, also when it is empty just now? */
  runs(instance: MapInstance, x: number, y: number): boolean;
  /** Pails of every tile, row by row: the module's own array. Read it, never write it. */
  tiles(instance: MapInstance): Uint8Array | undefined;
  /** Puts water on a tile, or takes it off. For tests, scripts and resets: play moves water by itself. */
  setPails(instance: MapInstance, x: number, y: number, pails: number): void;
  /** Puts an area back to the water its map started with. */
  restore(instance: MapInstance, area: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }): void;
  /** Makes a tile stand this many spits above its ground for the water; a weir's `notch` lets NOTCH pails by. Not saved: works say it again after a start. */
  raise(instance: MapInstance, x: number, y: number, spits: number, notch?: boolean): void;
  totals(instance: MapInstance): WaterTotals;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    water: WaterApi;
  }
}
