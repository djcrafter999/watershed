import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Built } from '@flagstone-engine/building/shared';
import type { Bot } from '@flagstone-engine/bots';
import type { Project } from '@flagstone-engine/schema';
import { openProject, SqliteStorage } from '@flagstone-engine/server';
import { type MapInstance, Position, Sprite } from '@flagstone-engine/sim';
import { startGame, type TestWorld } from '@flagstone-engine/testkit';
import { CropsChunk, packCrops } from '../modules/crops/shared.ts';
import { CHUNK, DIGITS, GroundChunk, MADE, MAX_DELTA, pack2 } from '../modules/ground/shared.ts';
import { addValley, fillRiver, HEIGHT, riverRow, WIDTH } from './valley.ts';

/**
 * The load figures of docs/engine-notes.md, on the crude full-size valley
 * with 60 players beside the river. From the game's folder:
 *   taskset -c 0,1 node tools/load.ts [flow] [full]
 * `flow`: ticks with and without water. `full`: saves, a boot, traffic and
 * the slowest ticks with a full valley's built things, once with every tile worked and planted
 * and once with a quarter of them.
 */

const PLAYERS = 60;
const SECOND = 20;

async function valley(water: boolean): Promise<Project> {
  const { project } = await openProject('.');
  if (project === null) throw new Error('The game does not open: run npx flagstone validate.');
  addValley(project);
  if (!water)
    project.config = { ...project.config, modules: project.config.modules.filter((m) => !['water', 'crops'].includes(idOf(m))) };
  return project;
}
const idOf = (m: Project['config']['modules'][number]): string => {
  const module = (Array.isArray(m) ? m[0] : m) as { shared?: { id: string }; id?: string };
  return module.id ?? module.shared?.id ?? '';
};
const instanceOf = (world: TestWorld): MapInstance => {
  const i = world.instance();
  if (i === undefined) throw new Error('The valley is not running.');
  return i;
};
const ms = (n: number): string => `${n.toFixed(2)} ms`;
const at = (times: readonly number[], share: number): number =>
  [...times].sort((a, b) => a - b)[Math.min(times.length - 1, Math.floor(times.length * share))] ?? 0;
const line = (name: string, times: readonly number[]): void =>
  console.log(`${name}: p50 ${ms(at(times, 0.5))}, p95 ${ms(at(times, 0.95))}, p99 ${ms(at(times, 0.99))}, slowest ${ms(at(times, 1))} (${times.length})`);
const timed = (fn: () => unknown): number => {
  const from = performance.now();
  fn();
  return performance.now() - from;
};

/** Every tick's time, and which ticks saved, from here on. */
function watchTicks(world: TestWorld): { ticks: number[]; saving: number[] } {
  const { server } = world;
  const seen = { ticks: [] as number[], saving: [] as number[] };
  let saved = false;
  const save = server.storage.save.bind(server.storage);
  server.storage.save = (batch, now) => {
    saved = true;
    save(batch, now);
  };
  const tick = server.tick.bind(server);
  server.tick = () => {
    saved = false;
    let result: ReturnType<typeof tick> | undefined;
    const took = timed(() => (result = tick()));
    seen.ticks.push(took);
    if (saved) seen.saving.push(took);
    return result as ReturnType<typeof tick>;
  };
  return seen;
}

/** Players spread along the south bank, each with tools and earth. */
async function people(world: TestWorld): Promise<Bot[]> {
  const bots: Bot[] = [];
  const inventory = world.server.modules.use('inventory');
  for (let n = 0; n < PLAYERS; n++) {
    const bot = await world.bot(`load${n}`, { history: 50 });
    const x = 6 + n * 8;
    world.command(`teleport load${n} ${x} ${riverRow(x) + 21}`);
    for (const [item, count] of [['spade', 1], ['hand_barrow', 1], ['earth', 3]] as const)
      inventory.give(bot.self().id as never, `watershed:${item}`, count);
    bots.push(bot);
  }
  return bots;
}
/** All players dig and tip round them for some seconds, a new work every 2 seconds. */
async function busy(world: TestWorld, bots: readonly Bot[], seconds: number): Promise<void> {
  for (let tick = 0; tick < seconds * SECOND; tick++) {
    for (const [n, bot] of bots.entries())
      if ((tick + n) % (2 * SECOND) === 0) {
        const { x, y } = bot.self();
        const round = Math.floor(tick / (2 * SECOND));
        const work = round % 2 === 0 ? 'ground:dig' : 'ground:tip';
        void bot.intent(work, { x: x + ((round >> 1) % 3) - 1, y: y + 1 }).catch(() => {});
      }
    await world.nextTick();
  }
}

async function flow(): Promise<void> {
  const seconds = 100;
  const p99: number[] = [];
  // The two run in turn, a while each, so a slow spell of the machine hits both.
  const both = [];
  for (const water of [true, false]) {
    const world = await startGame(await valley(water));
    await world.nextTick();
    if (water) {
      const api = world.server.modules.use('water');
      fillRiver((x, y, pails) => api.setPails(instanceOf(world), x, y, pails));
    }
    const bots = await people(world);
    await busy(world, bots, 40);
    both.push({ water, world, bots, seen: watchTicks(world) });
  }
  for (let turn = 0; turn < 5; turn++)
    for (const { world, bots } of both) {
      globalThis.gc?.();
      await busy(world, bots, seconds / 5);
    }
  for (const { water, world, seen } of both) {
    if (water) console.log('River:', JSON.stringify(world.server.modules.use('water').totals(instanceOf(world))));
    line(water ? 'Tick with water and crops' : 'Tick without them', seen.ticks);
    p99.push(at(seen.ticks, 0.99));
    world.close();
  }
  console.log(`Water adds ${ms((p99[0] ?? 0) - (p99[1] ?? 0))} to the p99 tick`);
}

/** Works and plants this share of the tiles of every chunk. All of them is far more than play can reach. */
function fillChunks(instance: MapInstance, share: number): void {
  const places = Array.from({ length: CHUNK * CHUNK * share }, (_, n) => Math.floor(n / share));
  const worked = places.map((p) => pack2(p) + DIGITS.charAt(MAX_DELTA - 1) + DIGITS.charAt(MADE)).join('');
  const crops = packCrops(
    new Map(places.map((p) => [p, { crop: `watershed:crop_${p % 2 === 0 ? 'barley' : 'rice'}`, growth: p % 60, wilt: p % 5 }])),
  );
  const chunks = (WIDTH / CHUNK) * (HEIGHT / CHUNK);
  for (let chunk = 0; chunk < chunks; chunk++) {
    const id = instance.entities.create();
    instance.entities.set(id, Position, { x: chunk, y: 0, floor: 0, facing: 'south' });
    instance.entities.set(id, GroundChunk, { chunk, worked });
    instance.entities.set(id, CropsChunk, crops);
  }
}
/** 60 tenancies on the banks: 48 built tiles and 24 built objects each, and 600 works. */
function build(instance: MapInstance): void {
  const thing = (x: number, y: number, owner: string) => {
    const id = instance.entities.create();
    instance.entities.set(id, Position, { x, y, floor: 0, facing: 'south' });
    instance.entities.set(id, Sprite, { sprite: 'watershed:items', animation: 'idle' } as never);
    instance.entities.set(id, Built, { owner, buildable: 'watershed:post' });
  };
  for (let n = 0; n < 60; n++) {
    const x0 = 6 + (n % 30) * 16;
    const y0 = riverRow(x0) + (n < 30 ? 26 : -40);
    for (let k = 0; k < 48; k++) instance.setTile(x0 + (k % 12), y0 + Math.floor(k / 12), 0, 'ground', 2);
    for (let k = 0; k < 24; k++) thing(x0 + (k % 12), y0 + 6 + Math.floor(k / 12), `load${n}`);
    // Stand-in works carry about as much text as a mill with its schedule and hopper will.
    for (let k = 0; k < 10; k++) thing(x0 + k, y0 + 9, `load${n} ${'works '.repeat(20)}`);
  }
}

async function full(share: number): Promise<void> {
  console.log(`-- ${share * 100}% of all tiles worked and planted`);
  const dir = mkdtempSync(join(tmpdir(), 'watershed-load-'));
  try {
    const path = join(dir, 'valley.db');
    const project = await valley(true);
    const world = await startGame(project, { storage: new SqliteStorage({ path }) });
    const instance = instanceOf(world);
    fillChunks(instance, share);
    build(instance);
    await world.nextTick();
    const { ground, water, inventory } = {
      ground: world.server.modules.use('ground'),
      water: world.server.modules.use('water'),
      inventory: world.server.modules.use('inventory'),
    };
    fillRiver((x, y, pails) => water.setPails(instance, x, y, pails));
    console.log(`First save, everything: ${ms(timed(() => world.server.save(true)))}`);
    let deep = 0;
    const change = (n: number) => {
      const x = 5 + ((n * 37) % 500);
      ground.setHeight(instance, x, 5 + ((n * 101) % 370), (ground.height(instance, x, 5 + ((n * 101) % 370)) ?? 0) + (deep % 2 === 0 ? -1 : 1));
    };
    const saves = (name: string, before: () => void) => {
      const times: number[] = [];
      for (deep = 0; deep < 40; deep++) {
        before();
        times.push(timed(() => world.server.save()));
      }
      line(name, times);
    };
    saves('Save after one change', () => change(1));
    saves('Save after 300 digs over the valley (a busy ten seconds)', () => {
      for (let n = 0; n < 300; n++) change(n);
    });
    saves('Save with all 192 chunk entities changed', () => {
      for (let c = 0; c < 192; c++) ground.setHeight(instance, (c % 16) * CHUNK + 9, Math.floor(c / 16) * CHUNK + 9, (ground.height(instance, (c % 16) * CHUNK + 9, Math.floor(c / 16) * CHUNK + 9) ?? 0) + (deep % 2 === 0 ? -1 : 1));
    });

    // Traffic: one still player on the bank, with nobody else about.
    const lone = await world.bot('lone', { history: 20_000 });
    await world.advance({ seconds: 5 });
    const from = { bytes: lone.bytesReceived, messages: lone.received.length };
    await world.advance({ seconds: 30 });
    const own = new Map<string, number>();
    for (const m of lone.received.slice(from.messages))
      if (m.t === 'event' && /^(ground|water|crops):/.test(m.name))
        own.set(m.name, (own.get(m.name) ?? 0) + JSON.stringify(m).length / 30 / 1024);
    console.log(
      `Traffic by the river: ${((lone.bytesReceived - from.bytes) / 30 / 1024).toFixed(2)} KB/s in all; the game's own`,
      JSON.stringify(Object.fromEntries([...own].map(([k, v]) => [k, `${v.toFixed(2)} KB/s`]))),
    );

    const bots = await people(world);
    await busy(world, bots, 10);
    const seen = watchTicks(world);
    world.command('valleyclock:clock 1'); // so the figures hold the crops' growing too
    await busy(world, bots, 60);
    line('Ticks, full valley and 60 players', seen.ticks);
    line('Of those, ticks with a save', seen.saving);
    console.log('River:', JSON.stringify(water.totals(instance)), 'earth', inventory.count(bots[0]?.self().id as never, 'watershed:earth'));
    world.close();
    world.storage.close();

    for (let n = 0; n < 3; n++) {
      const storage = new SqliteStorage({ path });
      const start = performance.now();
      const again = await startGame(project, { storage });
      const ready = performance.now();
      again.server.tick();
      console.log(`Boot: ${ms(ready - start)} to start, ${ms(performance.now() - ready)} for the first tick`);
      again.close();
      storage.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const asked = process.argv.slice(2);
if (asked.length === 0 || asked.includes('flow')) await flow();
if (asked.length === 0 || asked.includes('full')) for (const share of [1, 0.25]) await full(share);
