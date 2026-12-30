import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { inWeather } from '../modules/crops/grow.ts';
import { Field } from '../modules/ground/field.ts';
import { DIGITS, FACED, MADE, TURFED } from '../modules/ground/shared.ts';
import { Water } from '../modules/water/flow.ts';
import { WEAR_MEAN, WEAR_STEPS } from '../modules/water/shared.ts';
import { type Beck, BECKS, beckColumn, riverRow, wendValley } from '../tools/wend.ts';
import { onSlope, openGame, slope } from './support/game.ts';

const parts = (world: TestWorld) => ({
  map: slope(world),
  ground: world.server.modules.use('ground'),
  water: world.server.modules.use('water'),
  crops: world.server.modules.use('crops'),
  clock: world.server.modules.use('valleyclock'),
});
const sky = (world: TestWorld, kind: string): void => {
  expect(world.command(`weather:set ${kind === 'clear' ? kind : `watershed:${kind}`}`).ok).toBe(true);
};

scenario('the weather multiplies the springs of the river and the becks; mist changes nothing', async (t) => {
  const world = await t.startGame(await onSlope());
  await world.advance({ ticks: 1 });
  const { clock, map } = parts(world);
  // Without the Lesson Ground's spring (1 pail), which shares its part-pails with the river's.
  const whole = wendValley();
  const valley = { ...whole, springs: whole.springs.filter((s) => s.pails > 1) };
  const small = new Field(valley);
  /** Pails the Wend's spring and one beck's give in each of 5 steps, with the ground dry each time. */
  const given = (kind: string) => {
    sky(world, kind);
    const water = new Water(small);
    water.sky = { ...clock.effects(map), seepage: 0 };
    const river: number[] = [];
    let beck = 0;
    for (let n = 0; n < 5; n++) {
      water.pails.fill(0);
      water.part(0, water.pails.length);
      const at = (s: { x: number; y: number }) => water.pails[s.y * 512 + s.x] ?? 0;
      river.push(valley.springs.filter((s) => s.x === 3).reduce((sum, s) => sum + at(s), 0));
      beck += valley.springs.filter((s) => s.x !== 3).reduce((sum, s) => sum + at(s), 0);
    }
    return { river, beck };
  };
  expect(given('clear')).toEqual({ river: [24, 24, 24, 24, 24], beck: 100 });
  expect(given('mist')).toEqual(given('clear'));
  expect(given('drizzle')).toEqual({ river: [30, 30, 30, 30, 30], beck: 125 });
  expect(given('rain')).toEqual({ river: [48, 48, 48, 48, 48], beck: 200 });
  expect(given('downpour')).toEqual({ river: [72, 72, 72, 72, 72], beck: 5 * 5 * 16 });
  const dry = given('dry_wind');
  expect(dry.river.reduce((a, b) => a + b)).toBe(48);
  expect(dry.beck).toBe(40);
});

scenario('a downpour set by an admin makes the spring give three times as much from the next step', async (t) => {
  const world = await t.startGame(await onSlope());
  await world.advance({ ticks: 40 });
  const { water, map } = parts(world);
  expect(water.totals(map).given).toBe(8);
  sky(world, 'downpour');
  await world.advance({ ticks: 40 });
  expect(water.totals(map).given).toBe(8 + 24);
  sky(world, 'mist');
  await world.advance({ ticks: 40 });
  expect(water.totals(map).given).toBe(8 + 24 + 8);
});

test('rain wets wetness 0 to 2 by one, and a dry wind dries 1 to 3 by one', () => {
  const all = (wetter: boolean, drier: boolean) => [0, 1, 2, 3, 4, 5].map((w) => inWeather(w, { wetter, drier }));
  expect(all(false, false)).toEqual([0, 1, 2, 3, 4, 5]);
  expect(all(true, false)).toEqual([1, 2, 3, 3, 4, 5]);
  expect(all(false, true)).toEqual([0, 0, 1, 2, 4, 5]);
});

scenario('the soil stays wetter for 2 valley hours after rain, also over a restart', async (t) => {
  const world = await t.startGame(await onSlope());
  await world.advance({ ticks: 1 });
  const wetness = () => parts(world).crops.wetness(slope(world), 30, 60);
  expect(wetness()).toBe(0);
  sky(world, 'mist');
  expect(wetness()).toBe(0);
  sky(world, 'drizzle');
  await world.advance({ seconds: 11 });
  expect(wetness()).toBe(1);
  sky(world, 'clear');
  await world.advance({ ticks: 1 });
  expect(wetness()).toBe(1);
  world.command('valleyclock:clock 1');
  await world.advance({ seconds: 1 });
  world.restart();
  await world.advance({ ticks: 1 });
  expect(wetness()).toBe(1);
  world.command('valleyclock:clock 1');
  await world.advance({ ticks: 1 });
  expect(wetness()).toBe(0);
});

/** A field inside walls no water climbs, with a stream bed along row 2 when asked. */
function walled(size: number, height: (x: number, y: number) => number, bed = false): Field {
  const edge = (v: number) => v === 0 || v === size - 1;
  const rows = Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => DIGITS.charAt(edge(x) || edge(y) ? 48 : height(x, y))).join(''),
  );
  return new Field({ width: size, height: size, rows, springs: [], outfall: [], bed: bed ? [{ x: 1, y: 1, w: 10, h: 10 }] : [], becks: [], quarry: [] });
}

test('a cut-off pond of 100 tiles loses 100 pails a minute, 200 in a dry wind, and the river bed none', () => {
  for (const [seepage, bed, lost] of [[1, false, 100], [2, false, 200], [2, true, 0]] as const) {
    const pond = new Water(walled(12, () => 10, bed));
    pond.sky = { springs: 1, becks: 1, seepage };
    for (let y = 1; y < 11; y++) for (let x = 1; x < 11; x++) pond.set(y * 12 + x, 20);
    let most = 0;
    for (let step = 0; step < 30; step++) {
      const before = pond.totals().seeped;
      pond.step();
      most = Math.max(most, pond.totals().seeped - before);
    }
    expect(pond.totals()).toMatchObject({ pails: 2000 - lost, seeped: lost });
    expect(most).toBeLessThanOrEqual(lost / 10); // spread over the minute
  }
});

/** A walled chute one tile wide with a dam in it; `flow` pails are held to cross the dam each step. */
function chute(look: number, spits: number) {
  const field = walled(9, (x, y) => (x === 4 ? 30 - (y > 4 ? 20 : 0) : 48));
  const dam = 4 * 9 + 4;
  field.set(dam, 30 + spits);
  field.looks[dam] = look;
  const water = new Water(field);
  return {
    field,
    dam,
    /** Runs steps with this flow over the dam, wearing it as the server does. */
    run: (steps: number, flow: number) => {
      for (let n = 0; n < steps; n++) {
        // Twice the flow on the dam: half of it goes down the drop, at most 16.
        water.pails.fill(0);
        water.set(dam, flow);
        water.step();
        expect(water.flow[dam]).toBe(flow);
        for (const i of water.takeWorn()) field.set(i, (field.heights[i] ?? 0) - 1);
      }
      return (field.heights[dam] ?? 0) - 30;
    },
  };
}

// The mean of 4 steps is strong from the fourth on.
const FIRST = WEAR_STEPS + WEAR_MEAN - 1;
test('bare made ground loses a spit after 30 steps at flow 6, down to the original ground and no further', () => {
  const { run } = chute(MADE, 3);
  expect(run(FIRST - 1, 6)).toBe(3);
  expect(run(1, 6)).toBe(2);
  expect(run(WEAR_STEPS, 16)).toBe(1);
  expect(run(WEAR_STEPS, 6)).toBe(0);
  expect(run(WEAR_STEPS * 3, 16)).toBe(0);
});
test('water that comes in pulses wears by its mean flow', () => {
  const wearing = chute(MADE, 1);
  const holding = chute(MADE, 1);
  for (let n = 0; n < FIRST; n++) {
    wearing.run(1, n % 2 === 0 ? 12 : 0);
    holding.run(1, n % 2 === 0 ? 11 : 0);
  }
  expect(wearing.run(1, 12)).toBe(0);
  expect(holding.run(100, 5)).toBe(1);
});
test('a step that takes the flow under the threshold starts the count again', () => {
  const { run } = chute(MADE, 3);
  run(FIRST - 1, 6);
  run(1, 5); // the mean is under 6 until it is 4 steps back
  expect(run(FIRST - 1, 6)).toBe(3);
  expect(run(1, 6)).toBe(2);
});
test('turf holds at flow 6 and 11 and wears at 12; stone holds at 16', () => {
  const turf = chute(TURFED, 2);
  expect(turf.run(100, 6)).toBe(2);
  expect(turf.run(100, 11)).toBe(2);
  expect(turf.run(FIRST, 12)).toBe(1);
  expect(turf.field.looks[turf.dam]).toBe(MADE); // the turf is gone with it
  expect(chute(FACED, 2).run(200, 16)).toBe(2);
});

scenario("in a downpour a bare dam across Nan's Beck is overtopped and washed away; turfed or in clear weather it stands", async (t) => {
  const world = await t.startGame(await openGame());
  await world.advance({ ticks: 1 });
  const { ground, map } = parts(world);
  const nan = BECKS[2] as Beck;
  // Three spits of made earth across the beck, 45 tiles up it. Near its mouth less water comes, and so high a dam can stand.
  const [x, y] = [beckColumn(nan, 45), riverRow(nan.x) + nan.side * 45];
  const base = ground.height(map, x, y) ?? 0;
  const dam = () => (ground.height(map, x, y) ?? 0) - base;
  const minutes = async (n: number) => world.advance({ seconds: n * 60 });
  ground.setHeight(map, x, y, base + 3);
  await minutes(20);
  expect(dam()).toBe(3);
  sky(world, 'downpour');
  await minutes(15);
  expect(dam()).toBe(0);
  expect(ground.look(map, x, y)).toBeNull();
  ground.setHeight(map, x, y, base + 3);
  expect(ground.setLook(map, x, y, TURFED)).toBe(true);
  await minutes(15);
  expect(dam()).toBe(3);
}, 120_000);
