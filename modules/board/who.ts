import type { EntityId } from '@flagstone-engine/schema';
import { type MapInstance, Name, PlayerControlled } from '@flagstone-engine/sim';
import type { Who } from './shared.ts';

export type At = { readonly x: number; readonly y: number };
/** Tiles between two places, with a diagonal step counted as one. */
export const apart = (a: At, b: At): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** The character behind a player, and its name. */
export function whoIs(instance: MapInstance | undefined, entity: EntityId): Who | undefined {
  const id = instance?.entities.get(entity, PlayerControlled)?.characterId;
  return id === undefined ? undefined : { id, name: instance?.entities.get(entity, Name)?.name ?? '' };
}
