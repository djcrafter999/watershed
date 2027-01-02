import type { EffectItem } from '@flagstone-engine/client';
import type { Bounds } from '../ground/draw.ts';
import { mark } from '../ground/marks.ts';

/** The `order` of the overlay's tints: over the ground and the water, under what grows and its signs. */
export const TINTS = -9.5;
export const DIGITS_SPRITE = 'watershed:survey_digits';
/** Worked ground: the player's own, and another character's. Ground worn or changed by nobody has no tint. */
export const OWN = 0x2f7dff;
export const OTHERS = 0xd13bd1;

/** With a seed chosen: the crop's wetness is right here, one outside, or further outside. */
export const FITS = [0x2fb344, 0xf2c230, 0xd8452c] as const;
/** The sign for each of these, for eyes that do not tell the tints apart. */
export const FIT_MARKS = ['grows', 'waits', 'dies'] as const;
/** The number stands a little high, to leave room for the sign below it. */
const NUMBER_Y = 0.38;

export interface SurveyView {
  height(x: number, y: number): number | undefined;
  /** Whose worked tile it is. */
  whose(x: number, y: number): 'own' | 'other' | undefined;
  /** On the player's tenancy with a seed chosen: steps outside the crop's range, 0 to 2. */
  fit?(x: number, y: number): number | undefined;
}

/** The height of every tile in view as a number, and a tint: how well a tile suits the chosen seed, else whose worked tile it is. */
export function surveyItems(view: SurveyView, b: Bounds): EffectItem[] {
  const tints: EffectItem[] = [];
  const numbers: EffectItem[] = [];
  for (let y = b.y0; y < b.y1; y++)
    for (let x = b.x0; x < b.x1; x++) {
      const h = view.height(x, y);
      if (h === undefined) continue;
      const whose = view.whose(x, y);
      const fit = view.fit?.(x, y);
      if (fit !== undefined) {
        tints.push({ kind: 'rect', x, y, w: 1, h: 1, color: FITS[fit] ?? FITS[2], alpha: 0.5 });
        numbers.push(mark(FIT_MARKS[fit] ?? 'dies', x, y));
      } else if (whose !== undefined) {
        tints.push({ kind: 'rect', x, y, w: 1, h: 1, color: whose === 'own' ? OWN : OTHERS, alpha: 0.5 });
        numbers.push(mark(whose, x, y));
      }
      // One frame of the sheet for each height.
      numbers.push({ kind: 'sprite', sprite: DIGITS_SPRITE, frame: h, x: x + 0.5, y: y + NUMBER_Y });
    }
  return [...tints, ...numbers];
}
