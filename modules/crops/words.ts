import { outside } from './grow.ts';
import type { Crop, Planted } from './shared.ts';

/** What the soil under a crop gives it now. */
export interface Soil {
  /** 0 parched to 5 drowned. */
  readonly wetness: number;
  /** Water runs over it. */
  readonly runs: boolean;
}

/** Real minutes in a valley hour (docs/design.md). */
const HOUR_MINUTES = 10;
const realTime = (hours: number): string => {
  const minutes = hours * HOUR_MINUTES;
  const whole = Math.round(minutes / 60);
  return minutes < 60 ? `${minutes} minutes` : `${whole} real ${whole === 1 ? 'hour' : 'hours'}`;
};

/** What keeps a crop from growing where it stands, and whether that kills it; undefined where the soil suits it. */
function trouble(crop: Crop, { wetness, runs }: Soil): { readonly why: string; readonly deadly: boolean } | undefined {
  const off = outside(crop.wetness, wetness);
  if (off > 0) return { why: `it is too ${wetness < crop.wetness.min ? 'dry' : 'wet'} here`, deadly: off > 1 };
  return crop.needsFlow && !runs ? { why: 'no water runs here', deadly: false } : undefined;
}

/** What a click with the seed tells of a crop that is not ripe. */
export function growthText(crop: Crop, { growth, wilt }: Planted, soil: Soil): string {
  const grown = `${crop.name}: ${growth} of ${crop.hours} valley hours grown`;
  const ill = trouble(crop, soil);
  if (ill !== undefined) return `${grown}, but ${ill.why}: ${ill.deadly ? 'it is dying' : 'it waits'}.`;
  const beside = crop.beside === undefined ? '' : ' It grows only beside hop poles.';
  return `${grown}${wilt > 0 ? ', and wilting' : ''}. Ripe in about ${realTime(crop.hours - growth)}.${beside}`;
}

/** What a player is told who has just planted a crop where it does not grow. */
export function plantedText(crop: Crop, soil: Soil): string | undefined {
  const ill = trouble(crop, soil);
  return ill === undefined ? undefined : `Planted, but ${ill.why} for ${crop.name.toLowerCase()}: it will ${ill.deadly ? 'die unless' : 'not grow until'} that changes.`;
}
