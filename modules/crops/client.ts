import { defineClient, type EffectItem } from '@flagstone-engine/client';
import { Bag } from '@flagstone-engine/inventory/shared';
import type {} from '../ground/client.ts';
import { byHand } from '../ground/touch.ts';
import { NearEvent } from '../ground/shared.ts';
import { ChunkTiles, placeOf } from '../ground/tiles.ts';
import type {} from '../valleyclock/client.ts';
import type {} from '../water/client.ts';
import { cropItems, type CropView } from './draw.ts';
import { inWeather, outside, wetnessAt } from './grow.ts';
import { type Crop, cropsModule, HarvestIntent, PictureEvent, type Planted, PlantIntent, unpackCrops, WILT_HOURS } from './shared.ts';
import { growthText, plantedText, type Soil } from './words.ts';

const TOLD: Readonly<Record<string, string>> = {
  works_here: 'A works stands here. Take it up first.',
  planted: 'Something grows here already.',
  no_seed: 'You have none of that seed left.',
  blocked: 'You cannot plant here.',
  bag_full: 'Your bag is full.',
  not_learned: 'You have not learned to grow this yet.',
  not_ripe: 'It is not ripe yet.',
  not_your_field: 'You plant and harvest on your own tenancy only.',
};

/** The crops module's browser API. */
export interface CropsClientApi {
  /**
   * How far a tile is outside the range of the crop whose seed is chosen: 0
   * in it, 1 one outside, 2 further. Undefined without a seed chosen.
   */
  fit(x: number, y: number): number | undefined;
  /** The crop on a tile near the player. */
  at(x: number, y: number): Planted | undefined;
  /** 0 parched to 5 drowned, by the water the browser knows of and the weather. */
  wetness(x: number, y: number): number;
}
declare module '@flagstone-engine/client' {
  interface ClientModuleApis {
    crops: CropsClientApi;
  }
}
const SEED_SLOT = 3;

export const crops = defineClient(cropsModule, (ctx): CropsClientApi => {
  const ground = ctx.use('ground');
  const kinds = ctx.content('crops');
  const tiles = new ChunkTiles<Map<number, Planted>>();
  const at = (x: number, y: number): Planted | undefined => tiles.at(x, y)?.get(placeOf(x, y));
  ctx.onMapEnter((map) => tiles.reset(map.width));
  ctx.on(NearEvent, (e) => tiles.keepOnly(e.chunks));
  ctx.on(PictureEvent, (e) => tiles.put(e.chunk, unpackCrops(e)));

  const water = ctx.use('water');
  const clock = ctx.use('valleyclock');
  const wetnessHere = (x: number, y: number): number => {
    // The water within four tiles is all that wetness goes by.
    const around = Uint8Array.from({ length: 81 }, (_, i) => water.water(x - 4 + (i % 9), y - 4 + Math.floor(i / 9))?.pails ?? 0);
    return inWeather(wetnessAt(around, 9, 9, 4, 4), clock.now() ?? { wetter: false, drier: false });
  };
  const soilFor = (kind: Crop, x: number, y: number): Soil => {
    const wetness = wetnessHere(x, y);
    const runs = kind.needsFlow && water.runs(x, y);
    // A crop of the stream does not mind that a stream's tile is empty between two pulses.
    return { wetness: runs ? Math.max(4, wetness) : wetness, runs };
  };
  const view: CropView = {
    crop: (x, y) => {
      const c = at(x, y);
      const kind = c === undefined ? undefined : kinds.get(c.crop);
      if (c === undefined || kind === undefined) return undefined;
      const grown = Math.min(1, c.growth / kind.hours);
      const look = { crop: c.crop, grown, afloat: kind.wetness.min >= 4 };
      // On a ripe crop `wilt` counts what the rooks took.
      if (c.wilt === 0 || grown >= 1) return look;
      return { ...look, wilting: { from: wetnessHere(x, y) < kind.wetness.min ? 'parched' : 'drowned', far: c.wilt >= WILT_HOURS / 2 } };
    },
    covered: ground.covered,
  };
  let drawn: { key: string; items: EffectItem[] } = { key: '', items: [] };
  ctx.effect({
    id: 'crops:plants',
    slot: 'world',
    order: -5,
    draw: ({ bounds: b }) => {
      const key = `${tiles.version} ${b.x0} ${b.y0} ${b.x1} ${b.y1} ${ground.coveredKey()}`;
      if (key !== drawn.key) drawn = { key, items: cropItems(view, b) };
      return drawn.items;
    },
  });

  /** The seeds in the bag, in bag order. */
  const seeds = (): string[] => {
    const id = ctx.self();
    const slots = (id === null ? undefined : ctx.entity(id)?.get(Bag))?.slots ?? [];
    const known = new Set([...kinds.values()].map((k) => k.seed));
    return [...new Set(slots.flatMap((s) => (s !== null && known.has(s.item) ? [s.item] : [])))];
  };
  let picked: string | null = null;
  const seed = (): string | undefined => {
    const have = seeds();
    return picked !== null && have.includes(picked) ? picked : have[0];
  };
  /** Plants, and says at once when the crop will not grow there. */
  const plant = async (x: number, y: number, s: string) => {
    const answer = await ctx.send(PlantIntent, { x, y, seed: s });
    const kind = [...kinds.values()].find((k) => k.seed === s);
    const warning = answer.ok && kind !== undefined ? plantedText(kind, soilFor(kind, x, y)) : undefined;
    if (warning !== undefined) ground.tools.say(warning);
    return answer;
  };
  ground.tools.add({
    slot: SEED_SLOT,
    name: 'Seed',
    icon: { sprite: 'watershed:items', animation: 'barley_seed' },
    hint: () => {
      const s = seed();
      const kind = [...kinds.values()].find((k) => k.seed === s);
      if (kind === undefined) return 'Cuts ripe crops; you have no seed';
      return `Plants ${kind.name.toLowerCase()}, cuts ripe crops${seeds().length > 1 ? byHand(' (3: next seed)', ' (again: next seed)') : ''}`;
    },
    // The key again goes to the next seed in the bag; after the last the tool is put away.
    again: () => {
      const have = seeds();
      const next = have[have.indexOf(seed() ?? '') + 1];
      picked = next ?? null;
      return next !== undefined;
    },
    use: ({ x, y }) => {
      const c = at(x, y);
      const kind = c === undefined ? undefined : kinds.get(c.crop);
      if (c !== undefined && kind !== undefined) {
        if (c.growth >= kind.hours) return ctx.send(HarvestIntent, { x, y });
        ground.tools.say(growthText(kind, c, soilFor(kind, x, y)));
        return undefined;
      }
      const s = seed();
      if (s !== undefined) return plant(x, y, s);
      ground.tools.say('You have no seed. Idony Marle sells it, at the stall by the mill.');
      return undefined;
    },
    refusal: (code) => TOLD[code],
  });
  return {
    at,
    wetness: wetnessHere,
    fit: (x, y) => {
      const s = ground.tools.chosen() === SEED_SLOT ? seed() : undefined;
      const kind = s === undefined ? undefined : [...kinds.values()].find((k) => k.seed === s);
      if (kind === undefined) return undefined;
      const { wetness, runs } = soilFor(kind, x, y);
      // Standing water will not do for a crop of the stream.
      return Math.min(2, Math.max(kind.needsFlow && !runs ? 1 : 0, outside(kind.wetness, wetness)));
    },
  };
});
