import type {} from '@flagstone-engine/chat/shared';
import type {} from '@flagstone-engine/dialogue/shared';
import type {} from '@flagstone-engine/flags/shared';
import type {} from '@flagstone-engine/npc/shared';
import type {} from '@flagstone-engine/quests/shared';
import type {} from '@flagstone-engine/trade/shared';
import { z } from '@flagstone-engine/schema';
import { defineEvent, defineIntent, defineModule } from '@flagstone-engine/sim';
import type {} from '../away/shared.ts';
import type {} from '../crops/shared.ts';
import { DIGITS, digit } from '../ground/shared.ts';
import type {} from '../places/shared.ts';
import type {} from '../survey/shared.ts';
import type {} from '../tenancy/shared.ts';
import type {} from '../valleyclock/shared.ts';
import type {} from '../water/shared.ts';
import { WATCHES } from '../works/shared.ts';

/** Open notices against a character, and whether it holds a live writ, for dialogues. */
export const NOTICE_AGAINST = 'watershed:notice_against';
export const WRIT_HELD = 'watershed:writ_held';

const days = z.number().int().min(1);
export const BoardConfigSchema = z.strictObject({
  keeper: z.string().default('watershed:miller_quern').describe('The NPC the board hangs beside.'),
  boardAt: z.strictObject({ x: z.number().int(), y: z.number().int() }).default({ x: 264, y: 199 }).describe('The tile the board is drawn on.'),
  glassAt: z.strictObject({ x: z.number().int(), y: z.number().int() }).default({ x: 262, y: 199 }).describe('The tile the weather glass is drawn on.'),
  range: z.number().int().min(1).default(4).describe('How near the keeper a player reads and signs the board.'),
  noticeDays: days.default(6).describe('Valley days a notice waits for an answer before it becomes a writ.'),
  writDays: days.default(6).describe('Valley days a writ lasts.'),
  writTiles: z.number().int().min(1).default(24).describe('Tiles a writ lets its holder put back.'),
  reach: z.number().int().min(0).default(6).describe('Tiles round the named one that answer a notice, and that a writ covers.'),
  maxAgainst: z.number().int().min(1).default(3).describe('Most open notices against one character.'),
  signRange: z.number().int().min(1).default(3).describe('How near a sluice both parties stand to sign an agreement or change it.'),
  agreementDays: days.default(28).describe('Valley days an agreement stands.'),
  map: z.string().default('watershed:wend_valley').describe('The map with the mill, whose river and ditches are measured.'),
  mapMs: z.number().int().min(0).default(10_000).describe('Least time between two valley maps for one player.'),
  gauge: z
    .strictObject({ x: z.number().int(), y: z.number().int(), w: z.number().int().min(1), h: z.number().int().min(1) })
    .default({ x: 262, y: 180, w: 10, h: 26 })
    .describe("The box whose river tiles are the mill's own gauge."),
  floodMark: z.number().min(0).default(14).describe('Mean pails on those tiles over a minute that are a flood: about 7 in clear weather, 16 in a long downpour.'),
  floodOver: z.number().min(0).default(10).describe('Mean pails at which a flood is over, and the next may be told.'),
  restDays: days.default(12).describe('Valley days after a writ ran out in which its holder pins no notice against the same character.'),
});
export type BoardConfig = z.output<typeof BoardConfigSchema>;

const WhoSchema = z.strictObject({ id: z.string(), name: z.string() });
export type Who = z.output<typeof WhoSchema>;
const NoticeSchema = z.strictObject({
  id: z.number().int(),
  map: z.string(),
  x: z.number().int(),
  y: z.number().int(),
  by: WhoSchema,
  against: WhoSchema,
  /** The valley hour in which it becomes a writ. */
  until: z.number().int(),
  /** Who has signed it off: a character. */
  signed: z.array(z.string()),
});
export type Notice = z.output<typeof NoticeSchema>;
const WritSchema = z.strictObject({
  map: z.string(),
  x: z.number().int(),
  y: z.number().int(),
  by: WhoSchema,
  against: WhoSchema,
  /** The valley hour in which it runs out. It is kept until its holder may complain of the same character again. */
  until: z.number().int(),
  /** The tiles put back under it, by index. */
  tiles: z.array(z.number().int()),
});
export type Writ = z.output<typeof WritSchema>;
/** All notices and writs, in the store. */
export const NoticesRecord = z.strictObject({ next: z.number().int(), notices: z.array(NoticeSchema), writs: z.array(WritSchema) });

/** A name in the ledger, and its count. */
const EntrySchema = z.strictObject({ name: z.string(), count: z.number().int().min(0) });
export type Entry = z.output<typeof EntrySchema>;
const RecordsSchema = z.strictObject({
  /** Tiles of the longest ditch, and still tiles of the largest pond with a stew stake. */
  ditch: EntrySchema.nullable(),
  pond: EntrySchema.nullable(),
  /** Flour ground and crops cut this season. */
  flour: EntrySchema.nullable(),
  crops: EntrySchema.nullable(),
});
/** The Miller's Ledger, in the store. */
export const LedgerRecord = z.strictObject({
  /** Seasons since the valley began, of the counts below. */
  season: z.number().int().min(0),
  flour: z.record(z.string(), EntrySchema),
  crops: z.record(z.string(), EntrySchema),
  /** What the whole valley brought in this season, by item. */
  harvest: z.record(z.string(), z.number().int()),
  records: RecordsSchema,
  tally: z.strictObject({ year: z.number().int(), text: z.string() }).nullable(),
});

/** The valley's chat channel. */
export const VALLEY = 'board:valley';

/** Tiles along the side of one square of the valley map. */
export const CELL = 4;
/** One square of the map: height band 0 to 4, and water 0 for none or 1 to 4 by depth. */
export const cellCode = (band: number, water: number): string => DIGITS.charAt(band * 5 + water);
export const readCell = (text: string, at: number): { readonly band: number; readonly water: number } => {
  const n = digit(text, at);
  return { band: Math.floor(n / 5), water: n % 5 };
};

const AgreementSchema = z.strictObject({
  map: z.string(),
  /** The tile of its sluice, which cannot be taken up while it stands. */
  x: z.number().int(),
  y: z.number().int(),
  owner: WhoSchema,
  with: WhoSchema,
  /** The valley hour in which it lapses. */
  until: z.number().int(),
});
export type Agreement = z.output<typeof AgreementSchema>;
/** All sluice agreements, in the store. */
export const AgreementsRecord = z.array(AgreementSchema);

const open = z.array(z.boolean()).length(WATCHES);
const tile = { x: z.number().int().min(0), y: z.number().int().min(0) };
/** Pins a notice against the last hand on a worked tile beside the player. */
export const PinIntent = defineIntent({ name: 'board:pin', schema: z.strictObject(tile) });
/** Signs a notice off, at the board. */
export const SignIntent = defineIntent({ name: 'board:sign', schema: z.strictObject({ notice: z.number().int() }) });
/** Takes a tile one spit back toward its original height, under a writ. */
export const RestoreIntent = defineIntent({ name: 'board:restore', schema: z.strictObject(tile) });

/** Offers a schedule for a sluice: a new agreement with the player named, or a change to the one that stands. */
export const OfferIntent = defineIntent({ name: 'board:offer', schema: z.strictObject({ ...tile, to: z.string().max(64), open }) });
/** Agrees to the offer made to the player for a sluice. */
export const AgreeIntent = defineIntent({ name: 'board:agree', schema: z.strictObject({ ...tile, open }) });

/** Asks for the valley map. */
export const MapIntent = defineIntent({ name: 'board:map', schema: z.strictObject({}) });

/** The player reads the board: its panel opens. */
export const OpenedEvent = defineEvent({ name: 'board:opened', schema: z.strictObject({}), broadcast: false });
/** Every open notice and live writ of the player's map. */
export const NoticesEvent = defineEvent({
  name: 'board:notices',
  schema: z.strictObject({
    notices: z.array(
      z.strictObject({ id: z.number(), x: z.number(), y: z.number(), where: z.string(), by: z.string(), against: z.string(), until: z.number(), signed: z.array(z.string()) }),
    ),
    writs: z.array(
      z.strictObject({ x: z.number(), y: z.number(), where: z.string(), by: z.string(), against: z.string(), until: z.number(), left: z.number() }),
    ),
  }),
  broadcast: false,
});

/** Every agreement and open offer of the player's map. */
export const AgreementsEvent = defineEvent({
  name: 'board:agreements',
  schema: z.strictObject({
    agreements: z.array(z.strictObject({ x: z.number(), y: z.number(), where: z.string(), owner: z.string(), with: z.string(), until: z.number() })),
    offers: z.array(z.strictObject({ x: z.number(), y: z.number(), from: z.string(), to: z.string(), open })),
  }),
  broadcast: false,
});

const spot = { x: z.number(), y: z.number() };
/** The valley map: a character a square (readCell), the plots and the named places, in tiles. */
export const MapEvent = defineEvent({
  name: 'board:map',
  schema: z.strictObject({
    width: z.number(),
    height: z.number(),
    cells: z.string(),
    plots: z.array(z.strictObject({ ...spot, w: z.number(), h: z.number(), state: z.enum(['mine', 'held', 'fallow', 'free']) })),
    places: z.array(z.strictObject({ ...spot, name: z.string() })),
  }),
  broadcast: false,
});
export const LedgerEvent = defineEvent({
  name: 'board:ledger',
  schema: z.strictObject({ records: RecordsSchema, tally: z.string().nullable() }),
  broadcast: false,
});

export const boardModule = defineModule({
  id: 'board',
  version: '0.1.0',
  dependsOn: ['audio', 'chat', 'trade', 'flags', 'npc', 'dialogue', 'quests', 'ground', 'water', 'crops', 'valleyclock', 'places', 'away', 'tenancy', 'survey', 'works'],
  configSchema: BoardConfigSchema,
  intents: { PinIntent, SignIntent, RestoreIntent, OfferIntent, AgreeIntent, MapIntent },
  events: { OpenedEvent, NoticesEvent, AgreementsEvent, MapEvent, LedgerEvent },
});

/** What other modules and scripts get from ctx.use('board'). */
export interface BoardApi {
  readonly config: BoardConfig;
  /** The open notices, oldest first. */
  notices(): readonly Notice[];
  /** The writs that have not run out. */
  writs(): readonly Writ[];
  /** The sluice agreements that stand. */
  agreements(): readonly Agreement[];
  /** The records as last worked out, and the last autumn's tally. */
  ledger(): z.output<typeof RecordsSchema> & { readonly tally: string | null };
}
declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    board: BoardApi;
  }
}
