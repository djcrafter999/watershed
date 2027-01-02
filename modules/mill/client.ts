import { defineClient } from '@flagstone-engine/client';
import type {} from '@flagstone-engine/dialogue/client';
import { Talkable } from '@flagstone-engine/dialogue/shared';
import type {} from '../ground/client.ts';
import { millModule } from './shared.ts';

export const mill = defineClient(millModule, (ctx) => {
  const dialogue = ctx.use('dialogue');
  // Without this, a player who comes back to the miller spade in hand digs at the miller's feet.
  const { tools } = ctx.use('ground');
  const talker = ({ x, y }: { readonly x: number; readonly y: number }) => ctx.entities().find((e) => e.position?.x === x && e.position.y === y && (e.get(Talkable)?.dialogue ?? null) !== null);
  tools.clicksPast((at) => talker(at) !== undefined);
  tools.onClick((at) => {
    const who = talker(at);
    if (who !== undefined) dialogue.talk(who.id);
    return who !== undefined;
  });
  return {};
});
