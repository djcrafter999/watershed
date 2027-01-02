import { readFileSync } from 'node:fs';
import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { type Guide, guideItems, HINTS, hinter, PATIENCE_MS, pointer, type Standing } from '../modules/lessons/guide.ts';
import { BANK, LEVEL } from '../modules/lessons/shared.ts';
import { HOLLOW, MILL, POND } from '../tools/wend.ts';
import { idOf, openGame, startMap } from './support/game.ts';

const NEW: Standing = { done: 0, quest: undefined, busy: false, there: false, tool: null, earth: 0, worked: 0, left: 0, heights: false, home: false, ready: false, landless: false, sowing: false };
const LEARNING: Standing = { ...NEW, quest: LEVEL, busy: true, left: 3 };

test('a new player gets each hint when it matters, and none twice', () => {
  const seen = new Set<string>();
  const next = hinter(seen, () => undefined);
  const steps: Standing[] = [
    NEW,
    LEARNING,
    { ...LEARNING, there: true },
    { ...LEARNING, there: true, tool: 1 },
    { ...LEARNING, there: true, tool: 1, earth: 1, worked: 1, left: 2 },
    { ...LEARNING, there: true, tool: 1, earth: 2, worked: 2, left: 1 },
    { ...LEARNING, there: true, tool: 1, earth: 2, worked: 3, left: 0 },
    { ...LEARNING, there: true, tool: 1, earth: 2, worked: 3, left: 0, heights: true },
    { ...LEARNING, there: true },
    { ...NEW, done: 1, quest: BANK, busy: true, there: true, left: 5 },
    { ...NEW, done: 1, quest: BANK, busy: true, there: true, left: 5, earth: 6 },
    { ...NEW, done: 2, home: true, tool: 3 },
    { ...NEW, done: 2, home: true, tool: 3, heights: true },
    { ...NEW, done: 2, home: true, tool: 3 },
  ];
  expect(steps.map((s, i) => next(s, i * 1000)?.id)).toEqual([
    'talk', 'find', 'spade', 'dig', undefined, 'tip', 'heights', 'fill', undefined, 'earth', 'bank', 'wetness', undefined, undefined,
  ]);
  // The same character on the next day.
  expect(hinter(seen, () => undefined)({ ...LEARNING, there: true }, 0)).toBeUndefined();
});

test('a player who strolls off the Lesson Ground finds the hint again, and a step stays until it is done', () => {
  const next = hinter(new Set(), () => undefined);
  const there: Standing = { ...LEARNING, there: true };
  expect(next(there, 0)?.id).toBe('spade');
  expect(next(there, 3 * PATIENCE_MS)?.id).toBe('spade');
  expect(next(LEARNING, 3 * PATIENCE_MS + 1)?.id).toBe('find');
  expect(next(there, 3 * PATIENCE_MS + 2)?.id).toBe('spade');
});

test('full hands and a put-away spade are told each time, and the end of a lesson sends the player back', () => {
  const next = hinter(new Set(), () => undefined);
  const full: Standing = { ...LEARNING, there: true, tool: 1, earth: 2, worked: 1, left: 2 };
  const tipped: Standing = { ...full, tool: 2, earth: 1 };
  expect([full, tipped, full, tipped].map((s, i) => next(s, i)?.id)).toEqual(['tip', 'again', 'tip', 'again']);
  expect(next({ ...NEW, busy: true, ready: true }, 10)?.id).toBe('back_1');
  const BANKING: Standing = { ...NEW, done: 1, quest: BANK, busy: true, left: 5 };
  const bank = [BANKING, { ...BANKING, there: true }, { ...BANKING, there: true, earth: 6 }, { ...BANKING, there: true, worked: 2, left: 3 }, { ...BANKING, there: true, worked: 5, left: 0 }];
  expect(bank.map((s, i) => next(s, 20 + i)?.id)).toEqual(['find_bank', 'earth', 'bank', 'more', 'rise']);
  expect(next({ ...NEW, done: 1, busy: true, ready: true }, 30)?.id).toBe('back_2');
});

test('lesson three says how to find land and what to do with the seed', () => {
  const next = hinter(new Set(), () => undefined);
  const s: Standing = { ...NEW, done: 2, busy: true };
  const steps = [{ ...s, landless: true }, s, { ...s, sowing: true }, { ...s, sowing: true, home: true, tool: 3 }, { ...s, sowing: true, home: true }];
  expect(steps.map((it, i) => next(it, i)?.id)).toEqual(['land', undefined, 'sow', 'wetness', undefined]);
});

test('a hint that nobody follows goes away', () => {
  const next = hinter(new Set(), () => undefined);
  expect(next(NEW, 0)?.id).toBe('talk');
  expect(next(NEW, PATIENCE_MS)?.id).toBe('talk');
  expect(next(NEW, PATIENCE_MS + 1)).toBeUndefined();
});

test('the marked tile is framed, a tile loses its arrow at its height, and the pointer aims at the place', () => {
  const guide: Guide = { quest: LEVEL, at: { x: 10, y: 10 }, marks: [{ x: 11, y: 10, dig: true, to: 20 }, { x: 10, y: 9, dig: false, to: 22 }] };
  const items = (dug: number, tipped: number) => guideItems(guide, (_x, y) => (y === 10 ? dug : tipped), 0).length;
  expect([items(21, 21), items(20, 21), items(20, 22), items(19, 23)]).toEqual([48, 32, 16, 16]);
  const [shaft] = pointer({ x: 0, y: 0 }, { x: 20, y: 0 }) as { x1: number; x2: number }[];
  expect([shaft?.x1, shaft?.x2]).toEqual([expect.closeTo(2.9), expect.closeTo(1.8)]);
});

scenario('a player is told of the marked tiles of the first two lessons, with the heights that finish them', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  await world.advance({ seconds: 1 });
  const { guides, miller } = alice.events().find((e) => e.name === 'lessons:guide')?.data as { guides: Guide[]; miller: { x: number; y: number } };
  expect(miller).toEqual({ x: MILL.start.x - 1, y: MILL.start.y });
  expect(guides.map((g) => [g.quest, g.at])).toEqual([[LEVEL, HOLLOW], [BANK, POND]]);
  const height = (x: number, y: number): number => world.server.modules.use('ground').height(startMap(world), x, y) ?? 0;
  expect(guides[0]?.marks).toEqual([1, 2, 3].map((dx) => ({ x: HOLLOW.x + dx, y: HOLLOW.y, dig: true, to: height(HOLLOW.x + dx, HOLLOW.y) - 1 })));
  expect(guides[1]?.marks.map((m) => [m.x - POND.x, m.y - POND.y, m.to - height(m.x, m.y)])).toEqual([[0, -1, 2], [-1, 0, 1], [1, 0, 1], [-1, 1, 1], [1, 1, 1]]);
});

scenario('a player who comes back at once, as on a page reload, is told of the marked tiles again', async (t) => {
  const world = await t.startGame(await openGame());
  const before = await world.bot('alice');
  await world.advance({ seconds: 1 });
  const id = idOf(before);
  const guide = before.events().find((e) => e.name === 'lessons:guide')?.data;
  expect(guide).toBeDefined();
  // The character is still in the world, and the new connection takes it over.
  const after = await world.bot('alice');
  await world.advance({ seconds: 1 });
  expect(idOf(after)).toBe(id);
  expect(after.events().find((e) => e.name === 'lessons:guide')?.data).toEqual(guide);
});

/** A key by its name: M, F or 1, "press", or a click. */
const KEYED = /\b(press|click|key|Tab|Space)\b|\b[B-HJ-Z]\b|\b[1-5]\b/i;

test('a hint that names a key or a click says what to tap on a touch screen, and names no key there', () => {
  for (const { id, text, touch } of HINTS) {
    expect(touch !== undefined, id).toBe(/\b(press|click)\b/i.test(text));
    if (touch !== undefined) expect(touch, id).toMatch(/\btap\b/i);
    expect(touch ?? text, id).not.toMatch(KEYED);
  }
});

test('a lesson text that names a key to open or click something says it for a touch screen too', () => {
  const quests = JSON.parse(readFileSync(new URL('../content/quests/quests.json', import.meta.url), 'utf8')) as { stages: { text: string; objectives: { text?: string }[] }[] }[];
  const texts = quests.flatMap((q) => q.stages.flatMap((s) => [s.text, ...s.objectives.map((o) => o.text ?? '')]));
  const keyed = texts.filter((text) => /\bclick\b|\b[EFHMU]\b/.test(text));
  expect(keyed.length).toBeGreaterThan(5);
  for (const text of keyed) expect(text).toMatch(/\btap\b|touch screen|\bor Map\b/);
});
