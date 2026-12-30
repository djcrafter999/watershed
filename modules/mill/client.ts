import { defineClient } from '@flagstone-engine/client';
import type {} from '@flagstone-engine/dialogue/client';
import { OpenDialogue, Talkable } from '@flagstone-engine/dialogue/shared';
import type {} from '../ground/client.ts';
import { millModule } from './shared.ts';

export const mill = defineClient(millModule, (ctx) => {
  const dialogue = ctx.use('dialogue');
  /** The number keys pick the numbered answers of an open dialogue. */
  const answer = (n: number): boolean => {
    const self = ctx.self();
    const open = self === null ? null : ctx.entity(self)?.get(OpenDialogue);
    if (open === null || open === undefined) return false;
    if (n <= open.choices.length) dialogue.choose(n - 1);
    return true;
  };
  ctx.use('ground').tools.keysFirst(answer);
  // Without this, a player who comes back to the miller spade in hand digs at the miller's feet.
  const { tools } = ctx.use('ground');
  const talker = ({ x, y }: { readonly x: number; readonly y: number }) => ctx.entities().find((e) => e.position?.x === x && e.position.y === y && (e.get(Talkable)?.dialogue ?? null) !== null);
  tools.clicksPast((at) => talker(at) !== undefined);
  tools.onClick((at) => {
    const who = talker(at);
    if (who !== undefined) dialogue.talk(who.id);
    return who !== undefined;
  });
  for (const n of [6, 7, 8, 9]) ctx.bind(`Digit${n}`, `Answer ${n} in a dialogue`, () => void answer(n));
  return {};
});
