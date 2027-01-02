import type { EffectItem } from '@flagstone-engine/client';
import { BANK, LEVEL } from './shared.ts';

type At = { readonly x: number; readonly y: number };
export interface Mark extends At {
  readonly dig: boolean;
  /** The height the tile has to come to. */
  readonly to: number;
}
export interface Guide {
  readonly quest: string;
  readonly at: At;
  readonly marks: readonly Mark[];
}

/** What the hints go by: how it stands with the player now. */
export interface Standing {
  /** Lessons finished. */
  readonly done: number;
  /** The lesson being learned, while something of it is still to do. */
  readonly quest: string | undefined;
  /** Any quest is under way, also one that waits only for the miller. */
  readonly busy: boolean;
  /** Near enough to the lesson's marks to work on them. */
  readonly there: boolean;
  readonly tool: number | null;
  readonly earth: number;
  /** Marked tiles that have come to their height. */
  readonly worked: number;
  /** Marked tiles that have not. */
  readonly left: number;
  /** The survey overlay is on. */
  readonly heights: boolean;
  /** On the player's own tenancy. */
  readonly home: boolean;
  /** All a lesson asked for is done, and only the miller has to hear of it. */
  readonly ready: boolean;
  /** In lesson three, without a tenancy yet. */
  readonly landless: boolean;
  /** In lesson three, with Idony's seed still to plant. */
  readonly sowing: boolean;
}
export interface Hint {
  readonly id: string;
  readonly text: string;
  /** The same for a touch screen, where the text names a key or a click. */
  readonly touch?: string;
  /** `once`: gone for good after a while, followed or not. `step`: stays until it is followed. `every`: a step that comes back when it matters again. */
  readonly stays: 'once' | 'step' | 'every';
  /** Shown while this holds. */
  when(s: Standing): boolean;
}

/** Earth a character carries with bare hands: then something has to be tipped. */
const HANDS = 2;
/** Earth the bank of lesson two takes: a full hand barrow. */
const BANK_EARTH = 6;
const SPADE = 1;
const SEED = 3;

/** Lessons whose end has a hint of its own: the first two are learned close by, with an arrow back. */
const ENDS = ['Done. Go back to the miller for the next lesson: follow the blue arrow.', 'It holds. Go back to the miller: follow the blue arrow.', 'Four crops where they like it. Go and tell the miller.', 'Your sluice keeps its hours. Go and tell the miller.'];

/** In the order they come up; the first that holds is shown. */
export const HINTS: readonly Hint[] = [
  { id: 'talk', stays: 'once', text: 'The miller has work and a spade for you. Click the miller, by the mill, or press E beside the miller to talk.', touch: 'The miller has work and a spade for you. Tap the miller, by the mill, to talk.', when: (s) => s.done === 0 && !s.busy },
  ...ENDS.map((text, done): Hint => ({ id: `back_${done + 1}`, stays: 'step', text, when: (s) => s.ready && s.done === done })),
  { id: 'find', stays: 'step', text: 'Follow the blue arrow to the Lesson Ground, south of the mill.', when: (s) => s.quest === LEVEL && !s.there },
  { id: 'spade', stays: 'step', text: 'Press 1 for the spade.', touch: 'Tap the spade on the tool bar.', when: (s) => s.quest === LEVEL && s.there && s.tool !== SPADE && s.worked === 0 },
  { id: 'dig', stays: 'step', text: 'Stand beside a tile with an arrow down and click it to dig, or face it and press F. R turns you.', touch: 'Stand beside a tile with an arrow down and tap it to dig.', when: (s) => s.quest === LEVEL && s.there && s.tool === SPADE && s.worked === 0 },
  { id: 'tip', stays: 'every', text: 'Your hands are full. Press 2 for the barrow and click a tile without a mark, or face it and press F, to tip the earth there.', touch: 'Your hands are full. Tap the barrow, then a tile without a mark beside you, to tip the earth there.', when: (s) => s.quest === LEVEL && s.there && s.earth >= HANDS && s.left > 0 },
  { id: 'again', stays: 'every', text: 'Press 1 for the spade again, and dig the tiles that still have an arrow.', touch: 'Tap the spade again, and dig the tiles that still have an arrow.', when: (s) => s.quest === LEVEL && s.there && s.tool !== SPADE && s.earth < HANDS && s.worked > 0 && s.left > 0 },
  { id: 'heights', stays: 'once', text: 'Press H to see how high every tile stands. Water runs to the lower number.', touch: 'Tap Heights to see how high every tile stands. Water runs to the lower number.', when: (s) => s.quest === LEVEL && s.there && s.left === 0 && !s.heights },
  { id: 'fill', stays: 'step', text: 'Now wait. The water takes a minute to run down the ditch and fill the hollow.', when: (s) => s.quest === LEVEL && s.there && s.left === 0 },
  { id: 'find_bank', stays: 'step', text: 'Follow the blue arrow back to the Lesson Ground, to the brook this time.', when: (s) => s.quest === BANK && !s.there && s.worked === 0 },
  { id: 'earth', stays: 'step', text: 'A bank is made of earth. Dig six from tiles of the Lesson Ground that have no mark.', when: (s) => s.quest === BANK && s.there && s.earth < BANK_EARTH && s.worked === 0 },
  { id: 'more', stays: 'every', text: 'You are out of earth. Press 1 and dig some more from a tile without a mark.', touch: 'You are out of earth. Tap the spade and dig some more from a tile without a mark.', when: (s) => s.quest === BANK && s.there && s.earth === 0 && s.left > 0 },
  { id: 'bank', stays: 'every', text: 'Press 2 for the barrow and click the tiles with an arrow up, or face them and press F. The one in the brook takes two.', touch: 'Tap the barrow, then the tiles with an arrow up. The one in the brook takes two.', when: (s) => s.quest === BANK && s.there && s.earth > 0 && s.left > 0 },
  { id: 'rise', stays: 'step', text: 'Now wait. The brook takes a minute or two to rise behind your bank.', when: (s) => s.quest === BANK && s.there && s.left === 0 },
  { id: 'land', stays: 'step', text: 'Press M for the valley map: the empty squares are free plots. Walk onto one, press U and choose Claim (Tab, then Space).', touch: 'Tap Map for the valley map: the empty squares are free plots. Walk onto one, tap Build and choose Claim.', when: (s) => s.landless },
  { id: 'sow', stays: 'step', text: 'Idony gave you barley and turnip seed. Go to your plot, with the thick yellow edge on the map (M), press 3, and click a tile or face it and press F to plant. 3 again takes the next seed.', touch: 'Idony gave you barley and turnip seed. Go to your plot, with the thick yellow edge on the map, tap Seed, and tap a tile to plant. Tap Seed again for the next seed.', when: (s) => s.sowing && !(s.home && s.tool === SEED) },
  { id: 'wetness', stays: 'once', text: 'Press H with a seed chosen: the crop grows only on green land, with a tick. On yellow it waits, on red, with a cross, it dies. Water near a tile makes it wetter.', touch: 'Tap Heights with a seed chosen: the crop grows only on green land, with a tick. On yellow it waits, on red, with a cross, it dies. Water near a tile makes it wetter.', when: (s) => s.home && s.tool === SEED && !s.heights },
];

/** How long a hint of the kind `once` stays when the player does nothing about it. */
export const PATIENCE_MS = 90_000;

/** Goes through the hints. `seen` holds those that are over; the caller keeps it. */
export function hinter(seen: Set<string>, over: () => void): (s: Standing, nowMs: number) => Hint | undefined {
  let now: { readonly hint: Hint; readonly since: number; readonly quest: string | undefined; readonly there: boolean } | undefined;
  return (s, nowMs) => {
    if (now !== undefined && (!now.hint.when(s) || (now.hint.stays === 'once' && nowMs - now.since > PATIENCE_MS))) {
      // Who only strolled off the Lesson Ground has not followed the hint: it waits for them there.
      const strolled = now.there && !s.there && s.quest !== undefined && s.quest === now.quest;
      if (now.hint.stays !== 'every' && !strolled) {
        seen.add(now.hint.id);
        over();
      }
      now = undefined;
    }
    if (now === undefined) {
      const hint = HINTS.find((h) => !seen.has(h.id) && h.when(s));
      if (hint !== undefined) now = { hint, since: nowMs, quest: s.quest, there: s.there };
    }
    return now?.hint;
  };
}

const BLUE = 0x2f7dff;
const DIG = 0xffd35c;
const PALE = 0xfff6dc;
const DARK = 0x1d1719;
/** Rows of an arrow pointing down, in sixteenths of a tile: from, to. */
const ARROW = [[6, 10], [6, 10], [6, 10], [3, 13], [4, 12], [5, 11], [6, 10], [7, 9]] as const;

export const finished = (m: Mark, height: number | undefined): boolean => height !== undefined && (m.dig ? height <= m.to : height >= m.to);

/** The marked tile in a frame, and an arrow down or up on each tile that has still to be dug or tipped on. They pulse with the seconds; with null they hold still. */
export function guideItems(guide: Guide, height: (x: number, y: number) => number | undefined, seconds: number | null): EffectItem[] {
  const items: EffectItem[] = [];
  const box = (x: number, y: number, w: number, h: number, color: number, alpha = 1): void => {
    items.push({ kind: 'rect', x, y, w, h, color, alpha });
  };
  const { x, y } = guide.at;
  const swing = seconds === null ? 1 : Math.sin(seconds * 3);
  const pulse = 0.65 + 0.35 * swing;
  // Corners, dark behind pale, so that they show on grass and on water.
  for (const [w, color, alpha] of [[3 / 16, DARK, 0.7], [2 / 16, PALE, pulse]] as const)
    for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + 1, y, -1, 1], [x, y + 1, 1, -1], [x + 1, y + 1, -1, -1]] as const) {
      const long = 6 / 16;
      box(sx > 0 ? cx : cx - long, sy > 0 ? cy : cy - w, long, w, color, alpha);
      box(sx > 0 ? cx : cx - w, sy > 0 ? cy : cy - long, w, long, color, alpha);
    }
  const lift = Math.round(swing + 1) / 16;
  for (const m of guide.marks) {
    if (finished(m, height(m.x, m.y))) continue;
    for (const dark of [true, false])
      ARROW.forEach(([from, to], i) => {
        const row = m.dig ? 4 + i : 11 - i;
        const top = m.y + row / 16 + (m.dig ? lift : -lift);
        const grow = dark ? 1 / 16 : 0;
        box(m.x + from / 16 - grow, top - grow, (to - from) / 16 + 2 * grow, 1 / 16 + 2 * grow, dark ? DARK : DIG);
      });
  }
  return items;
}

/** An arrow beside the player, two tiles off, pointing to a place out of sight. */
export function pointer(me: At, to: At): EffectItem[] {
  const far = Math.hypot(to.x - me.x, to.y - me.y);
  const [ux, uy] = [(to.x - me.x) / far, (to.y - me.y) / far];
  const [tx, ty] = [me.x + 0.5 + ux * 2.4, me.y + 0.5 + uy * 2.4];
  const line = (back: number, side: number, width: number, color: number): EffectItem => ({
    kind: 'line',
    x1: tx,
    y1: ty,
    x2: tx - ux * back - uy * side,
    y2: ty - uy * back + ux * side,
    color,
    width,
  });
  return ([[0.26, DARK], [0.14, BLUE]] as const).flatMap(([w, color]) => [line(1.1, 0, w, color), line(0.45, 0.4, w, color), line(0.45, -0.4, w, color)]);
}
