import { z } from '@flagstone-engine/schema';
import { defineModule } from '@flagstone-engine/sim';

export const SoundConfigSchema = z.strictObject({
  musicOn: z.string().default('watershed:wend_valley').describe('The map that has music.'),
  earshot: z.number().int().min(1).default(6).describe('Tiles within which running water is heard.'),
});
export const soundModule = defineModule({
  id: 'sound',
  version: '0.1.0',
  configSchema: SoundConfigSchema,
  dependsOn: ['audio', 'weather', 'inventory', 'ground', 'water', 'crops'],
});

/** The loop for the greatest flow in earshot: louder with quicker water, none where nothing runs. */
export function waterLoop(flow: number): string | null {
  if (flow <= 0) return null;
  return flow < 3 ? 'watershed:snd_water_trickle' : flow <= 8 ? 'watershed:snd_water_run' : 'watershed:snd_water_roar';
}
/** The greatest flow within `far` tiles. */
export function greatestFlow(flow: (x: number, y: number) => number, at: { readonly x: number; readonly y: number }, far: number): number {
  let most = 0;
  for (let y = at.y - far; y <= at.y + far; y++) for (let x = at.x - far; x <= at.x + far; x++) most = Math.max(most, flow(x, y));
  return most;
}
/** Holds on to a choice until another has been made this many times running, so that a loop does not flutter at an edge. */
export function steady<T>(first: T, times: number): (now: T) => T {
  let held = first;
  let other = first;
  let seen = 0;
  return (now) => {
    seen = now === other ? seen + 1 : 1;
    other = now;
    if (seen >= times) held = now;
    return held;
  };
}

const WET = new Set(['watershed:drizzle', 'watershed:rain', 'watershed:downpour']);
/** The valley's tune, as the weather has it. */
export const musicFor = (weather: string | null): string => (weather !== null && WET.has(weather) ? 'watershed:mus_valley_rain' : 'watershed:mus_valley_day');
