import { defineServer } from '@flagstone-engine/server';
import type {} from '../crops/shared.ts';
import { soundModule } from './shared.ts';

/** Who cuts a crop hears it. Everything else is heard by the browser part, or played by the module it belongs to. */
export const sound = defineServer(soundModule, (ctx) => {
  const audio = ctx.use('audio');
  ctx.use('crops').onHarvest((_instance, entity) => void audio.play('watershed:snd_harvest_cut', entity, [entity]));
  return {};
});
