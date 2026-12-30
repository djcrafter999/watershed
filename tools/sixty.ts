import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { type Bot, connectBot } from '@flagstone-engine/bots';
import { headlessClient } from '@flagstone-engine/client';
import { inventoryModule } from '@flagstone-engine/inventory/shared';
import { crops } from '../modules/crops/client.ts';
import { CropSchema } from '../modules/crops/shared.ts';
import { ground } from '../modules/ground/client.ts';
import { valleyclock } from '../modules/valleyclock/client.ts';
import { water } from '../modules/water/client.ts';
import { clientContent, openProject } from '@flagstone-engine/server';
import { type Day, type Eyes, Ditcher, Farmer, Fisher, Griefer, Miller, type Tenant, Trader } from './tenants.ts';
import { plots } from './wend.ts';

/**
 * Sixty scripted tenants over real WebSockets, the server on two cores and
 * the players on the others (an earlier issue). From the game's folder:
 *   node tools/sixty.ts [minutes] [database]
 * The default is 10 minutes on a new valley. Prints tick times and traffic.
 */
const PLAYERS = 60;
const minutes = Number(process.argv[2] ?? 10);
const database = process.argv[3] ?? ':memory:';

const { project } = await openProject('.');
if (project === null) throw new Error('The game does not open: run npx flagstone validate.');
const content = clientContent(project, 1, { crops: CropSchema });

/** What a browser would know: the game's own client modules, fed with every message the bot gets. */
function clientEyes(bot: Bot): Eyes {
  const client = headlessClient({ content, modules: [inventoryModule, ground, valleyclock, water, crops], only: ['ground', 'valleyclock', 'water', 'crops'] });
  for (const m of bot.received) client.receive(m);
  const push = bot.received.push.bind(bot.received);
  bot.received.push = (...messages) => {
    for (const m of messages) client.receive(m);
    return push(...messages);
  };
  const kinds = project?.content.get('crops');
  return {
    height: (x, y) => client.use('ground').height(x, y),
    pails: (x, y) => client.use('water').water(x, y)?.pails ?? 0,
    wetness: (x, y) => client.use('crops').wetness(x, y),
    crop: (x, y) => {
      const c = client.use('crops').at(x, y);
      const kind = c === undefined ? undefined : (kinds?.get(c.crop as never)?.value as { seed: string; hours: number } | undefined);
      return c === undefined || kind === undefined ? undefined : { seed: kind.seed, ripe: c.growth >= kind.hours };
    },
  };
}

const server = spawn('taskset', ['-c', '0,1', process.execPath, fileURLToPath(new URL('sixty-server.ts', import.meta.url)), database], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
const answer = <T>(): Promise<T> => new Promise((done) => server.once('message', (m) => done(m as T)));
const ask = async <T>(message: object): Promise<T> => {
  const got = answer<T>();
  server.send(message);
  return got;
};
const { url } = await answer<{ url: string }>();
console.log(`The server runs at ${url}, on cores 0 and 1.`);

const kinds = [Farmer, Farmer, Ditcher, Miller, Fisher, Trader, Farmer, Farmer, Ditcher, Griefer] as const;
const tenants: Tenant[] = [];
for (let n = 0; n < PLAYERS; n++) {
  const bot = await connectBot(url, { name: `tenant${n}`, timeoutTicks: 600 });
  await ask({ welcome: bot.name });
  const Kind = kinds[n % kinds.length] ?? Farmer;
  // Neighbours by number are neighbours in the valley.
  tenants.push(new Kind(bot, clientEyes(bot), n % plots().length));
}
for (const [n, tenant] of tenants.entries()) {
  const before = tenants[n - 1];
  if (tenant instanceof Trader) tenant.partner = before;
  if (tenant instanceof Griefer) tenant.victim = tenants[n - 2] as Farmer;
}
console.log('All sixty are in.');
await ask({ begin: true });
const until = performance.now() + minutes * 60_000;
const bytes = tenants.map((t) => t.bot.bytesReceived);
const errors = new Map<string, number>();
let visits = 0;
const done = { dug: 0, tipped: 0, planted: 0, harvested: 0 };
const count = (day: Day): void => {
  for (const k of ['dug', 'tipped', 'planted', 'harvested'] as const) done[k] += day[k];
};
const played = Promise.all(
  tenants.map(async (tenant) => {
    while (performance.now() < until && tenant.bot.closedReason === null) {
      try {
        count(await tenant.visit());
        visits++;
      } catch (e) {
        const text = `${tenant.constructor.name}: ${(e as Error).message}`.replace(/\d+/g, 'n');
        errors.set(text, (errors.get(text) ?? 0) + 1);
      }
      // A breath before looking round again.
      await new Promise((done) => setTimeout(done, 2000));
    }
  }),
);
const pulse = setInterval(() => console.log(`${Math.round((until - performance.now()) / 1000)} s to go, ${tenants.filter((t) => t.bot.closedReason === null).length} connected, ${visits} visits`), 30_000);
// A visit under way at the end is not waited for.
await Promise.race([played, new Promise((done) => setTimeout(done, minutes * 60_000))]);
clearInterval(pulse);
for (const t of tenants) if (!t.away) count(t.day);
const seconds = minutes * 60 + (performance.now() - until) / 1000;
const rates = tenants.map((t, n) => (t.bot.bytesReceived - (bytes[n] ?? 0)) / seconds / 1024).sort((a, b) => a - b);
const report = await ask<Record<string, unknown>>({ end: true });
console.log(JSON.stringify({ seconds: Math.round(seconds), visits, ...done, connected: tenants.filter((t) => t.bot.closedReason === null).length, errors: Object.fromEntries(errors), ...report }, null, 2));
console.log(`Traffic to a player: median ${rates[PLAYERS / 2]?.toFixed(2)} KB a second, most ${rates.at(-1)?.toFixed(2)}.`);
for (const t of tenants) t.bot.close();
server.kill();
process.exit(0);
