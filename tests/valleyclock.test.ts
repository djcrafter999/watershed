import type { Project } from '@flagstone-engine/schema';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test, vi } from 'vitest';
import { timeAt, type ValleyTime } from '../modules/valleyclock/calendar.ts';
import { rollWeather } from '../modules/valleyclock/roll.ts';
import { SeasonSchema } from '../modules/valleyclock/shared.ts';
import { idOf, onSlope, slope } from './support/game.ts';

const clockOf = (world: TestWorld) => world.server.modules.use('valleyclock');

/** The game with a valley hour of one second, so a year is 672 seconds. */
async function quick(): Promise<Project> {
  const project = await onSlope();
  const modules = project.config.modules.map((m) => {
    const module = (Array.isArray(m) ? m[0] : m) as { def?: { id: string } };
    return module.def?.id === 'valleyclock' ? [module, { hourMs: 1000 }] : m;
  });
  project.config = { ...project.config, modules: modules as typeof project.config.modules };
  return project;
}

scenario('10 minutes make a valley hour', async (t) => {
  const world = await t.startGame(await onSlope());
  const clock = clockOf(world);
  const struck: number[] = [];
  clock.onHour((time) => struck.push(time.hours));
  expect(clock.time()).toEqual({ hours: 0, hour: 0, watch: 1, day: 1, season: 'spring', year: 1 });
  await world.advance({ ticks: 11_999 - world.tick });
  expect(struck).toEqual([]);
  await world.advance({ ticks: 1 });
  expect(struck).toEqual([1]);
  expect(clock.now()).toBe(600_000);
  expect(clock.time().hour).toBe(1);
}, 60_000);

scenario('6 hours make a watch, 24 a day, 7 days a season and 28 a year, and each strikes once', async (t) => {
  const world = await t.startGame(await quick());
  const clock = clockOf(world);
  expect(clock.config.hourMs).toBe(1000);
  const hours: ValleyTime[] = [];
  const watches: ValleyTime[] = [];
  const days: ValleyTime[] = [];
  clock.onHour((time) => hours.push(time));
  clock.onWatch((time) => watches.push(time));
  clock.onDay((time) => days.push(time));
  await world.advance({ seconds: 673 });
  expect(hours.map((h) => h.hours)).toEqual(Array.from({ length: 673 }, (_, n) => n + 1).slice(0, clock.time().hours));
  expect(watches.slice(0, 5).map((w) => [w.hours, w.watch, w.day])).toEqual([[6, 2, 1], [12, 3, 1], [18, 4, 1], [24, 1, 2], [30, 2, 2]]);
  expect(days.map((d) => d.hours)).toEqual(Array.from({ length: 28 }, (_, n) => 24 * (n + 1)));
  expect(days.filter((d) => d.day === 1).map((d) => [d.hours, d.season, d.year])).toEqual([
    [168, 'summer', 1], [336, 'autumn', 1], [504, 'winter', 1], [672, 'spring', 2],
  ]);
}, 60_000);

scenario('after a kill the clock is within 10 seconds of where it stopped, and the hour strikes on time', async (t) => {
  const world = await t.startGame(await onSlope());
  for (const seconds of [3, 9, 14, 25, 41]) {
    await world.advance({ seconds });
    const record = world.storage.kvGet('valleyclock', 'clock');
    const behind = clockOf(world).now() - (typeof record === 'number' ? record : 0);
    expect(behind).toBeGreaterThanOrEqual(0);
    expect(behind).toBeLessThan(10_000);
  }
  world.command('valleyclock:clock 5');
  await world.advance({ seconds: 7 });
  const stopped = clockOf(world).now();
  world.restart();
  const clock = clockOf(world);
  const back = clock.now();
  expect(stopped - back).toBeGreaterThanOrEqual(0);
  expect(stopped - back).toBeLessThan(10_000);
  expect(clock.time().hours).toBe(5);
  const struck: number[] = [];
  clock.onHour((time) => struck.push(time.hours));
  const left = (6 * 600_000 - back) / 50;
  await world.advance({ ticks: left - 1 });
  expect(struck).toEqual([]);
  await world.advance({ ticks: 1 });
  expect(struck).toEqual([6]);
}, 60_000);

scenario('time the server is stopped is not counted', async (t) => {
  const world = await t.startGame(await onSlope());
  await world.advance({ seconds: 20 });
  const before = clockOf(world).now();
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 3 * 86_400_000 });
  try {
    world.restart();
    expect(clockOf(world).now()).toBeLessThanOrEqual(before);
    await world.advance({ seconds: 1 });
    expect(clockOf(world).now()).toBeLessThanOrEqual(before + 1000);
  } finally {
    vi.useRealTimers();
  }
});

scenario('the admin command shows the clock and moves it on, never back, and the crops grow through it', async (t) => {
  const world = await t.startGame(await onSlope());
  const alice = await world.bot('alice');
  world.command('teleport alice 30 60');
  await world.advance({ ticks: 2 });
  world.server.modules.use('inventory').give(idOf(alice), 'watershed:barley_seed', 1);
  expect(await alice.intent('crops:plant', { x: 30, y: 60, seed: 'watershed:barley_seed' })).toEqual({ ok: true });
  // A pit whose water stays, two tiles off: moist ground.
  const { ground, water, crops } = {
    ground: world.server.modules.use('ground'),
    water: world.server.modules.use('water'),
    crops: world.server.modules.use('crops'),
  };
  const map = slope(world);
  ground.setHeight(map, 30, 62, (ground.height(map, 30, 62) ?? 0) - 6);
  water.setPails(map, 30, 62, 40);
  expect(world.command('valleyclock:clock').output).toContain('The valley clock: spring day 1, watch 1, hour 0, year 1. Weather: clear;');
  // Within the first watch, which is clear.
  expect(world.command('valleyclock:clock 5').output).toContain('The valley clock: spring day 1, watch 1, hour 5, year 1.');
  await world.advance({ ticks: 3 });
  expect(crops.at(map, 30, 60)?.growth).toBe(5);
  for (const bad of ['-1', '0', '1.5', 'x', '673']) expect(world.command(`valleyclock:clock ${bad}`).ok).toBe(false);
  await world.advance({ ticks: 3 });
  expect(crops.at(map, 30, 60)?.growth).toBe(5);
  expect(world.command('valleyclock:clock 26').output).toContain('The valley clock: spring day 2, watch 2, hour 7, year 1.');
});

test('the calendar turns at its edges', () => {
  expect(timeAt(23)).toMatchObject({ hour: 23, watch: 4, day: 1 });
  expect(timeAt(167)).toMatchObject({ hour: 23, day: 7, season: 'spring' });
  expect(timeAt(671)).toMatchObject({ day: 7, season: 'winter', year: 1 });
  expect(timeAt(672)).toEqual({ hours: 672, hour: 0, watch: 1, day: 1, season: 'spring', year: 2 });
});

const DRY = 'watershed:dry_wind';
const DOWNPOUR = 'watershed:downpour';
const WET = ['watershed:drizzle', 'watershed:rain', DOWNPOUR];

scenario('400 rolls in summer give no downpour and a dry wind about 3 times in 12', async (t) => {
  const world = await t.startGame(await onSlope());
  const seasons = world.project.content.get('seasons');
  const rolls = (season: string, seed: number): string[] => {
    const table = SeasonSchema.parse(seasons?.get(`watershed:season_${season}`)?.value);
    return Array.from({ length: 400 }, (_, watch) => rollWeather(table, seed, watch));
  };
  const count = (all: string[], ...kinds: string[]) => all.filter((k) => kinds.includes(k)).length;
  for (const seed of [1, 7, 4_000_000_000]) {
    const summer = rolls('summer', seed);
    expect(count(summer, DOWNPOUR)).toBe(0);
    expect(count(summer, DRY)).toBeGreaterThan(70);
    expect(count(summer, DRY)).toBeLessThan(130);
    for (const season of ['spring', 'autumn', 'winter']) {
      expect(count(rolls(season, seed), DRY)).toBe(0);
      expect(count(rolls(season, seed), DOWNPOUR)).toBeGreaterThan(10);
      expect(count(rolls(season, seed), ...WET)).toBeGreaterThan(count(summer, ...WET));
    }
  }
});

scenario('each watch brings the weather forecast a watch earlier, also over a restart, and every map with weather gets it', async (t) => {
  const world = await t.startGame(await onSlope(), { seed: 9 });
  const current = () => world.server.modules.use('weather').current(slope(world).map.id) ?? 'clear';
  await world.advance({ ticks: 1 });
  expect(clockOf(world).forecast().now).toBe('clear');
  const seen = new Set<string>();
  for (let n = 0; n < 60; n++) {
    const { now, next } = clockOf(world).forecast();
    expect(current()).toBe(now);
    seen.add(now);
    if (n % 7 === 3) {
      world.restart();
      await world.advance({ ticks: 1 });
      expect(clockOf(world).forecast()).toEqual({ now, next });
      expect(current()).toBe(now);
    }
    world.command('valleyclock:clock 6');
    await world.advance({ ticks: 1 });
    expect(clockOf(world).forecast().now).toBe(next);
  }
  expect(seen.size).toBe(6);
}, 60_000);

scenario("an admin's weather holds until the watch ends", async (t) => {
  const world = await t.startGame(await onSlope());
  const current = () => world.server.modules.use('weather').current(slope(world).map.id);
  await world.advance({ ticks: 1 });
  expect(world.command(`weather:set ${DOWNPOUR}`).ok).toBe(true);
  world.command('valleyclock:clock 5');
  await world.advance({ seconds: 5 });
  expect(current()).toBe(DOWNPOUR);
  const { next } = clockOf(world).forecast();
  world.command('valleyclock:clock 1');
  await world.advance({ ticks: 1 });
  expect(current() ?? 'clear').toBe(next);
});
