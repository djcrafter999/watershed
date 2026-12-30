import { defineClient } from '@flagstone-engine/client';
import type {} from '../ground/client.ts';
import type { z } from '@flagstone-engine/schema';
import { painter } from '../ground/window.ts';
import { LandEvent, RefusedEvent, StateEvent, TakeIntent, tenancyModule } from './shared.ts';

/** The tenancy module's browser API. */
export interface TenancyClientApi {
  /** The player's wind; undefined where there is none to have, such as on the proving slope. */
  wind(): number | undefined;
  /** Is this tile on the player's own tenancy? */
  mine(x: number, y: number): boolean;
  /** Tenancies going fallow, and fallow plots nobody took up. */
  land(): z.output<typeof LandEvent.schema>;
}
declare module '@flagstone-engine/client' {
  interface ClientModuleApis {
    tenancy: TenancyClientApi;
  }
}

export const tenancy = defineClient(tenancyModule, (ctx): TenancyClientApi => {
  const { tools } = ctx.use('ground');
  const { maxTiles, maxObjects } = ctx.config;
  const TOLD: Readonly<Record<string, string>> = {
    no_lessons: "Do the miller's first two lessons before you take a tenancy.",
    not_fallow: 'This plot is not fallow any more.',
    one_tenancy: 'You have a tenancy already.',
    take_it_up: 'This plot is fallow. Take it up in the window beside it.',
    too_many_tiles: `A tenancy holds at most ${maxTiles} built tiles.`,
    too_many_objects: `A tenancy holds at most ${maxObjects} built things.`,
  };
  ctx.on(RefusedEvent, ({ code }) => {
    const text = TOLD[code];
    if (text !== undefined) tools.say(text);
  });
  let state: { wind: number; plot: { x: number; y: number; w: number; h: number } | null } | undefined;
  ctx.onMapEnter(() => {
    state = undefined;
  });
  ctx.on(StateEvent, (e) => {
    state = e;
  });
  let land: z.output<typeof LandEvent.schema> = { going: [], open: [], on: null };
  let fresh = false;
  const plot = ctx.panel({
    id: 'tenancy:fallow',
    title: 'Fallow land',
    position: 'top-right',
    mount(el) {
      const paint = painter(el, (r) => {
        const text = r.ok ? undefined : TOLD[r.code];
        if (text !== undefined) tools.say(text);
      });
      ctx.onFrame(() => {
        const { on } = land;
        if (!plot.isOpen || on === null) return;
        paint(
          {
            title: `${on.name} is fallow`,
            parts: [
              'Its tenant left it. Who holds no tenancy may take it up, with the ground as it is.',
              [
                {
                  text: 'Take it up',
                  press: async () => {
                    const r = await ctx.send(TakeIntent, {});
                    if (r.ok) tools.say(`${on.name} is your tenancy now. You may dig, plant and build here.`);
                    return r;
                  },
                },
              ],
            ],
          },
          fresh,
        );
        fresh = false;
      });
      return undefined;
    },
  });
  ctx.on(LandEvent, (e) => {
    const before = land.on;
    land = e;
    if (e.on === null) plot.close();
    else if (before?.name !== e.on.name) {
      fresh = true;
      plot.open();
    }
  });
  return {
    land: () => land,
    wind: () => state?.wind,
    mine: (x, y) => {
      const p = state?.plot;
      return p !== undefined && p !== null && x >= p.x && y >= p.y && x < p.x + p.w && y < p.y + p.h;
    },
  };
});
