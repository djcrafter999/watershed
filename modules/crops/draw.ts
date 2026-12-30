import type { EffectItem } from '@flagstone-engine/client';
import { type Bounds, COVERED } from '../ground/draw.ts';
import { mark } from '../ground/marks.ts';

/** The sheet of crops (tools/crops.ts): a row for each of these with its five stages, then soil and the two looks of a dying plant. */
export const CROPS_SPRITE = 'watershed:crops';
const ROWS = ['barley', 'rice', 'oats', 'turnip', 'flax', 'hops', 'cress', 'osier'] as const;
const STAGES = 5;
const SOIL = ROWS.length * STAGES;
const DYING = { parched: SOIL + 1, drowned: SOIL + 2 } as const;
/** A plant that has begun to wilt loses its colour first. */
const FADED = { parched: 0xc9a878, drowned: 0x8fa9a4 } as const;

/** What a crop looks like on its tile. */
export interface CropLook {
  /** The id of its content, such as `watershed:crop_barley`. */
  readonly crop: string;
  /** How far it is grown, 0 to 1. */
  readonly grown: number;
  /** What ails it, and whether it is far gone. */
  readonly wilting?: { readonly from: 'parched' | 'drowned'; readonly far: boolean };
  /** It grows in water, where there is no soil to till. */
  readonly afloat: boolean;
}
export interface CropView {
  crop(x: number, y: number): CropLook | undefined;
  covered(x: number, y: number): boolean;
}
/** 0 for a seedling, 4 when it is ripe, and never 4 before. */
export const stageOf = (grown: number): number => (grown >= 1 ? STAGES - 1 : Math.min(STAGES - 2, Math.floor(grown * (STAGES - 1))));

/** Tilled soil, on it the crop at its stage, and a sign when it ails. */
export function cropItems(view: CropView, b: Bounds): EffectItem[] {
  const out: EffectItem[] = [];
  /** Over every crop: a drop on one that drowns, a sun on one that dries up. */
  const signs: EffectItem[] = [];
  for (let y = b.y0; y < b.y1; y++)
    for (let x = b.x0; x < b.x1; x++) {
      const c = view.crop(x, y);
      if (c === undefined) continue;
      const alpha = view.covered(x, y) ? COVERED : 1;
      const lay = (frame: number, tint = 0xffffff): void => void out.push({ kind: 'sprite', sprite: CROPS_SPRITE, frame, x: x + 0.5, y: y + 0.5, alpha, tint });
      if (!c.afloat) lay(SOIL);
      if (c.wilting !== undefined) signs.push(mark(c.wilting.from, x, y));
      if (c.wilting?.far === true) {
        lay(DYING[c.wilting.from]);
        continue;
      }
      const row = Math.max(0, ROWS.findIndex((r) => c.crop.endsWith(`_${r}`)));
      lay(row * STAGES + stageOf(c.grown), c.wilting === undefined ? undefined : FADED[c.wilting.from]);
    }
  return [...out, ...signs];
}
