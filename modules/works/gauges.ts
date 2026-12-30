import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { type MapInstance, OK, reject } from '@flagstone-engine/sim';
import type { Standing } from './server.ts';
import { Gauge, MarksIntent, type worksModule } from './shared.ts';

/** Staff gauges: they tell their owner when the water crosses a mark. */
export function gauges(
  ctx: ServerContext<typeof worksModule>,
  works: {
    all(instance: MapInstance): Standing[];
    own(instance: MapInstance, entity: EntityId, id: number): Standing | string;
    /** Tells the owner of a works, once a valley day for each `about`. */
    tell(instance: MapInstance, w: Standing, about: string, text: (where: string) => string): void;
  },
): void {
  const { world } = ctx;
  const water = ctx.use('water');
  const parts = world.ticksFor(water.config.stepMs);
  /** Pails at each gauge after the last step; what crossed a mark while the server was down is not told. */
  const last = new Map<EntityId, number>();
  ctx.system({
    id: 'works:gauges',
    after: ['water:flow', 'works:apply'],
    run: (instance) => {
      if (world.tick % parts !== 0) return;
      for (const w of works.all(instance)) {
        const marks = instance.entities.get(w.id, Gauge);
        if (marks === undefined) continue;
        const now = water.pails(instance, w.x, w.y);
        const was = last.get(w.id);
        last.set(w.id, now);
        if (was === undefined) continue;
        const { high, low } = marks;
        if (high !== null && was < high && now >= high) works.tell(instance, w, 'high', (where) => `The water at your staff gauge ${where} rose to its high mark, ${high} pails.`);
        if (low !== null && was > low && now <= low) works.tell(instance, w, 'low', (where) => `The water at your staff gauge ${where} fell to its low mark, ${low} pails.`);
      }
    },
  });
  ctx.intent(MarksIntent, (instance, entity, { entity: id, high, low }) => {
    const w = works.own(instance, entity, id);
    if (typeof w === 'string') return reject(w);
    if (!instance.entities.has(w.id, Gauge)) return reject('no_gauge');
    if (high !== null && low !== null && low >= high) return reject('marks_crossed');
    instance.entities.set(w.id, Gauge, { high, low });
    return OK;
  });
}
