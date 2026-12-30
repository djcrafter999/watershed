import { type Crop, type Planted, RIPE_HOURS, ROOK_HOURS, WILT_HOURS } from './shared.ts';

/** A tile's wetness, from the pails on it and on the tiles round it (docs/design.md, Wetness and crops). */
export function wetnessAt(pails: Uint8Array, width: number, height: number, x: number, y: number): number {
  const own = pails[y * width + x] ?? 0;
  if (own >= 8) return 5;
  if (own > 0) return 4;
  /** Is there water on the square ring this far out? */
  const ring = (r: number): boolean => {
    for (let j = Math.max(0, y - r); j <= Math.min(height - 1, y + r); j++) {
      const wholeRow = Math.abs(j - y) === r;
      for (let i = x - r; i <= x + r; i += wholeRow ? 1 : 2 * r)
        if (i >= 0 && i < width && (pails[j * width + i] ?? 0) > 0) return true;
    }
    return false;
  };
  if (ring(1)) return 3;
  if (ring(2)) return 2;
  return ring(3) || ring(4) ? 1 : 0;
}

/** Wetness as the weather leaves it: rain wets dry soil by one, a dry wind dries soil that is not under water. */
export function inWeather(wetness: number, { wetter, drier }: { readonly wetter: boolean; readonly drier: boolean }): number {
  const wet = wetter && wetness <= 2 ? wetness + 1 : wetness;
  return drier && wet >= 1 && wet <= 3 ? wet - 1 : wet;
}

/** How many steps a wetness is outside a crop's range; 0 in it. */
export function outside({ min, max }: Crop['wetness'], wetness: number): number {
  return Math.max(0, min - wetness, wetness - max);
}

/** What a crop has round it. */
export interface Round {
  readonly wetness: number;
  /** All it needs besides the right wetness: flow, or something built beside it. */
  readonly met: boolean;
  /** Something keeps the rooks off. */
  readonly guarded: boolean;
}

/** A crop after one more valley hour; undefined when it dies or goes to seed. */
export function anHour(c: Planted, crop: Crop, { wetness, met, guarded }: Round): Planted | undefined {
  if (c.growth >= crop.hours) {
    const ripe = c.growth + 1 - crop.hours;
    if (ripe >= RIPE_HOURS) return undefined;
    const pecked = crop.rooks !== undefined && !guarded && ripe % ROOK_HOURS === 0;
    return { ...c, growth: c.growth + 1, wilt: pecked ? Math.min(crop.harvest.count - 1, c.wilt + 1) : c.wilt };
  }
  const off = outside(crop.wetness, wetness);
  if (off === 0) return met || c.wilt > 0 ? { ...c, growth: c.growth + (met ? 1 : 0), wilt: 0 } : c;
  if (off === 1) return c;
  return c.wilt + 1 >= WILT_HOURS ? undefined : { ...c, wilt: c.wilt + 1 };
}
