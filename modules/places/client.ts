import { defineClient } from '@flagstone-engine/client';
import { AtEvent, placesModule } from './shared.ts';

export const places = defineClient(placesModule, (ctx) => {
  let name: string | null = null;
  ctx.on(AtEvent, (e) => {
    name = e.name;
  });
  ctx.panel({
    id: 'places:here',
    title: 'Place',
    hud: true,
    position: 'top-right',
    mount(el) {
      el.classList.add('ws-paper');
      el.style.cssText = "padding:6px 16px;font:600 16px Georgia, 'Times New Roman', serif";
      let last: string | null | undefined;
      ctx.onFrame(() => {
        if (name === last) return;
        last = name;
        el.style.display = name === null ? 'none' : 'block';
        el.textContent = name ?? '';
      });
      return undefined;
    },
  });
  return {};
});
