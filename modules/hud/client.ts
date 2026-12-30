import { defineClient } from '@flagstone-engine/client';
import type {} from '../tenancy/client.ts';
import type {} from '../valleyclock/client.ts';
import { dayText, hudModule } from './shared.ts';

/** The day, the weather and the player's wind. The earth it carries is on the tool bar. */
export const hud = defineClient(hudModule, (ctx) => {
  const clock = ctx.use('valleyclock');
  const tenancy = ctx.use('tenancy');
  ctx.panel({
    id: 'hud:now',
    title: 'Now',
    hud: true,
    position: 'top-left',
    mount(el) {
      el.classList.add('ws-paper');
      el.style.cssText = 'padding:8px 14px;line-height:1.5;white-space:pre-line';
      let last = '';
      ctx.onFrame(() => {
        const now = clock.now();
        const wind = tenancy.wind();
        const lines = [
          ...(now === undefined ? [] : [dayText(now.time), `Weather: ${now.weather.toLowerCase()}, then ${now.next.toLowerCase()}`]),
          ...(wind === undefined ? [] : [`Wind for digging: ${wind}`]),
        ];
        const text = lines.join('\n');
        if (text === last) return;
        last = text;
        el.style.display = text === '' ? 'none' : 'block';
        el.textContent = text;
      });
      return undefined;
    },
  });
  return {};
});
