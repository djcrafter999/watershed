import { defineModule } from '@flagstone-engine/sim';

/** The sheets a player may be drawn with (tools/people.ts). */
export const LOOKS = ['watershed:tenant_1', 'watershed:tenant_2', 'watershed:tenant_3', 'watershed:tenant_4'] as const;

/** A character's look: always the same one for the same id. */
export function lookOf(characterId: string): (typeof LOOKS)[number] {
  let sum = 0;
  for (const c of characterId) sum = (Math.imul(sum, 31) + c.charCodeAt(0)) >>> 0;
  return LOOKS[sum % LOOKS.length] ?? LOOKS[0];
}

export const peopleModule = defineModule({ id: 'people', version: '0.1.0' });
