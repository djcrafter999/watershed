import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SqliteStorage } from '@flagstone-engine/server';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { sheaves, stock } from './support/crash.ts';
import { idOf, onSlope } from './support/game.ts';

const script = fileURLToPath(new URL('support/crash.ts', import.meta.url));
const GRAIN = 90;

scenario('killed in the middle of a save and while milling, the valley is as the last save had it, with no load or coin twice', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'watershed-'));
  try {
    const [database, log] = [join(dir, 'crash.db'), join(dir, 'log')];
    let sold = 0;
    // One valley, killed and started again each time.
    for (const [when, n] of [['save', 24], ['tick', 5100], ['save', 21], ['tick', 4777]] as const) {
      const died = spawnSync(process.execPath, [script, database, log, when, String(n)], { encoding: 'utf8', timeout: 60_000 });
      expect(died.signal, died.stderr).toBe('SIGKILL');
      const last = JSON.parse(readFileSync(log, 'utf8').trim().split('\n').at(-1) ?? '{}') as ReturnType<typeof stock>;
      // Look at a copy, so the next start is still the first one after the kill.
      const copy = join(dir, `${when}${n}.db`);
      await SqliteStorage.backupFile(database, copy);
      const world = await t.startGame(await onSlope(), { storage: new SqliteStorage({ path: copy }) });
      const alice = await world.bot('alice');
      const now = stock(world, idOf(alice));
      // The clock is kept apart, so a crop may have an hour more that struck after the save, never one less.
      expect(now, `${when} ${n}`).toEqual({ ...last, growth: now.growth });
      expect((now.growth ?? 0) - (last.growth ?? 0), `${when} ${n}`).toBeOneOf([0, 1]);
      expect(sheaves(now), `${when} ${n}`).toBe(GRAIN);
      expect(now.coin).toBeGreaterThanOrEqual(sold);
      sold = now.coin;
    }
    expect(sold).toBeGreaterThan(0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 120_000);
