import { defineModule } from '@flagstone-engine/sim';
import type {} from '../tenancy/shared.ts';
import { DAYS_A_SEASON, HOURS_A_DAY, HOURS_A_WATCH, type ValleyTime } from '../valleyclock/calendar.ts';
import type {} from '../valleyclock/shared.ts';

export const hudModule = defineModule({ id: 'hud', version: '0.1.0', dependsOn: ['valleyclock', 'tenancy'] });

/** "Spring, day 3 of 7. Watch 2 of 4." */
export const dayText = (t: ValleyTime): string =>
  `${t.season.charAt(0).toUpperCase()}${t.season.slice(1)}, day ${t.day} of ${DAYS_A_SEASON}. Watch ${t.watch} of ${HOURS_A_DAY / HOURS_A_WATCH}.`;
