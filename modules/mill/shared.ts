import type {} from '@flagstone-engine/dialogue/shared';
import type {} from '@flagstone-engine/flags/shared';
import type {} from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/shops/shared';
import { z } from '@flagstone-engine/schema';
import { defineModule } from '@flagstone-engine/sim';

/** Set on a character that was given its first coin. */
export const ARRIVED = 'watershed:arrived';

export const MillConfigSchema = z.strictObject({
  startCoin: z.number().int().min(0).default(30).describe('Coin a new character has.'),
});

export const millModule = defineModule({
  id: 'mill',
  version: '0.1.0',
  dependsOn: ['flags', 'inventory', 'dialogue', 'shops', 'ground'],
  configSchema: MillConfigSchema,
});

/**
 * The seedwife's stall for what a character has learned. A shop's stock is
 * the same for everyone, so there is a shop for each way it can stand: from
 * the miller nothing, osier, or cress and rice too; from harvests nothing,
 * flax, or hops too.
 */
export function stallFor(knows: (crop: string) => boolean): string {
  const taught = knows('cress') || knows('rice') ? 2 : knows('osier') ? 1 : 0;
  const grown = knows('hops') ? 2 : knows('flax') ? 1 : 0;
  return taught + grown === 0 ? 'watershed:seedwife_seed' : `watershed:seedwife_seed_${taught}${grown}`;
}
