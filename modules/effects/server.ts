import type { EntityId } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import { Sprite } from '@flagstone-engine/sim';
import type {} from '../water/shared.ts';
import type {} from '../works/shared.ts';
import { effectsModule } from './shared.ts';

const SPILL = 'watershed:fx_weir_spill';
const SPLASH = 'watershed:fx_wheel_splash';
/** Water comes in pulses: a weir spills until none has passed for this long. */
const DRY_MS = 3000;

export const effects = defineServer(effectsModule, (ctx) => {
  const { world } = ctx;
  const particles = ctx.use('particles');
  const water = ctx.use('water');
  const works = ctx.use('works');
  /** The tick at which water last ran over each weir. */
  const ran = new Map<EntityId, number>();
  const spraying = new Set<EntityId>();
  const spray = (id: EntityId, particle: string, on: boolean): void => {
    if (spraying.has(id) === on) return;
    if (on) particles.attach(id, particle);
    else particles.detach(id, particle);
    if (on) spraying.add(id);
    else spraying.delete(id);
  };
  ctx.system({
    id: 'effects:spray',
    every: world.ticksFor(500),
    after: ['works:mills', 'water:flow'],
    run: (instance) => {
      for (const { id, x, y, kind } of works.list(instance)) {
        if (kind.turns !== undefined) spray(id, SPLASH, instance.entities.get(id, Sprite)?.animation === kind.turns);
        if (kind.on !== 'bed') continue;
        if (water.flow(instance, x, y) > 0) ran.set(id, world.tick);
        const last = ran.get(id);
        spray(id, SPILL, last !== undefined && world.tick - last < world.ticksFor(DRY_MS));
      }
      const gone = (id: EntityId): boolean => !world.instances.list().some((i) => i.entities.exists(id));
      for (const id of spraying) if (gone(id)) spraying.delete(id);
      for (const id of ran.keys()) if (gone(id)) ran.delete(id);
    },
  });
  return {};
});
