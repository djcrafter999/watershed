import { defineServer } from '@flagstone-engine/server';
import { OK, Position, reject } from '@flagstone-engine/sim';
import { HOURS_A_DAY, timeAt } from '../valleyclock/calendar.ts';
import { ReadingEvent, ReadIntent, STAFF, type SurveyApi, surveyModule } from './shared.ts';

export const survey = defineServer(surveyModule, (ctx): SurveyApi => {
  const listeners: Parameters<SurveyApi['onRead']>[0][] = [];
  const names: Parameters<SurveyApi['name']>[0][] = [];
  const inventory = ctx.use('inventory');
  const ground = ctx.use('ground');
  const water = ctx.use('water');

  ctx.intent(ReadIntent, (instance, entity, { x, y }) => {
    const height = ground.height(instance, x, y);
    const field = ground.field(instance);
    if (height === undefined || field === undefined) return reject('no_ground');
    const pos = instance.entities.get(entity, Position);
    if (pos === undefined || pos.floor !== 0 || Math.max(Math.abs(pos.x - x), Math.abs(pos.y - y)) > 1) return reject('too_far');
    if (inventory.count(entity, STAFF) < 1) return reject('no_staff');
    const hand = ground.hand(instance, x, y);
    const known = hand === undefined ? names.map((name) => name(instance, x, y)).find((n) => n !== undefined) : undefined;
    const day = hand === undefined ? undefined : timeAt(hand.day * HOURS_A_DAY);
    ctx.notify(
      ReadingEvent,
      {
        x,
        y,
        height,
        change: height - (field.original[y * field.width + x] ?? height),
        pails: water.pails(instance, x, y),
        flow: water.flow(instance, x, y),
        hand: hand === undefined || day === undefined ? null : { name: hand.name, day: `${day.season} day ${day.day}, year ${day.year}` },
        ...(known === undefined ? {} : { known }),
      },
      [entity],
    );
    for (const listener of listeners) listener(instance, entity, x, y);
    return OK;
  });
  return { name: (known) => void names.push(known), onRead: (listener) => void listeners.push(listener) };
});
