import { expect, test } from 'vitest';
import game from '../flagstone.config.ts';

test('names and speech on the map are as large as text in windows, and rain and water leave them in sight', () => {
  expect(game.mapText?.names).toBeGreaterThanOrEqual(13);
  expect(game.mapText?.floating).toBeGreaterThanOrEqual(13);
  expect(game.mapText?.aboveDark).toBe('all');
});
