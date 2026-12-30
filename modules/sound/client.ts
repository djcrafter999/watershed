import type {} from '@flagstone-engine/audio/client';
import { defineClient } from '@flagstone-engine/client';
import { Bag } from '@flagstone-engine/inventory/shared';
import { Sprite } from '@flagstone-engine/sim';
import type {} from '@flagstone-engine/weather/client';
import { ChangedEvent } from '../ground/shared.ts';
import type {} from '../water/client.ts';
import { GateEvent } from '../works/shared.ts';
import { greatestFlow, musicFor, soundModule, steady, waterLoop } from './shared.ts';

const DIG = 'watershed:snd_spade_dig';
const TIP = 'watershed:snd_barrow_tip';
const WHEEL = 'watershed:snd_wheel_turn';
const WORK = { dig: DIG, tip: TIP, cover: TIP, worn: undefined } as const;
/** How often the water round the player is listened to, and how often in a row it must say the same. */
const LISTEN_MS = 500;
const SURE = 3;
/** A turning wheel is heard this often, and only this near. */
const WHEEL_MS = 1500;
const WHEEL_TILES = 10;

/** What the player hears of the work, the water and the weather round them. */
export const sound = defineClient(soundModule, (ctx) => {
  const audio = ctx.use('audio');
  const water = ctx.use('water');
  const weather = ctx.use('weather');

  ctx.on(ChangedEvent, ({ x, y, how }) => {
    const id = how === null ? undefined : WORK[how];
    if (id !== undefined) audio.play(id, { x, y, floor: 0 });
  });
  ctx.on(GateEvent, ({ x, y }) => audio.play('watershed:snd_sluice_creak', { x, y, floor: 0 }));

  let coin: number | undefined;
  let listened = 0;
  let turned = 0;
  let choose = steady<string | null>(null, SURE);
  ctx.onMapEnter(() => {
    choose = steady<string | null>(null, SURE);
  });
  ctx.onFrame(() => {
    const now = performance.now();
    const me = ctx.self();
    const at = me === null ? undefined : ctx.where(me);
    if (me === null || at === undefined) return;
    const purse = ctx.entity(me)?.get(Bag)?.currency;
    if (coin !== undefined && purse !== undefined && purse !== coin) audio.play('watershed:snd_coin');
    coin = purse;
    if (now - listened >= LISTEN_MS) {
      listened = now;
      const here = { x: Math.round(at.x), y: Math.round(at.y) };
      audio.loop('water', choose(waterLoop(greatestFlow((x, y) => water.shown(x, y)?.flow ?? 0, here, ctx.config.earshot))));
      audio.loop('tune', ctx.map()?.id === ctx.config.musicOn ? musicFor(weather.current()) : null);
    }
    // ENGINE-GAP: https://github.com/djcrafter999/watershed/issues/12. A loop has no place in the world, so a wheel's sound is played again and again. Remove when a loop can follow an entity.
    if (now - turned >= WHEEL_MS) {
      turned = now;
      const near = ctx.entities().flatMap((e) => {
        if (e.get(Sprite)?.animation !== 'wheel_turning') return [];
        const w = ctx.where(e.id);
        return w === undefined ? [] : [{ id: e.id, far: Math.hypot(w.x - at.x, w.y - at.y) }];
      });
      // The two nearest: a row of wheels would take every voice there is.
      for (const { id, far } of near.sort((a, b) => a.far - b.far).slice(0, 2)) if (far <= WHEEL_TILES) audio.play(WHEEL, id);
    }
  });
  return {};
});
