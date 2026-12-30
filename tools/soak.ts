import { rmSync, statSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { SqliteStorage } from '@flagstone-engine/server';
import { startGame, type TestWorld } from '@flagstone-engine/testkit';
import { idOf, openGame, startMap } from '../tests/support/game.ts';
import { type Day, Ditcher, Farmer, Fisher, Griefer, Miller, Tenant, Trader } from './tenants.ts';
import { DAY_TICKS, pass, welcome, worldEyes } from './tenants-world.ts';

/**
 * Six valley years and more: scripted tenants live in the valley,
 * and the server starts anew every 30 days (an earlier issue). From the game's folder:
 *   node --expose-gc tools/soak.ts [days] [visit every n days] [database]
 * A valley day takes about half a minute. The default is 184 days, so a
 * tenancy left on the first day goes fallow and is taken up.
 */
const days = Number(process.argv[2] ?? 184);
const every = Number(process.argv[3] ?? 1);
const file = process.argv[4] ?? 'data/soak.db';
const RESTART = 30;
/** The day the tenancy left on day 0 is fallow. */
const FALLOW = 180;

/** Comes once and never again. */
class Leaver extends Farmer {}
/** Comes when a plot has gone fallow, and takes it up. */
class Heir extends Farmer {}

const cast = [
  ['anna', Farmer, 10], ['bert', Ditcher, 33], ['cora', Miller, 19], ['dirk', Fisher, 2], ['elsa', Trader, 14], ['finn', Griefer, 15],
  ['gwen', Farmer, 41], ['hugh', Ditcher, 27], ['iris', Miller, 45], ['jack', Fisher, 32], ['kate', Farmer, 49], ['lars', Trader, 53],
  ['mona', Leaver, 5], ['nora', Heir, 5],
] as const;

for (const end of ['', '-wal', '-shm']) rmSync(file + end, { force: true });
const world = await startGame(await openGame(), { storage: new SqliteStorage({ path: file }) });
await world.advance({ ticks: 2 });
const eyes = worldEyes(world);
const totals = new Map<string, Day & { visits: number; coin: number }>();
const bounds = new Map<string, { least: number; most: number }>();
let saves: number[] = [];
const watch = (w: TestWorld): void => {
  const save = SqliteStorage.prototype.save;
  w.storage.save = function (...args) {
    const from = performance.now();
    save.apply(w.storage as SqliteStorage, args);
    saves.push(performance.now() - from);
  };
};
watch(world);

const count = (sql: string): number => {
  const db = new DatabaseSync(file, { readOnly: true });
  const [row] = db.prepare(sql).all() as { n: number }[];
  db.close();
  return row?.n ?? 0;
};
const windOf = (tenant: Tenant): number => world.server.modules.use('tenancy').wind(idOf(tenant.bot));
const water = () => world.server.modules.use('water').totals(startMap(world));
let filled = water();
/** Pails the Lesson Ground was given or relieved of when it was put back: the module's own totals leave them out. */
let putBack = 0;
const watchRestore = (): void => {
  const api = world.server.modules.use('water');
  const restore = api.restore;
  api.restore = (instance, area) => {
    const before = api.totals(instance).pails;
    restore(instance, area);
    putBack += api.totals(instance).pails - before;
  };
};
watchRestore();

function books(day: number): void {
  const t = water();
  const [p99 = 0, slowest = 0] = [0.99, 1].map((q) => [...saves].sort((a, b) => a - b)[Math.min(saves.length - 1, Math.floor(saves.length * q))] ?? 0);
  const drift = t.pails - filled.pails - (t.given - filled.given - (t.taken - filled.taken) - (t.seeped - filled.seeped)) - putBack;
  const from = performance.now();
  world.restart();
  world.server.tick();
  const boot = performance.now() - from;
  globalThis.gc?.();
  const mb = (n: number): number => Math.round(n / 104857.6) / 10;
  const { heapUsed, rss } = process.memoryUsage();
  filled = water();
  putBack = 0;
  watchRestore();
  console.log(
    `RESTART ${JSON.stringify({
      day,
      tiles: count('select count(*) n from instance_tile_overrides'),
      entities: count('select count(*) n from instance_entities'),
      records: count('select count(*) n from module_kv'),
      saveP99: Number(p99.toFixed(1)),
      saveSlowest: Number(slowest.toFixed(1)),
      bootMs: Math.round(boot),
      heapMb: mb(heapUsed),
      rssMb: mb(rss),
      databaseMb: mb(statSync(file).size),
      drift,
      waterLost: t.pails - filled.pails,
    })}`,
  );
  saves = [];
}

for (let day = 0; day < days; day++) {
  const from = world.tick;
  const guest = await world.bot(`guest${day}`);
  await world.advance({ ticks: 2 });
  const away = world.server.modules.use('away');
  away.report(away.characterOf(guest.name) ?? '', 'The rooks have been talking about you.');
  guest.close();
  if (day % every === 0) {
    const here = cast.filter(([, Kind]) => (Kind === Leaver ? day === 0 : Kind === Heir ? day > FALLOW : true));
    const tenants: Tenant[] = [];
    for (const [name, Kind, home] of here) {
      const bot = await world.bot(name, { history: 300 });
      await world.advance({ ticks: 2 });
      if (!totals.has(name)) {
        welcome(world, bot, 5);
        await world.advance({ ticks: 2 });
        totals.set(name, { visits: 0, coin: 0, dug: 0, tipped: 0, planted: 0, harvested: 0, milled: 0, earned: 0, spent: 0, refused: {} });
      }
      tenants.push(new Kind(bot, eyes, home));
    }
    for (const [n, tenant] of tenants.entries()) {
      if (tenant instanceof Trader) tenant.partner = tenants.slice(0, n).findLast((t) => t instanceof Farmer && !(t instanceof Trader));
      if (tenant instanceof Griefer) tenant.victim = tenants[0] as Farmer;
    }
    await Promise.all(
      tenants.map(async (tenant) => {
        const sum = totals.get(tenant.bot.name);
        if (sum === undefined) return;
        const wind = windOf(tenant);
        try {
          const d = await tenant.visit();
          sum.visits++;
          sum.coin = tenant.coin;
          for (const k of ['dug', 'tipped', 'planted', 'harvested', 'milled', 'earned', 'spent'] as const) sum[k] += d[k];
          for (const [code, n] of Object.entries(d.refused)) sum.refused[code] = (sum.refused[code] ?? 0) + n;
          console.log(day, tenant.constructor.name, tenant.bot.name, 'wind', wind, 'to', windOf(tenant), 'coin', tenant.coin, JSON.stringify(d));
        } catch (e) {
          tenant.away = true;
          console.log(day, 'ERROR', tenant.bot.name, (e as Error).stack?.split('\n').slice(0, 3).join(' | '));
        }
      }),
    );
    for (const tenant of tenants) tenant.bot.close();
  }
  const { season } = world.server.modules.use('valleyclock').time();
  // The land through the day, hour by hour.
  while (world.tick - from < DAY_TICKS) {
    pass(world, Math.min(12_000, DAY_TICKS - (world.tick - from)));
    const { pails } = water();
    const b = bounds.get(season) ?? { least: pails, most: pails };
    bounds.set(season, { least: Math.min(b.least, pails), most: Math.max(b.most, pails) });
  }
  const t = water();
  console.log(`DAY ${day} ${season} wet ${t.wetTiles} pails ${t.pails}`);
  if ((day + 1) % RESTART === 0 || day + 1 === days) books(day + 1);
}
console.log('WATER', JSON.stringify(Object.fromEntries(bounds)));
for (const [name, sum] of totals) console.log('TOTAL', name, JSON.stringify(sum));
process.exit(0);
