import type {} from '@flagstone-engine/building/shared';
import type {} from '@flagstone-engine/flags/shared';
import type {} from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/npc/shared';
import { type EntityId, ref, z } from '@flagstone-engine/schema';
import { defineComponent, defineEvent, defineIntent, defineModule, type MapInstance } from '@flagstone-engine/sim';
import type {} from '../away/shared.ts';
import type {} from '../crops/shared.ts';
import type {} from '../ground/shared.ts';
import type {} from '../places/shared.ts';
import type {} from '../tenancy/shared.ts';
import { HOURS_A_DAY, HOURS_A_WATCH } from '../valleyclock/calendar.ts';
import type {} from '../valleyclock/shared.ts';
import { MAX_PAILS } from '../water/shared.ts';

export const WATCHES = HOURS_A_DAY / HOURS_A_WATCH;
/** How many works a character owns, for dialogues. */
export const WORKS_OWNED = 'watershed:works_owned';
/** How many of a character's wheels have gear. */
export const MILLS_BUILT = 'watershed:mills_built';
export const WORKS_SPRITE = 'watershed:works';

export const WorksConfigSchema = z.strictObject({
  perCharacter: z.number().int().min(0).default(12).describe('Most works one character owns.'),
  perMap: z.number().int().min(0).default(600).describe('Most works on one map.'),
  wheelFlow: z.number().min(0).max(16).default(2).describe('Least mean flow over its tile that turns a mill wheel.'),
  herons: z.number().int().min(0).default(20).describe('Most herons at ponds.'),
  houseRange: z.number().int().min(1).max(16).default(12).describe('How many tiles from its wheel a mill house may stand.'),
});
export type WorksConfig = z.output<typeof WorksConfigSchema>;

/** `content/works/<name>.json`: a water structure. */
export const WorksKindSchema = z.strictObject({
  name: z.string().min(1).describe('Shown name.'),
  kit: ref('items', 'The item it is placed from, and taken up as.'),
  on: z.enum(['land', 'bed', 'any']).describe('Where it stands: off the river bed, on it, or both.'),
  raises: z.number().int().min(0).max(12).default(0).describe('Spits it stands above its ground for the water: a sluice while closed, a weir always.'),
  turns: z.string().optional().describe('Its frame while turning. A kind with one is a mill wheel.'),
  keeps: z.enum(['pond', 'eels', 'marks']).optional().describe('What it keeps: the fish of the pond it stands in, the eels it caught, or two marks for the water.'),
  apart: z.number().int().min(0).default(0).describe('Least tiles to the next of its kind.'),
  pails: z.number().int().min(0).default(0).describe('Least water on the tile where it is placed.'),
  animation: z.string().min(1).describe('Its frame in the works sprite.'),
  closed: z.string().optional().describe('Its frame while closed. A kind with one is a gate with a schedule.'),
});
export type WorksKind = z.output<typeof WorksKindSchema>;

/** `content/mill_gear/<name>.json`: what one piece of gear makes of one load. */
export const MillGearSchema = z.strictObject({
  gear: ref('items', 'The gear fitted to a wheel.'),
  load: ref('items', 'What goes in, one at a time.'),
  product: ref('items', 'What comes out, one for each load.'),
});

/** The most power a wheel gives. */
export const MAX_POWER = 48;
/** Seconds one load takes, times the power. */
export const LOAD_WORK = 4800;
/** The most loads, and products, a hopper holds. */
export const HOPPER = 40;
export const MILL_HOUSE = 'watershed:build_mill_house';

/** Pails on a tile that is deep enough for fish, and how many such tiles a pond of fish needs. */
export const DEEP = 16;
export const POND_TILES = 12;
/** The most tiles of a pond that are counted. */
export const POND_LIMIT = 2000;
/** The mean flow an eel trap needs at the day's turn, and the eels it holds. */
export const TRAP_FLOW = 3;
export const TRAP_HOLDS = 6;
export const CARP_FRY = 'watershed:carp_fry';
export const CARP = 'watershed:carp';
export const FISH_NET = 'watershed:fish_net';
export const EEL = 'watershed:eel';
export const HERON = 'watershed:heron';

/** On every works entity. */
export const Works = defineComponent({
  id: 'works:works',
  schema: z.strictObject({
    kind: z.string(),
    /** The owner's character, and its name as others see it. */
    owner: z.string(),
    ownerName: z.string(),
  }),
  version: 1,
  persist: true,
  sync: 'observers',
});
/** On a gate: open or closed in each watch of the day. */
export const Schedule = defineComponent({
  id: 'works:schedule',
  schema: z.strictObject({ open: z.array(z.boolean()).length(WATCHES) }),
  version: 1,
  persist: true,
  sync: 'observers',
});

/** On a wheel that was given gear: the gear, if it still has it, and the hopper. `done` is the work on the next load, up to LOAD_WORK. */
export const Hopper = defineComponent({
  id: 'works:hopper',
  schema: z.strictObject({
    gear: z.string().nullable(),
    /** What is in it, from its first load until loads and products are all out. */
    load: z.string().nullable(),
    loads: z.number().int().min(0).max(HOPPER),
    products: z.number().int().min(0).max(HOPPER),
    done: z.number().int().min(0).max(LOAD_WORK),
  }),
  version: 1,
  persist: true,
  sync: 'observers',
});

/** On a stew stake: its pond when last measured, and the fish in it. */
export const Pond = defineComponent({
  id: 'works:pond',
  schema: z.strictObject({
    /** Still tiles of DEEP pails or more. */
    deep: z.number().int().min(0),
    /** Grown carp, and the fry that a net lets through. */
    carp: z.number().int().min(0),
    fry: z.number().int().min(0),
    /** The valley hour they were last looked at. */
    hour: z.number().int().min(0),
  }),
  version: 1,
  persist: true,
  sync: 'observers',
});
/** On an eel trap. */
export const Trap = defineComponent({
  id: 'works:trap',
  schema: z.strictObject({ eels: z.number().int().min(0).max(TRAP_HOLDS), hour: z.number().int().min(0) }),
  version: 1,
  persist: true,
  sync: 'observers',
});

const mark = z.number().int().min(1).max(MAX_PAILS).nullable();
/** On a staff gauge: its marks in pails, or null for none. */
export const Gauge = defineComponent({
  id: 'works:gauge',
  schema: z.strictObject({ high: mark, low: mark }),
  version: 1,
  persist: true,
  sync: 'observers',
});

/** On the unseen entity of a map's first chunk: what was taken up from fallow tenancies, until its owner comes for it. In the same save as the works and the bags. */
export const Kept = defineComponent({
  id: 'works:kept',
  schema: z.strictObject({ kept: z.array(z.strictObject({ character: z.string(), item: z.string(), count: z.number().int().min(1) })) }),
  version: 1,
  persist: true,
  sync: 'none',
});

/** How a wheel stands, for the player who looks at it. */
/** A sluice near the player opened or closed. */
export const GateEvent = defineEvent({
  name: 'works:gate',
  schema: z.strictObject({ x: z.number(), y: z.number(), open: z.boolean() }),
  broadcast: false,
});
export const WheelEvent = defineEvent({
  name: 'works:wheel',
  schema: z.strictObject({ entity: z.number(), flow: z.number(), drop: z.number(), power: z.number(), house: z.boolean() }),
  broadcast: false,
});

const tile = { x: z.number().int().min(0), y: z.number().int().min(0) };
const entity = z.number().int().positive();
export const PlaceIntent = defineIntent({ name: 'works:place', schema: z.strictObject({ ...tile, kit: z.string() }) });
export const TakeUpIntent = defineIntent({ name: 'works:takeUp', schema: z.strictObject({ entity }) });
export const ScheduleIntent = defineIntent({
  name: 'works:schedule',
  schema: z.strictObject({ entity, open: z.array(z.boolean()).length(WATCHES) }),
});
/** Looks at a works beside the player: settles a mill, and the answer comes as an event. */
export const LookIntent = defineIntent({ name: 'works:look', schema: z.strictObject({ entity }) });
/** Fits gear to a wheel, or takes it off with `gear: null`. */
export const GearIntent = defineIntent({ name: 'works:gear', schema: z.strictObject({ entity, gear: z.string().nullable() }) });
export const LoadIntent = defineIntent({
  name: 'works:load',
  schema: z.strictObject({ entity, load: z.string(), count: z.number().int().min(1).max(HOPPER) }),
});
/** Takes as many products, or loads, out of the hopper as fit in the bag. */
export const UnloadIntent = defineIntent({ name: 'works:unload', schema: z.strictObject({ entity, what: z.enum(['loads', 'products']) }) });
/** Puts carp fry in the pond of a stake. */
export const StockIntent = defineIntent({ name: 'works:stock', schema: z.strictObject({ entity, count: z.number().int().min(1).max(100) }) });
/** Takes one grown carp with the net. */
export const NetIntent = defineIntent({ name: 'works:net', schema: z.strictObject({ entity }) });
export const TakeEelsIntent = defineIntent({ name: 'works:takeEels', schema: z.strictObject({ entity }) });
export const MarksIntent = defineIntent({ name: 'works:marks', schema: z.strictObject({ entity, high: mark, low: mark }) });

export const worksModule = defineModule({
  id: 'works',
  version: '0.1.0',
  dependsOn: ['audio', 'inventory', 'flags', 'npc', 'building', 'ground', 'water', 'crops', 'valleyclock', 'tenancy', 'places', 'away'],
  configSchema: WorksConfigSchema,
  components: { Works, Schedule, Hopper, Pond, Trap, Gauge, Kept },
  contentTypes: { works: WorksKindSchema, mill_gear: MillGearSchema },
  intents: { PlaceIntent, TakeUpIntent, ScheduleIntent, LookIntent, GearIntent, LoadIntent, UnloadIntent, StockIntent, NetIntent, TakeEelsIntent, MarksIntent },
  events: { WheelEvent, GateEvent },
});

export interface WheelState {
  /** Mean pails a flow step over the wheel's tile in the last four steps. */
  readonly flow: number;
  /** Spits from its tile down to the one it empties into. */
  readonly drop: number;
  /** Flow times drop, 0 to MAX_POWER; 0 is standing still. */
  readonly power: number;
}

/** What other modules and scripts get from ctx.use('works'). */
export interface WorksApi {
  readonly config: WorksConfig;
  /** Every works standing on a map. */
  list(instance: MapInstance): readonly { readonly id: EntityId; readonly x: number; readonly y: number; readonly kind: WorksKind }[];
  /** The works on a tile. */
  at(instance: MapInstance, x: number, y: number): EntityId | undefined;
  /** Is this gate open now, by its schedule? Undefined for what is no gate. */
  isOpen(instance: MapInstance, works: EntityId): boolean | undefined;
  /** What was taken up for a character from its fallow tenancy and is not in its bag yet. */
  kept(instance: MapInstance, character: string): readonly { readonly item: string; readonly count: number }[];
  /** The works on this map that a character owns. */
  owned(instance: MapInstance, player: EntityId): readonly EntityId[];
  /** Asks this too before a gate's owner sets its schedule or takes it up: a code refuses it. */
  gateRule(check: (instance: MapInstance, works: EntityId, act: 'schedule' | 'takeUp') => string | undefined): void;
  /** Sets a gate's schedule, whoever asks; false for what is no gate. */
  setSchedule(instance: MapInstance, works: EntityId, open: readonly boolean[]): boolean;
  /** Runs when a mill's work was counted, with what it made. */
  onMilled(listener: (instance: MapInstance, owner: { readonly id: string; readonly name: string }, product: string, count: number) => void): void;
  /** How a wheel turned in the last flow step. */
  wheel(works: EntityId): WheelState | undefined;
}
declare module '@flagstone-engine/sim' {
  interface ModuleApis {
    works: WorksApi;
  }
}
