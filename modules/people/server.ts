import { defineServer } from '@flagstone-engine/server';
import { PlayerControlled, Sprite } from '@flagstone-engine/sim';
import { lookOf, peopleModule } from './shared.ts';

export const people = defineServer(peopleModule, (ctx) => {
  ctx.onPlayerEnter((instance, player) => {
    const character = instance.entities.get(player, PlayerControlled)?.characterId;
    if (character !== undefined) instance.entities.set(player, Sprite, { spriteId: lookOf(character), animation: 'idle' });
  });
  return {};
});
