import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { type MapInstance, PlayerControlled } from '@flagstone-engine/sim';
import type { Standing } from './server.ts';
import { CARP, CARP_FRY, EEL, Hopper, Kept, Pond, Trap, type WorksApi, type worksModule } from './shared.ts';

interface Stack {
  readonly item: string;
  readonly count: number;
}

/** Works on a tenancy that went fallow: taken up, with all that was in them, and kept until their owner is back. */
export function fallowKits(
  ctx: ServerContext<typeof worksModule>,
  works: { all(instance: MapInstance): Standing[]; apply(instance: MapInstance): void },
): WorksApi['kept'] {
  const { world } = ctx;
  const inventory = ctx.use('inventory');
  const ground = ctx.use('ground');
  const tenancy = ctx.use('tenancy');
  const away = ctx.use('away');
  const gears = [...ctx.content('mill_gear').values()];

  const read = (instance: MapInstance) => {
    const entity = ground.chunkEntity(instance, 0);
    return entity === undefined ? undefined : { entity, kept: instance.entities.get(entity, Kept)?.kept ?? [] };
  };
  const contents = (instance: MapInstance, w: Standing): Stack[] => {
    const hopper = instance.entities.get(w.id, Hopper);
    const made = gears.find((g) => g.gear === hopper?.gear && g.load === hopper?.load);
    const pond = instance.entities.get(w.id, Pond);
    const all: Stack[] = [
      { item: w.kind.kit, count: 1 },
      { item: hopper?.gear ?? '', count: (hopper?.gear ?? null) === null ? 0 : 1 },
      { item: made?.load ?? '', count: made === undefined ? 0 : (hopper?.loads ?? 0) },
      { item: made?.product ?? '', count: made === undefined ? 0 : (hopper?.products ?? 0) },
      { item: CARP, count: pond?.carp ?? 0 },
      { item: CARP_FRY, count: pond?.fry ?? 0 },
      { item: EEL, count: instance.entities.get(w.id, Trap)?.eels ?? 0 },
    ];
    return all.filter((s) => s.count > 0);
  };

  // Looked for every hour, not once: after a crash the works are back from the last save.
  ctx.use('valleyclock').onHour(() => {
    for (const instance of world.instances.list()) {
      const left = works.all(instance).filter((w) => tenancy.leftBy(instance, w.x, w.y) === w.owner);
      const book = left.length === 0 ? undefined : read(instance);
      if (book === undefined) continue;
      const kept = book.kept.map((k) => ({ ...k }));
      for (const w of left) {
        for (const { item, count } of contents(instance, w)) {
          const same = kept.find((k) => k.character === w.owner && k.item === item);
          if (same === undefined) kept.push({ character: w.owner, item, count });
          else same.count += count;
        }
        instance.entities.destroy(w.id);
      }
      instance.entities.set(book.entity, Kept, { kept });
      works.apply(instance);
    }
  });

  /** Players told that their bag is too full. */
  const told = new Set<EntityId>();
  ctx.onPlayerLeave((_instance, player) => told.delete(player));
  ctx.system({
    id: 'works:kept',
    every: world.ticksFor(1000),
    run: (instance) => {
      const book = read(instance);
      if (book === undefined || book.kept.length === 0) return;
      for (const { entity } of ctx.players()) {
        const me = instance.entities.exists(entity) ? instance.entities.get(entity, PlayerControlled)?.characterId : undefined;
        const before = read(instance)?.kept ?? [];
        if (me === undefined || !before.some((k) => k.character === me)) continue;
        const after = before.flatMap((k) => {
          const count = k.character === me ? inventory.give(entity, k.item, k.count) : k.count;
          return count > 0 ? [{ ...k, count }] : [];
        });
        const rest = after.some((k) => k.character === me);
        if (JSON.stringify(after) !== JSON.stringify(before)) instance.entities.set(book.entity, Kept, { kept: after });
        if (!rest) away.report(me, 'The kits from your old tenancy are in your bag.');
        else if (!told.has(entity)) {
          told.add(entity);
          away.report(me, 'Kits from your old tenancy wait for you. Make room in your bag.');
        }
      }
    },
  });
  return (instance, character) => (read(instance)?.kept ?? []).filter((k) => k.character === character).map(({ item, count }) => ({ item, count }));
}
