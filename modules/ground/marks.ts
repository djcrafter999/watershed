import type { EffectItem } from '@flagstone-engine/client';

/** The sheet of signs (tools/marks.ts): what a tint says by its colour, said by a shape as well. */
export const MARKS_SPRITE = 'watershed:marks';
const MARKS = ['grows', 'waits', 'dies', 'own', 'other', 'noticed', 'drowned', 'parched'] as const;
export type Mark = (typeof MARKS)[number];

/** A sign on a tile. */
export const mark = (name: Mark, x: number, y: number, alpha = 1): EffectItem => ({
  kind: 'sprite',
  sprite: MARKS_SPRITE,
  frame: MARKS.indexOf(name),
  x: x + 0.5,
  y: y + 0.5,
  alpha,
});
