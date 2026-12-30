import { defineClient } from '@flagstone-engine/client';
import { timeAt, type ValleyTime } from './calendar.ts';
import { NowEvent, valleyclockModule } from './shared.ts';

/** The valley's time and weather on the player's map. */
export interface ValleyNow {
  readonly time: ValleyTime;
  readonly weather: string;
  /** The next watch's, by the weather glass. */
  readonly next: string;
  readonly wetter: boolean;
  readonly drier: boolean;
}
/** The valleyclock module's browser API. */
export interface ValleyclockClientApi {
  /** Undefined until the server has told it, just after the player arrives. */
  now(): ValleyNow | undefined;
}
declare module '@flagstone-engine/client' {
  interface ClientModuleApis {
    valleyclock: ValleyclockClientApi;
  }
}

export const valleyclock = defineClient(valleyclockModule, (ctx): ValleyclockClientApi => {
  let last: ValleyNow | undefined;
  ctx.on(NowEvent, ({ hours, ...rest }) => {
    last = { time: timeAt(hours), ...rest };
  });
  return { now: () => last };
});
