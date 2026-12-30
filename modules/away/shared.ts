import type {} from '../ground/shared.ts';
import type {} from '../valleyclock/shared.ts';
import { z } from '@flagstone-engine/schema';
import { defineEvent, defineIntent, defineModule } from '@flagstone-engine/sim';

export const AwayConfigSchema = z.strictObject({
  forgetDays: z.number().int().min(1).max(3650).default(28).describe('Valley days after which the list of a character who has not come back is dropped.'),
  keep: z.number().int().min(1).max(200).default(40).describe('Entries kept for each character, the newest.'),
});

const EntrySchema = z.strictObject({
  /** The valley hour it happened. */
  hours: z.number().int().min(0),
  text: z.string(),
  /** What it is about, for what is told once a day. */
  key: z.string().optional(),
});
export type AwayEntry = z.output<typeof EntrySchema>;
/** A character's list in the store, oldest first, and how many at its end it has not seen. */
export const AwayRecord = z.strictObject({
  entries: z.array(EntrySchema),
  fresh: z.number().int().min(0),
  /** The valley hour the character was last in the world, or was first told something. Not in lists kept before it was counted. */
  seen: z.number().int().min(0).optional(),
});

/** The player's list, oldest first. `fresh` is how many at its end are new; `live` when they happened just now. */
export const AwayEvent = defineEvent({
  name: 'away:list',
  schema: z.strictObject({ entries: z.array(z.strictObject({ hours: z.number(), text: z.string() })), fresh: z.number(), live: z.boolean() }),
  broadcast: false,
});

/** The player's screen has shown the list. A connection that is gone never says so, and the entries stay new. */
export const SeenIntent = defineIntent({ name: 'away:seen', schema: z.strictObject({}) });

export const awayModule = defineModule({
  id: 'away',
  version: '0.1.0',
  dependsOn: ['ground', 'valleyclock'],
  configSchema: AwayConfigSchema,
  events: { AwayEvent },
  intents: { SeenIntent },
});

/** Whether the list opens by itself: at login, and only with something new on it. */
export const opens = ({ fresh, live }: { readonly fresh: number; readonly live: boolean }): boolean => fresh > 0 && !live;

/** What other modules and scripts get from ctx.use('away'). */
export interface AwayApi {
  /**
   * Tells a character something: at once when it plays, else at its next
   * login. With a `key`, only the first report with that key in a valley
   * day is told. With `replace` it also takes the place of older ones with
   * its key, so what comes often does not push the rest off the list.
   */
  report(characterId: string, text: string, key?: string, options?: { readonly replace?: boolean }): void;
  list(characterId: string): readonly AwayEntry[];
  /** Keeps the lists of characters for whom any rule says so, however long they stay away. */
  keepFor(rule: (characterId: string) => boolean): void;
  /** The character of this name, away or not, once it has been in the valley. */
  characterOf(name: string): string | undefined;
}
declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    away: AwayApi;
  }
}
