import type { EntityId } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import { type MapInstance, Position } from '@flagstone-engine/sim';
import { AtEvent, type Place, placeAt, type PlacesApi, placesModule } from './shared.ts';

export const places = defineServer(placesModule, (ctx): PlacesApi => {
  const { world } = ctx;
  // The list stays the engine's: live edits change it in place.
  const placed = ctx.placed('place');
  const on = (instance: MapInstance): Place[] =>
    placed.filter((p) => p.mapId === instance.map.id).map(({ entity, props }) => ({ ...props, x: entity.x, y: entity.y }));

  /** Where each player was last told to be. */
  const told = new Map<EntityId, string | null>();
  ctx.onPlayerArrive((_instance, player) => told.delete(player));
  ctx.onPlayerLeave((_instance, player) => told.delete(player));
  ctx.system({
    id: 'places:look',
    every: world.ticksFor(500),
    run: (instance) => {
      const all = on(instance);
      for (const { entity } of ctx.players()) {
        const pos = instance.entities.exists(entity) ? instance.entities.get(entity, Position) : undefined;
        if (pos === undefined) continue;
        const name = placeAt(all, pos.x, pos.y)?.name ?? null;
        if (told.get(entity) === name) continue;
        told.set(entity, name);
        ctx.notify(AtEvent, { name }, [entity]);
      }
    },
  });
  const at = (instance: MapInstance, x: number, y: number): Place | undefined => placeAt(on(instance), x, y);
  return {
    on,
    at,
    words: (instance, x, y) => {
      const name = at(instance, x, y)?.name;
      return `${name === undefined ? 'at' : `by ${name}, at`} ${x}, ${y}`;
    },
  };
});
