import { defineClient } from '@flagstone-engine/client';
import type {} from '@flagstone-engine/particles/client';
import { ChangedEvent } from '../ground/shared.ts';
import { wantsStill } from '../ground/still.ts';
import type {} from '../water/client.ts';
import { GateEvent } from '../works/shared.ts';
import { effectsModule } from './shared.ts';

const BURSTS = { dig: 'watershed:fx_spade_clods', tip: 'watershed:fx_spade_clods', cover: undefined, worn: 'watershed:fx_bank_breach' } as const;
const RUSH = 'watershed:fx_sluice_rush';
/** An opened gate rushes in this many bursts, one after another. */
const RUSHES = 6;
const BETWEEN_MS = 300;

/** Clods, spray and rushing water, where the player's browser hears of them. None for a player who asked for less motion: the ground, the water and the gate show what happened. */
export const effects = defineClient(effectsModule, (ctx) => {
  const particles = ctx.use('particles');
  const water = ctx.use('water');
  ctx.on(ChangedEvent, ({ x, y, how }) => {
    const id = how === null ? undefined : BURSTS[how];
    if (id !== undefined && !wantsStill()) particles.burst(id, { x, y, floor: 0 });
  });
  let rushing: { readonly x: number; readonly y: number; left: number; next: number }[] = [];
  ctx.onFrame(() => {
    const now = performance.now();
    for (const r of rushing) {
      if (now < r.next) continue;
      r.next = now + BETWEEN_MS;
      r.left--;
      particles.burst(RUSH, { x: r.x, y: r.y, floor: 0 });
    }
    rushing = rushing.filter((r) => r.left > 0);
  });
  ctx.on(GateEvent, ({ x, y, open }) => {
    // A gate in a dry ditch lets nothing through.
    const wet = [[0, 0], [0, 1], [1, 0], [0, -1], [-1, 0]].some(([dx = 0, dy = 0]) => (water.water(x + dx, y + dy)?.pails ?? 0) > 0);
    rushing = rushing.filter((r) => r.x !== x || r.y !== y);
    if (open && wet && !wantsStill()) rushing.push({ x, y, left: RUSHES, next: 0 });
  });
  return {};
});
