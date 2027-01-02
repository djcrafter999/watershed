import { defineClient, type EffectItem } from '@flagstone-engine/client';
import { Bag } from '@flagstone-engine/inventory/shared';
import { Movement, Sprite } from '@flagstone-engine/sim';
import { groundItems, type GroundView } from './draw.ts';
import {
  ChangedEvent,
  CHUNK,
  ChunkEvent,
  CoverIntent,
  DigIntent,
  digit,
  groundModule,
  EARTH,
  NearEvent,
  STONE,
  TipIntent,
  TURF,
  unpack2,
  WorkedEvent,
  RefusedEvent,
  WorkingEvent,
} from './shared.ts';
import { ChunkTiles, placeOf } from './tiles.ts';
import { faceKeys } from './face.ts';
import { type ToolBar, toolBar } from './tools.ts';
import { byHand } from './touch.ts';

/** The ground module's browser API. */
export interface GroundClientApi extends GroundView {
  /** Goes up when any known height or look changes. */
  version(): number;
  /** A key for the tiles where somebody or something stands now: drawings that thin out there are worked out again when it changes. */
  coveredKey(): string;
  /** The tool bar, for modules that add a tool. */
  readonly tools: ToolBar;
  /** Who last worked a tile near the player, if a character did. */
  hand(x: number, y: number): string | undefined;
}
declare module '@flagstone-engine/client' {
  interface ClientModuleApis {
    ground: GroundClientApi;
  }
}

type Tile = { readonly x: number; readonly y: number };
const STOPPED: Readonly<Record<string, string>> = {
  too_far: 'You walked away from the work.',
  no_spade: 'You need a spade to dig. The miller hands them out.',
  too_much_earth: byHand('You can carry no more earth. Press 2 and tip some out.', 'You can carry no more earth. Tap the barrow and tip some out.'),
  works_here: 'A works stands here. Take it up first.',
  barrow_full: 'Tip the earth out of the barrow first.',
  trade_earth: 'You could not carry the earth after this trade.',
  trade_earth_theirs: 'They could not carry the earth after this trade.',
  no_earth: byHand('You have no earth to tip. Press 1 and dig some.', 'You have no earth to tip. Tap the spade and dig some.'),
  too_deep: 'This tile cannot go any deeper.',
  river_bed: "The bed of the Wend is the manor's water. Nobody works it.",
  too_high: 'This tile cannot go any higher.',
  no_turf: 'You have no turf.',
  no_stone: 'You have no stone.',
  not_made: 'Turf and stone go on raised ground only.',
  covered: 'This bank is covered already.',
  quarry: 'Earth does not hold on the Quarry Face.',
  too_many_worked: 'You have too much ground standing worked on common land. Put some of it back first.',
  bag_full: 'Your bag is full.',
  not_yours: 'This is somebody else\'s tenancy.',
  no_lessons: 'Do the miller\'s first two lessons before you dig here. The Lesson Ground is open to all.',
  no_wind: 'You are out of wind. A little comes back every four minutes.',
};
/** What to tell a player whose work was refused or stopped, if anything. */
export const refusal = (code: string): string | undefined => STOPPED[code];

export const ground = defineClient(groundModule, (ctx): GroundClientApi => {
  const tiles = new ChunkTiles<{ heights: Uint8Array; looks: Uint8Array; hands: Map<number, string> }>();
  let covered = new Set<string>();
  let coveredKey = '';

  ctx.onMapEnter((map) => tiles.reset(map.width));
  ctx.on(NearEvent, (e) => tiles.keepOnly(e.chunks));
  ctx.on(ChunkEvent, (e) => {
    const heights = new Uint8Array(CHUNK * CHUNK);
    for (let i = 0; i < heights.length; i++) heights[i] = digit(e.heights, i);
    const looks = new Uint8Array(CHUNK * CHUNK);
    const hands = new Map<number, string>();
    for (let p = 0; p + 5 <= e.looks.length; p += 5) {
      const place = unpack2(e.looks, p);
      looks[place] = digit(e.looks, p + 2);
      const name = e.names[unpack2(e.looks, p + 3) - 1];
      if (name !== undefined) hands.set(place, name);
    }
    tiles.put(e.chunk, { heights, looks, hands });
  });
  ctx.on(ChangedEvent, (e) => {
    const chunk = tiles.at(e.x, e.y);
    if (chunk === undefined) return;
    chunk.heights[placeOf(e.x, e.y)] = e.height;
    chunk.looks[placeOf(e.x, e.y)] = e.look;
    if (e.by === null) chunk.hands.delete(placeOf(e.x, e.y));
    else chunk.hands.set(placeOf(e.x, e.y), e.by);
    tiles.version++;
  });
  ctx.on(WorkingEvent, (e) => ctx.markTiles('ground:work', [e], '#ffe9a0'));
  ctx.on(WorkedEvent, (e) => {
    ctx.markTiles('ground:work', []);
    const why = e.stopped === null ? undefined : refusal(e.stopped);
    if (why !== undefined) tools.say(why);
  });

  ctx.on(RefusedEvent, (e) => {
    const why = refusal(e.code);
    if (why !== undefined) tools.say(why);
  });

  // ENGINE-GAP: https://github.com/djcrafter999/watershed/issues/7. World effects are drawn over sprites. Remove when the engine can draw effects under them.
  const lookForSprites = (): void => {
    const next = new Set<string>();
    for (const e of ctx.entities()) {
      if (e.get(Sprite) === undefined) continue;
      const at = ctx.where(e.id);
      if (at === undefined) continue;
      for (const x of new Set([Math.floor(at.x), Math.ceil(at.x)]))
        // People are half a tile taller than the tile they stand on.
        for (let y = Math.floor(at.y) - (e.get(Movement) === undefined ? 0 : 1); y <= Math.ceil(at.y); y++) next.add(`${x},${y}`);
    }
    covered = next;
    coveredKey = [...next].join(' ');
  };

  const view: GroundView = {
    height: (x, y) => tiles.at(x, y)?.heights[placeOf(x, y)],
    look: (x, y) => tiles.at(x, y)?.looks[placeOf(x, y)] ?? 0,
    covered: (x, y) => covered.has(`${x},${y}`),
  };
  let drawn: { key: string; items: EffectItem[] } = { key: '', items: [] };
  ctx.effect({
    id: 'ground:shade',
    slot: 'world',
    order: -20,
    draw: ({ bounds: b }) => {
      lookForSprites();
      const key = `${tiles.version} ${b.x0} ${b.y0} ${b.x1} ${b.y1} ${coveredKey}`;
      if (key !== drawn.key) drawn = { key, items: groundItems(view, b) };
      return drawn.items;
    },
  });
  const tools = toolBar(ctx, ctx.config, refusal);
  faceKeys(ctx, tools);
  const icon = (animation: string) => ({ sprite: 'watershed:items', animation });
  tools.add({ slot: 1, name: 'Spade', hint: byHand('Click beside you, or F: dig', 'Tap beside you: dig'), icon: icon('spade'), use: (at) => ctx.send(DigIntent, at) });
  /** What the barrow lays: earth always, then turf and stone while there is some in the bag. */
  const loads = [
    { item: EARTH, hint: byHand('Click beside you, or F: tip', 'Tap beside you: tip'), use: (at: Tile) => ctx.send(TipIntent, at) },
    { item: TURF, hint: 'Turfs a raised tile', use: (at: Tile) => ctx.send(CoverIntent, { ...at, with: 'turf' }) },
    { item: STONE, hint: 'Faces a raised tile with stone', use: (at: Tile) => ctx.send(CoverIntent, { ...at, with: 'stone' }) },
  ] as const;
  let loaded: string = EARTH;
  const barrow = () => {
    const id = ctx.self();
    const slots = (id === null ? undefined : ctx.entity(id)?.get(Bag))?.slots ?? [];
    const have = loads.filter((l) => l.item === EARTH || slots.some((s) => s?.item === l.item));
    return { have, now: have.find((l) => l.item === loaded) ?? loads[0] };
  };
  tools.add({
    slot: 2,
    name: 'Barrow',
    icon: icon('hand_barrow'),
    hint: () => {
      const { have, now } = barrow();
      return `${now.hint}${have.length > 1 ? byHand(' (2: next load)', ' (again: next load)') : ''}`;
    },
    // The key again goes to the next load; after the last the tool is put away.
    again: () => {
      const { have, now } = barrow();
      const next = have[have.indexOf(now) + 1];
      loaded = next?.item ?? EARTH;
      return next !== undefined;
    },
    use: (at) => barrow().now.use(at),
  });
  return { ...view, tools, hand: (x, y) => tiles.at(x, y)?.hands.get(placeOf(x, y)), version: () => tiles.version, coveredKey: () => coveredKey };
});
