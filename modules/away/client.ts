import { defineClient } from '@flagstone-engine/client';
import type {} from '../ground/client.ts';
import { timeAt } from '../valleyclock/calendar.ts';
import { AwayEvent, awayModule, opens, SeenIntent } from './shared.ts';

/** "Spring day 3, watch 2". */
export function whenText(hours: number): string {
  const { season, day, watch } = timeAt(hours);
  return `${season.charAt(0).toUpperCase()}${season.slice(1)} day ${day}, watch ${watch}`;
}

export const away = defineClient(awayModule, (ctx) => {
  const { tools } = ctx.use('ground');
  let list: { entries: readonly { hours: number; text: string }[]; fresh: number } = { entries: [], fresh: 0 };
  let paint = (): void => undefined;
  const panel = ctx.panel({
    id: 'away:list',
    title: 'While you were away',
    position: 'center',
    mount(el) {
      el.classList.add('ws-paper');
      el.style.cssText = 'min-width:min(320px, calc(100vw - 52px));max-width:460px;max-height:50vh;overflow:auto;display:flex;flex-direction:column;gap:8px';
      paint = () => {
        el.replaceChildren(
          ...[...list.entries].reverse().map(({ hours, text }, i) => {
            const row = document.createElement('div');
            const when = document.createElement('div');
            when.className = i < list.fresh ? 'ws-new' : 'ws-faint';
            when.style.fontSize = '13px';
            when.textContent = `${whenText(hours)}${i < list.fresh ? ', new' : ''}`;
            const what = document.createElement('div');
            what.textContent = text;
            if (i > 0) row.style.cssText = 'border-top:1px solid #c3ab7c;padding-top:6px';
            row.append(when, what);
            return row;
          }),
        );
        if (list.entries.length === 0) el.textContent = 'Nothing has happened.';
      };
      paint();
      return undefined;
    },
  });
  ctx.bind('KeyN', 'While you were away', () => panel.toggle());
  tools.button({ name: 'News', press: () => panel.toggle(), isOpen: () => panel.isOpen });
  ctx.on(AwayEvent, (e) => {
    list = e;
    paint();
    if (e.fresh === 0) return;
    void ctx.send(SeenIntent, {});
    const last = e.entries.at(-1);
    if (opens(e)) panel.open();
    else if (last !== undefined) tools.say(last.text);
  });
  return {};
});
