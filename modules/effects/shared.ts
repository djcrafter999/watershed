import { defineModule } from '@flagstone-engine/sim';

export const effectsModule = defineModule({
  id: 'effects',
  version: '0.1.0',
  dependsOn: ['particles', 'ground', 'water', 'works'],
});
