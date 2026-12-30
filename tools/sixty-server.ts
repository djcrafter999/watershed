import type { EntityId } from '@flagstone-engine/schema';
import { GameServer, openProject, SqliteStorage, startHost } from '@flagstone-engine/server';
import { Name } from '@flagstone-engine/sim';

/** The server of `tools/sixty.ts`, in a process of its own: it times every tick, and tells the parent. */
const { project } = await openProject('.');
if (project === null) throw new Error('The game does not open.');
const server = new GameServer({ project, storage: new SqliteStorage({ path: process.argv[2] ?? ':memory:' }) });

let ticks: number[] = [];
let saves: number[] = [];
let saved = false;
const save = server.storage.save.bind(server.storage);
server.storage.save = (batch, now) => {
  saved = true;
  save(batch, now);
};
const tick = server.tick.bind(server);
server.tick = () => {
  saved = false;
  const from = performance.now();
  const result = tick();
  const took = performance.now() - from;
  ticks.push(took);
  if (saved) saves.push(took);
  return result;
};
const share = (times: readonly number[], q: number): number => Number(([...times].sort((a, b) => a - b)[Math.min(times.length - 1, Math.floor(times.length * q))] ?? 0).toFixed(2));

// Sixty accounts from one address would meet the login limit, so they are made here.
for (let n = 0; n < 60; n++) {
  await server.accounts.register({ username: `tenant${n}`, password: `bot-tenant${n}-password` }, '127.0.0.1', { rateLimit: false });
}
const host = await startHost({ server, gameDir: '.', port: 0 });
process.on('message', (m: { welcome?: string; begin?: true; end?: true }) => {
  if (m.welcome !== undefined) {
    const map = server.world.instances.list().find((i) => i.mapId === project.config.startMap);
    const id = [...(map?.entities.with(Name) ?? [])].find((e) => map?.entities.get(e, Name)?.name === m.welcome) as EntityId;
    server.modules.use('flags').set(id, 'watershed:lessons_done', 2);
    for (const [item, n] of [['spade', 1], ['hand_barrow', 1], ['barley_seed', 8], ['turnip_seed', 8]] as const) server.modules.use('inventory').give(id, `watershed:${item}`, n);
  }
  if (m.begin) {
    ticks = [];
    saves = [];
  }
  process.send?.(
    m.end
      ? {
          tickMs: { count: ticks.length, p50: share(ticks, 0.5), p95: share(ticks, 0.95), p99: share(ticks, 0.99), slowest: share(ticks, 1) },
          savingTickMs: { count: saves.length, p50: share(saves, 0.5), slowest: share(saves, 1) },
          memoryMb: Math.round(process.memoryUsage().rss / 1048576),
        }
      : { ok: true },
  );
});
process.send?.({ url: host.url });
process.on('disconnect', () => process.exit(0));
