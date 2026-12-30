import { z } from '@flagstone-engine/schema';
import type { EntityId } from '@flagstone-engine/schema';
import { defineEvent, defineIntent, defineModule, type MapInstance } from '@flagstone-engine/sim';
import type {} from '../ground/shared.ts';
import type {} from '../valleyclock/shared.ts';
import type {} from '../water/shared.ts';

export const STAFF = 'watershed:survey_staff';

const tile = { x: z.number().int().min(0), y: z.number().int().min(0) };
/** Reads the player's tile or one beside it with the survey staff. */
export const ReadIntent = defineIntent({ name: 'survey:read', schema: z.strictObject(tile) });

/** What the staff says of a tile, to the player who read it. */
export const ReadingEvent = defineEvent({
  name: 'survey:reading',
  schema: z.strictObject({
    ...tile,
    height: z.number(),
    /** Spits above (or below, under 0) the original ground. */
    change: z.number(),
    pails: z.number(),
    flow: z.number(),
    /** Who last worked it, and that valley day in words; null when no character did. */
    hand: z.strictObject({ name: z.string(), day: z.string() }).nullable(),
    /** Whose the tile is when no character worked it, such as the miller's leat. */
    known: z.string().optional(),
  }),
  broadcast: false,
});
export type Reading = z.output<typeof ReadingEvent.schema>;

export const surveyModule = defineModule({
  id: 'survey',
  version: '0.1.0',
  dependsOn: ['inventory', 'ground', 'water', 'valleyclock', 'crops', 'tenancy'],
  intents: { ReadIntent },
  events: { ReadingEvent },
});

/** What other modules and scripts get from ctx.use('survey'). */
export interface SurveyApi {
  /** Names tiles that were made before any character came: the staff says it where nobody has worked since. */
  name(known: (instance: MapInstance, x: number, y: number) => string | undefined): void;
  /** Runs when a player has read a tile. */
  onRead(listener: (instance: MapInstance, player: EntityId, x: number, y: number) => void): void;
}
declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    survey: SurveyApi;
  }
}

/** What the player is told. */
export function readingText(r: Reading): string {
  const change = r.change === 0 ? '' : ` (${Math.abs(r.change)} ${r.change > 0 ? 'raised' : 'dug'})`;
  const water = r.pails === 0 ? 'dry' : `${r.pails} ${r.pails === 1 ? 'pail' : 'pails'}, flow ${r.flow}`;
  const hand = r.hand === null ? (r.known ?? 'Nobody has worked it.') : `Last worked by ${r.hand.name}, ${r.hand.day}.`;
  return `Height ${r.height}${change}, ${water}. ${hand}`;
}
