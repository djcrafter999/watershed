import { Rng } from '@flagstone-engine/sim';
import type { SeasonTable } from './shared.ts';

/** The weather of a watch by its season's weights: always the same for one valley's seed and one watch. */
export function rollWeather(table: SeasonTable, seed: number, watch: number): string {
  let left = new Rng((seed + watch) >>> 0).next() * table.weather.reduce((n, w) => n + w.weight, 0);
  for (const { id, weight } of table.weather) {
    left -= weight;
    if (left < 0) return id;
  }
  return 'clear';
}
