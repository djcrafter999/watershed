import type { ServerContext } from '@flagstone-engine/server';
import { type MapInstance, OK, reject } from '@flagstone-engine/sim';
import type { GroundField } from '../ground/shared.ts';
import { band } from '../ground/draw.ts';
import { depthOf } from '../water/draw.ts';
import { type boardModule, CELL, cellCode, MapEvent, MapIntent } from './shared.ts';
import { whoIs } from './who.ts';

/** One character for each square of CELL by CELL tiles, row by row: its height band and its deepest water. */
export function picture(field: Pick<GroundField, 'width' | 'height' | 'heights'>, pails: Uint8Array): string {
  let out = '';
  for (let y = 0; y < field.height; y += CELL)
    for (let x = 0; x < field.width; x += CELL) {
      let high = 0;
      let deep = 0;
      let tiles = 0;
      for (let j = y; j < Math.min(field.height, y + CELL); j++)
        for (let i = x; i < Math.min(field.width, x + CELL); i++) {
          high += field.heights[j * field.width + i] ?? 0;
          deep = Math.max(deep, pails[j * field.width + i] ?? 0);
          tiles++;
        }
      out += cellCode(band(high / tiles), deep === 0 ? 0 : depthOf(deep) + 1);
    }
  return out;
}

/** The valley map, drawn for a player who asks, and not too often. */
export function valleyMap(ctx: ServerContext<typeof boardModule>): void {
  const { config, world } = ctx;
  const ground = ctx.use('ground');
  const water = ctx.use('water');
  const tenancy = ctx.use('tenancy');
  const places = ctx.use('places');
  const wait = world.ticksFor(config.mapMs);
  /** The tick of each character's last map: a new connection does not get one sooner. */
  const last = new Map<string, number>();
  ctx.intent(MapIntent, (instance: MapInstance, entity) => {
    const field = ground.field(instance);
    const pails = water.tiles(instance);
    const me = whoIs(instance, entity)?.id;
    if (field === undefined || pails === undefined || me === undefined) return reject('no_map');
    if (world.tick - (last.get(me) ?? -wait) < wait) return reject('too_soon');
    last.set(me, world.tick);
    ctx.notify(
      MapEvent,
      {
        width: field.width,
        height: field.height,
        cells: picture(field, pails),
        plots: tenancy.plots(instance).map(({ x, y, w, h, holder, fallow }) => ({ x, y, w, h, state: holder === me ? ('mine' as const) : holder !== undefined ? ('held' as const) : fallow ? ('fallow' as const) : ('free' as const) })),
        places: places.on(instance).map(({ name, x, y }) => ({ name, x, y })),
      },
      [entity],
    );
    return OK;
  });
}
