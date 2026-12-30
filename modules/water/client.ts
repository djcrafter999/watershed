import { defineClient, type EffectItem } from '@flagstone-engine/client';
import type {} from '../ground/client.ts';
import { CHUNK, chunkOf, NearEvent } from '../ground/shared.ts';
import { wantsStill } from '../ground/still.ts';
import { ChunkTiles, placeOf } from '../ground/tiles.ts';
import { calmWater, type Means, noMeans, settle } from './calm.ts';
import { flowMarks, type WaterView, waterItems } from './draw.ts';
import { ChangesEvent, PictureEvent, RUN_STEPS, type TileWater, unpackTiles, waterModule } from './shared.ts';

/** The water module's browser API. */
export interface WaterClientApi {
  /** A tile's water; undefined where it is dry or not known. */
  water(x: number, y: number): TileWater | undefined;
  /** The same, as it is drawn: the mean of the last few steps. */
  shown(x: number, y: number): TileWater | undefined;
  /** Did water run over this tile in the last few flow steps, as far as the browser has seen? */
  runs(x: number, y: number): boolean;
}
declare module '@flagstone-engine/client' {
  interface ClientModuleApis {
    water: WaterClientApi;
  }
}

export const water = defineClient(waterModule, (ctx): WaterClientApi => {
  const ground = ctx.use('ground');
  const tiles = new ChunkTiles<(TileWater | undefined)[]>();
  /** The water of the last few steps, for the drawing alone. */
  const means = new ChunkTiles<Means>();
  let chunksWide = 1;
  let near: readonly number[] = [];
  let settled = 0;
  /** When water was last seen running over a tile, by its chunk and place. */
  const ran = new Map<number, number>();
  const put = (chunk: number, text: string, fresh: boolean): void => {
    const known = fresh ? undefined : tiles.chunk(chunk);
    const list = known ?? new Array<TileWater | undefined>(CHUNK * CHUNK).fill(undefined);
    unpackTiles(text, (place, w) => {
      list[place] = w.pails === 0 && w.flow === 0 ? undefined : w;
      if (w.flow > 0) ran.set(chunk * CHUNK * CHUNK + place, performance.now());
    });
    tiles.put(chunk, list);
    if (!fresh && means.chunk(chunk) !== undefined) return;
    const mean = noMeans();
    settle(mean, list, 1);
    means.put(chunk, mean);
  };
  ctx.onMapEnter((map) => {
    tiles.reset(map.width);
    means.reset(map.width);
    ran.clear();
    chunksWide = Math.ceil(map.width / CHUNK);
  });
  ctx.on(NearEvent, (e) => {
    near = e.chunks;
    tiles.keepOnly(near);
    means.keepOnly(near);
  });
  ctx.on(PictureEvent, (e) => {
    for (const [chunk, text] of e.chunks) put(chunk, text, true);
  });
  ctx.on(ChangesEvent, (e) => {
    for (const [chunk, text] of e.chunks) put(chunk, text, false);
  });

  /** Lets the means follow the water, once for each flow step. */
  const follow = (ms: number): void => {
    if (ms - settled < ctx.config.stepMs) return;
    settled = ms;
    for (const chunk of near) {
      const mean = means.chunk(chunk);
      const now = tiles.chunk(chunk);
      if (mean !== undefined && now !== undefined) settle(mean, now);
    }
    means.version++;
  };
  /** What is drawn, worked out once for each tile and step. */
  const calm = new Map<string, TileWater | undefined>();
  let calmKey = '';
  const meanAt = (x: number, y: number) => {
    const m = means.at(x, y);
    const i = placeOf(x, y);
    return m === undefined ? undefined : { pails: m.pails[i] ?? 0, east: m.east[i] ?? 0, south: m.south[i] ?? 0 };
  };
  const view: WaterView = {
    water: (x, y) => {
      const key = `${means.version} ${ground.version()}`;
      if (key !== calmKey) calm.clear();
      calmKey = key;
      const at = `${x},${y}`;
      if (!calm.has(at)) calm.set(at, calmWater(meanAt, ground.height, x, y));
      return calm.get(at);
    },
    height: ground.height,
    covered: ground.covered,
  };
  const water = (x: number, y: number): TileWater | undefined => tiles.at(x, y)?.[placeOf(x, y)];
  let still: { key: string; items: EffectItem[] } = { key: '', items: [] };
  ctx.effect({
    id: 'water:surface',
    slot: 'world',
    order: -10,
    draw: ({ bounds: b, serverMs }) => {
      follow(serverMs);
      const key = `${means.version} ${ground.version()} ${b.x0} ${b.y0} ${b.x1} ${b.y1} ${ground.coveredKey()}`;
      if (key !== still.key) still = { key, items: waterItems(view, b) };
      return still.items;
    },
  });
  ctx.effect({
    id: 'water:marks',
    slot: 'world',
    order: -9,
    draw: ({ bounds, serverMs }) => flowMarks(view, bounds, wantsStill() ? 0 : serverMs),
  });
  return {
    water,
    shown: view.water,
    runs: (x, y) => {
      if ((water(x, y)?.flow ?? 0) > 0) return true;
      const last = ran.get(chunkOf(chunksWide, x, y) * CHUNK * CHUNK + placeOf(x, y));
      return last !== undefined && performance.now() - last <= RUN_STEPS * ctx.config.stepMs;
    },
  };
});
