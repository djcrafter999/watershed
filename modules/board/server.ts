import type { EntityId } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import { type MapInstance, Position } from '@flagstone-engine/sim';
import { agreements } from './agreements.ts';
import { ledger } from './ledger.ts';
import { valleyMap } from './map.ts';
import { notices } from './notices.ts';
import { type BoardApi, boardModule, OpenedEvent } from './shared.ts';
import { valley } from './valley.ts';

export const board = defineServer(boardModule, (ctx): BoardApi => {
  const { config, world } = ctx;
  const npc = ctx.use('npc');
  const quests = ctx.use('quests');
  const tenancy = ctx.use('tenancy');
  const away = ctx.use('away');
  const places = ctx.use('places');

  const atBoard = (instance: MapInstance, entity: EntityId): boolean => {
    const me = instance.entities.get(entity, Position);
    return npc.list(instance).some((id) => {
      const at = npc.npcOf(id) === config.keeper ? instance.entities.get(id, Position) : undefined;
      return me !== undefined && at !== undefined && at.floor === me.floor && Math.max(Math.abs(at.x - me.x), Math.abs(at.y - me.y)) <= config.range;
    });
  };
  const dialogue = ctx.use('dialogue');
  dialogue.action('board:read', ({ player, speaker }) => void dialogue.open(player, 'watershed:miller_board', speaker));
  dialogue.action('board:opinion', ({ player, speaker }) => void dialogue.open(player, 'watershed:miller_opinions', speaker));
  dialogue.action('board:open', ({ player }) => {
    ctx.notify(OpenedEvent, {}, [player]);
    quests.progress(player, 'custom', 'lesson_board');
  });

  // Crops do not know whose they are: they grow on tenancies only.
  const named = (crop: string): string => {
    const value = world.project.content.get('crops')?.get(crop)?.value;
    const name = typeof value === 'object' && value !== null && 'name' in value ? value.name : undefined;
    return typeof name === 'string' ? name.toLowerCase() : 'crop';
  };
  ctx.use('crops').onTurn((instance, x, y, crop, turn) => {
    const owner = tenancy.ownerAt(instance, x, y);
    if (owner === undefined) return;
    const where = places.words(instance, x, y);
    away.report(owner, turn === 'ripe' ? `Your ${named(crop)} is ripe, the first of it ${where}.` : `You are losing your ${named(crop)}. The first plant went ${where}.`, `crops:${instance.key}:${crop}:${turn}`);
  });

  const { lapse, ...signed } = agreements(ctx);
  tenancy.onFallow((_instance, character) => lapse(character));
  valleyMap(ctx);
  const { say } = valley(ctx);
  return { config, ...notices(ctx, atBoard), ...signed, ...ledger(ctx, say) };
});
