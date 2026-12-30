import { z } from '@flagstone-engine/schema';
import { defineEvent, defineModule, type MapInstance } from '@flagstone-engine/sim';

/** A named place on a map, as a placed entity of type `place`. */
export const PlaceSchema = z.strictObject({
  name: z.string().min(1).describe('Shown to players who come to it.'),
  radius: z.number().int().min(1).describe('Tiles round its marker that belong to it. Of two places the smaller counts.'),
});
export interface Place {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

/** The place the player is at now; null in between. */
export const AtEvent = defineEvent({
  name: 'places:at',
  schema: z.strictObject({ name: z.string().nullable() }),
  broadcast: false,
});

export const placesModule = defineModule({
  id: 'places',
  version: '0.1.0',
  entityTypes: { place: PlaceSchema },
  events: { AtEvent },
});

/** The place a tile belongs to: the smallest that reaches it. */
export function placeAt(places: readonly Place[], x: number, y: number): Place | undefined {
  let found: Place | undefined;
  for (const p of places)
    if (Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= p.radius && (found === undefined || p.radius < found.radius)) found = p;
  return found;
}

/** What other modules and scripts get from ctx.use('places'). */
export interface PlacesApi {
  /** The named places of a map. */
  on(instance: MapInstance): readonly Place[];
  at(instance: MapInstance, x: number, y: number): Place | undefined;
  /** Where a tile is, for a sentence: "by Nan's Beck, at 120, 88", or "at 120, 88". */
  words(instance: MapInstance, x: number, y: number): string;
}

declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    places: PlacesApi;
  }
}
