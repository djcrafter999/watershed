import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { LESSON, MILL, places, PLOT, plots } from '../tools/wend.ts';
import { openGame, startMap } from './support/game.ts';

const NAMES = [
  'Wendhead', 'Cold Beck', 'Alder Beck', "Nan's Beck", 'Stony Beck', 'Lady Beck', 'Sallow Mill',
  'The Lesson Ground', 'The Flats', 'The Crofts', 'The Quarry Face', 'The Outfall',
];

scenario('a new character stands at the door of Sallow Mill', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  expect(alice.mapId()).toBe('watershed:wend_valley');
  expect(alice.self()).toMatchObject(MILL.start);
  // Into the yard and down to the Lesson Ground on foot.
  await alice.moveTo(LESSON.x + 2, LESSON.y + 2);
  expect(alice.self()).toMatchObject({ x: LESSON.x + 2, y: LESSON.y + 2 });
});

scenario('the valley has its twelve named places, clear of every plot', async (t) => {
  const world = await t.startGame(await openGame());
  const valley = startMap(world);
  const api = world.server.modules.use('places');
  expect(api.on(valley).map((p) => p.name).sort()).toEqual([...NAMES].sort());
  for (const p of places()) {
    expect(api.at(valley, p.x, p.y)?.name).toBe(p.name);
    const inPlot = plots().some((q) => p.x >= q.x && p.x < q.x + PLOT.w && p.y >= q.y && p.y < q.y + PLOT.h);
    expect(inPlot, `${p.name} stands in a plot`).toBe(false);
  }
});
