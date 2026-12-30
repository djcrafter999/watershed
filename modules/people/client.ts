import { defineClient } from '@flagstone-engine/client';
import { peopleModule } from './shared.ts';

export const people = defineClient(peopleModule, () => ({}));
