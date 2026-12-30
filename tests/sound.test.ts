import { scenario } from '@flagstone-engine/testkit';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { greatestFlow, musicFor, steady, waterLoop } from '../modules/sound/shared.ts';
import { give, onSlope, slope, sounds } from './support/game.ts';

interface Sound {
  readonly id: string;
  readonly file?: string;
  readonly files?: readonly string[];
}
const DIR = 'content/sounds';
const all = JSON.parse(readFileSync(`${DIR}/sounds.json`, 'utf8')) as Sound[];

test('water is silent, a trickle, a run or a roar by the greatest flow in earshot', () => {
  expect([0, 2, 6, 12].map(waterLoop)).toEqual([null, 'watershed:snd_water_trickle', 'watershed:snd_water_run', 'watershed:snd_water_roar']);
  const flow = (x: number, y: number): number => (x === 16 && y === 10 ? 12 : x === 12 && y === 10 ? 2 : 0);
  expect(greatestFlow(flow, { x: 10, y: 10 }, 6)).toBe(12);
  expect(greatestFlow(flow, { x: 9, y: 10 }, 6)).toBe(2);
  expect(greatestFlow(flow, { x: 40, y: 40 }, 6)).toBe(0);
});

test('a loop changes only when the new one has been chosen three times running', () => {
  const choose = steady('a', 3);
  expect(['b', 'a', 'b', 'b', 'a', 'b', 'b', 'b', 'a'].map(choose)).toEqual(['a', 'a', 'a', 'a', 'a', 'a', 'a', 'b', 'b']);
});

test('the slow tune plays in drizzle, rain and downpour, the other in any other weather', () => {
  const slow = ['clear', 'drizzle', 'rain', 'downpour', 'dry_wind'].filter((w) => musicFor(`watershed:${w}`) === 'watershed:mus_valley_rain');
  expect(slow).toEqual(['drizzle', 'rain', 'downpour']);
  expect(musicFor(null)).toBe('watershed:mus_valley_day');
});

test('every sound has its files, and every sound file is used', () => {
  const named = all.flatMap((s) => s.files ?? [s.file ?? '']);
  for (const file of named) expect(existsSync(`${DIR}/${file}`), file).toBe(true);
  expect([...named].sort()).toEqual(readdirSync(DIR).filter((f) => f.endsWith('.ogg')).sort());
});

scenario('every sound that the code names is in the content, and who cuts a crop hears it alone', async (t) => {
  const code = ['sound/shared.ts', 'sound/server.ts', 'sound/client.ts', 'works/ponds.ts', 'board/valley.ts', 'board/notices.ts'].map((f) => readFileSync(`modules/${f}`, 'utf8')).join('\n');
  const named = new Set([...code.matchAll(/watershed:((?:snd|mus)_\w+)/g)].map((m) => m[1]));
  expect(named.size).toBeGreaterThan(12);
  for (const id of named) expect(all.map((s) => s.id)).toContain(id);

  const world = await t.startGame(await onSlope());
  const [alice, bob] = [await world.bot('alice'), await world.bot('bob')];
  for (const name of ['alice', 'bob']) world.command(`teleport ${name} 30 60`);
  await world.advance({ ticks: 3 });
  give(world, alice, { barley_seed: 1 });
  const at = { x: 30, y: 60 };
  expect(await alice.intent('crops:plant', { ...at, seed: 'watershed:barley_seed' })).toEqual({ ok: true });
  world.server.modules.use('water').setPails(slope(world), 32, 60, 1);
  expect(world.command('crops:hours 72').ok).toBe(true);
  expect(await alice.intent('crops:harvest', at)).toEqual({ ok: true });
  await world.advance({ ticks: 2 });
  expect(sounds(alice)).toEqual(['watershed:snd_harvest_cut']);
  expect(sounds(bob)).toEqual([]);
});
