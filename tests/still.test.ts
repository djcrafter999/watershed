import { afterEach, expect, test, vi } from 'vitest';
import { type Guide, guideItems } from '../modules/lessons/guide.ts';
import { LEVEL } from '../modules/lessons/shared.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

/** The effects module in a page whose system setting is `media`, and the bursts it makes. */
const page = async (media: { matches: boolean }) => {
  vi.stubGlobal('matchMedia', () => media);
  vi.resetModules();
  const { effects } = await import('../modules/effects/client.ts');
  const heard = new Map<string, (e: unknown) => void>();
  const frames: (() => void)[] = [];
  const bursts: string[] = [];
  const ctx = {
    use: (id: string) => (id === 'water' ? { water: () => ({ pails: 8 }) } : { burst: (particles: string) => bursts.push(particles) }),
    on: (def: { name: string }, listener: (e: unknown) => void) => heard.set(def.name, listener),
    onFrame: (run: () => void) => frames.push(run),
  };
  effects.setup(ctx as unknown as Parameters<typeof effects.setup>[0]);
  return () => {
    bursts.length = 0;
    heard.get('ground:changed')?.({ x: 1, y: 1, how: 'dig' });
    heard.get('works:gate')?.({ x: 2, y: 2, open: true });
    for (const run of frames) run();
    return [...bursts];
  };
};

test('digging and an opening sluice burst, but not for a player who asks for less motion, from the moment they ask', async () => {
  const media = { matches: false };
  const play = await page(media);
  expect(play()).toEqual(['watershed:fx_spade_clods', 'watershed:fx_sluice_rush']);
  const calm = { matches: true };
  const quiet = await page(calm);
  expect(quiet()).toEqual([]);
  calm.matches = false;
  expect(quiet()).toHaveLength(2);
});

test('the lesson marks pulse with the seconds, and hold still at full strength without them', () => {
  const guide: Guide = { quest: LEVEL, at: { x: 10, y: 10 }, marks: [{ x: 11, y: 10, dig: true, to: 20 }] };
  const at = (seconds: number | null) => guideItems(guide, () => 21, seconds);
  expect(at(0)).not.toEqual(at(1));
  expect(at(null)).toHaveLength(at(0).length);
  expect(at(null).filter((i) => i.kind === 'rect' && i.alpha === 1)).toHaveLength(24);
});
