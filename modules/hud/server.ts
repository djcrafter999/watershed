import { defineServer } from '@flagstone-engine/server';
import { hudModule } from './shared.ts';

/** All of it is in the browser. */
export const hud = defineServer(hudModule, () => ({}));
