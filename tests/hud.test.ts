import { headlessClient } from '@flagstone-engine/client';
import { inventoryModule } from '@flagstone-engine/inventory/shared';
import { scenario } from '@flagstone-engine/testkit';
import { clientContent } from '@flagstone-engine/server';
import { expect } from 'vitest';
import { crops as cropsClient } from '../modules/crops/client.ts';
import { CropSchema } from '../modules/crops/shared.ts';
import { ground as groundClient } from '../modules/ground/client.ts';
import { dayText } from '../modules/hud/shared.ts';
import { tenancy as tenancyClient } from '../modules/tenancy/client.ts';
import { timeAt } from '../modules/valleyclock/calendar.ts';
import { valleyclock as valleyclockClient } from '../modules/valleyclock/client.ts';
import { water as waterClient } from '../modules/water/client.ts';
import { plots } from '../tools/wend.ts';
import { give, openGame, startMap, taught } from './support/game.ts';

scenario('the browser knows the time, the weather, the wind as the player digs, and how its tenancy suits a seed', async (t) => {
  const world = await t.startGame(await openGame());
  const alice = await world.bot('alice');
  taught(world, alice);
  give(world, alice, { spade: 1, barley_seed: 1 });
  const home = plots()[0] ?? { x: 0, y: 0 };
  const at = { x: home.x + 5, y: home.y + 5 };
  world.command(`teleport alice ${at.x} ${at.y}`);
  await world.advance({ seconds: 1 });
  expect(await alice.intent('building:claim', {})).toEqual({ ok: true });
  await world.advance({ seconds: 1 });
  const client = headlessClient({
    content: clientContent(world.project, 1, { crops: CropSchema }),
    modules: [inventoryModule, groundClient, valleyclockClient, waterClient, cropsClient, tenancyClient],
    only: ['ground', 'valleyclock', 'water', 'crops', 'tenancy'],
  });
  let read = 0;
  const receive = () => {
    for (; read < alice.received.length; read++) client.receive(alice.received[read] as never);
  };
  receive();
  const clock = client.use('valleyclock');
  const tenancy = client.use('tenancy');
  const crops = client.use('crops');
  expect(clock.now()).toMatchObject({ weather: 'Clear', wetter: false, drier: false });
  expect(dayText(clock.now()?.time ?? timeAt(99))).toBe('Spring, day 1 of 7. Watch 1 of 4.');
  expect(tenancy.wind()).toBe(180);
  expect(tenancy.mine(at.x, at.y)).toBe(true);
  expect(tenancy.mine(home.x - 1, home.y)).toBe(false);

  expect(await alice.intent('ground:dig', at)).toEqual({ ok: true });
  world.command('weather:set watershed:rain');
  world.server.modules.use('water').setPails(startMap(world), at.x, at.y, 8);
  world.server.modules.use('valleyclock').pass(3);
  await world.advance({ seconds: 3 });
  // To the end of a flow step, when the browser is told of the water.
  while (startMap(world).world.tick % 40 !== 0) await world.advance({ ticks: 1 });
  receive();
  expect(tenancy.wind()).toBe(179);
  expect(clock.now()).toMatchObject({ weather: 'Rain', wetter: true });

  // Barley wants 1 to 2, and rain wets the dry by one.
  expect(crops.fit(at.x, at.y)).toBeUndefined();
  client.use('ground').tools.choose(3);
  expect(crops.fit(at.x, at.y)).toBe(2);
  const wetness = (x: number, y: number) => world.server.modules.use('crops').wetness(startMap(world), x, y);
  for (let dx = -5; dx < 11; dx++) {
    const w = wetness(at.x + dx, at.y);
    expect(crops.fit(at.x + dx, at.y), `wetness ${w}`).toBe(Math.min(2, Math.max(0, 1 - w, w - 2)));
  }
});
