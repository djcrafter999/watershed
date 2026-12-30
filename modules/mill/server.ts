import { defineServer } from '@flagstone-engine/server';
import { ARRIVED, millModule, stallFor } from './shared.ts';

export const mill = defineServer(millModule, (ctx) => {
  const flags = ctx.use('flags');
  const inventory = ctx.use('inventory');
  const shops = ctx.use('shops');

  ctx.onPlayerEnter((_instance, entity) => {
    if (flags.is(entity, ARRIVED)) return;
    flags.set(entity, ARRIVED);
    inventory.addCurrency(entity, ctx.config.startCoin);
  });
  ctx.use('dialogue').action('mill:seeds', ({ player, speaker }) => {
    shops.open(player, stallFor((crop) => flags.is(player, `watershed:knows_${crop}`)), speaker);
  });
  return {};
});
