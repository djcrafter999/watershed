import { ChatLine } from '@flagstone-engine/chat/shared';
import type { ServerContext } from '@flagstone-engine/server';
import { HOURS_A_WATCH } from '../valleyclock/calendar.ts';
import { type boardModule, VALLEY } from './shared.ts';

/** What the glass says of a kind of weather that comes, for those a tenant should hear of. */
const WARNED: Readonly<Record<string, string>> = {
  'watershed:rain': 'Rain with the next watch. The becks will rise.',
  'watershed:downpour': 'A downpour with the next watch. Look to your dams, and open what should be open.',
  'watershed:dry_wind': 'A dry wind with the next watch. The becks will run thin.',
};
/** Of these a tenant who is away hears too: rain comes too often. */
const KEPT = new Set(['watershed:downpour', 'watershed:dry_wind']);

/** The valley's chat channel, the weather glass, and warnings of rain, drought and flood. */
export function valley(ctx: ServerContext<typeof boardModule>): { say(from: string, text: string): void } {
  const { config, world } = ctx;
  const clock = ctx.use('valleyclock');
  const water = ctx.use('water');
  const ground = ctx.use('ground');
  const tenancy = ctx.use('tenancy');
  const away = ctx.use('away');

  ctx.use('chat').channel({ id: VALLEY, label: 'Valley', audience: () => 'all' });
  const say = (from: string, text: string): void => ctx.notify(ChatLine, { channel: VALLEY, from, entity: null, text }, 'all');
  /** On the channel, and on the list of each tenant who is away: chat keeps no lines. Only the last of a kind stays there. */
  const warn = (from: string, text: string, kind: string): void => {
    say(from, text);
    const here = new Set(ctx.players().map((p) => away.characterOf(p.name)));
    for (const instance of world.instances.list())
      for (const { holder } of tenancy.plots(instance)) if (holder !== undefined && !here.has(holder)) away.report(holder, `${from}: ${text}`, `valley:${kind}`, { replace: true });
  };

  clock.onWatch(({ hours }) => {
    const { now, next } = clock.forecast();
    const text = WARNED[next];
    // When the clock was moved over several watches at once, the forecast is the last one's.
    if (text === undefined || next === now || Math.floor(clock.time().hours / HOURS_A_WATCH) !== Math.floor(hours / HOURS_A_WATCH)) return;
    if (KEPT.has(next)) warn('The glass', text, next);
    else say('The glass', text);
  });

  const named = (kind: string): string => {
    const value = kind === 'clear' ? undefined : world.project.content.get('weather')?.get(kind)?.value;
    return typeof value === 'object' && value !== null && 'name' in value && typeof value.name === 'string' ? value.name.toLowerCase() : 'clear';
  };
  ctx.command({
    name: 'board:glass',
    role: 'player',
    usage: '',
    description: "Reads the weather glass at the mill: this watch's weather and the next.",
    run: () => {
      const { now, next } = clock.forecast();
      return { ok: true, output: `The glass: ${named(now)} now, ${named(next)} with the next watch.` };
    },
  });

  // The mill's own gauge: the river's mean level by the mill. Water runs in pulses, so one reading says little.
  const { gauge, floodMark, floodOver } = config;
  const readings: number[] = [];
  let flooded = false;
  ctx.system({
    id: 'board:gauge',
    every: world.ticksFor(5000),
    run: (instance) => {
      const field = ground.field(instance);
      const pails = water.tiles(instance);
      if (instance.mapId !== config.map || field === undefined || pails === undefined) return;
      let tiles = 0;
      let sum = 0;
      for (let y = gauge.y; y < gauge.y + gauge.h; y++)
        for (let x = gauge.x; x < gauge.x + gauge.w; x++) {
          const i = y * field.width + x;
          if (field.bed[i] !== 1) continue;
          tiles++;
          sum += pails[i] ?? 0;
        }
      readings.push(tiles === 0 ? 0 : sum / tiles);
      if (readings.length < 12) return;
      if (readings.length > 12) readings.shift();
      const level = readings.reduce((a, b) => a + b, 0) / readings.length;
      if (!flooded && level >= floodMark) {
        flooded = true;
        ctx.use('audio').play('watershed:snd_flood_bell', null);
        warn('The mill gauge', 'The Wend is over its flood mark at Sallow Mill. The Flats will have it next.', 'flood');
      } else if (flooded && level <= floodOver) flooded = false;
    },
  });
  return { say };
}
