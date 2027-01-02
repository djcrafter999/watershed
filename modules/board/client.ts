import type {} from '@flagstone-engine/chat/client';
import { defineClient } from '@flagstone-engine/client';
import { Name, OK } from '@flagstone-engine/sim';
import type { z } from '@flagstone-engine/schema';
import { WorkedEvent } from '../ground/shared.ts';
import { refusal } from '../ground/client.ts';
import type {} from '../survey/client.ts';
import { TINTS } from '../survey/draw.ts';
import { type Reading, ReadingEvent, readingText, ReadIntent } from '../survey/shared.ts';
import type {} from '../tenancy/client.ts';
import { HOURS_A_DAY } from '../valleyclock/calendar.ts';
import type {} from '../valleyclock/client.ts';
import type {} from '../works/client.ts';
import { mark } from '../ground/marks.ts';
import { painter, type View } from '../ground/window.ts';
import { type Chart, paintChart } from './chart.ts';
import { sluice } from './sluice.ts';
import { type BoardConfig, boardModule, type Entry, LedgerEvent, MapEvent, MapIntent, VALLEY, NoticesEvent, OpenedEvent, PinIntent, RestoreIntent, SignIntent } from './shared.ts';

type Notices = z.output<typeof NoticesEvent.schema>;
type Parts = View['parts'];

/** Tiles under a notice, on the survey overlay. */
const NOTICED = 0xff9a1f;

const TOLD = (c: BoardConfig): Readonly<Record<string, string>> => ({
  no_tenancy: 'Only a tenant may pin a notice.',
  too_far: 'Stand beside the tile.',
  not_common: 'Notices and writs are for common land.',
  not_worked: 'The ground stands as it always did here.',
  nobodys_work: 'No tenant was the last to work this tile.',
  your_own_work: 'This is your own work.',
  one_notice: 'You have a notice on the board already. One at a time.',
  enough_notices: `They have ${c.maxAgainst} notices to answer already.`,
  writ_rests: `You had a writ against them. Wait ${c.restDays} days after it ran out.`,
  no_notice: 'That notice is gone from the board.',
  not_at_board: 'Sign it at the board at Sallow Mill.',
  signed_already: 'You have signed it. It waits for the other side.',
  no_writ: 'You hold no writ for this ground.',
  not_their_work: 'Your writ is for the work of the one you complained of.',
  writ_spent: `Your writ is used up: it was for ${c.writTiles} tiles.`,
  busy: 'You are at work already.',
});

/** "3 days left", "5 hours left". */
export function leftText(until: number, hours: number): string {
  const left = Math.max(0, until - hours);
  const [n, unit] = left >= HOURS_A_DAY ? [Math.floor(left / HOURS_A_DAY), 'day'] : [left, 'hour'];
  return `${n} ${unit}${n === 1 ? '' : 's'} left`;
}

const MAP_KEY = 'Empty squares are free plots, filled ones are held and crossed ones fallow. Yours has the thick yellow edge.';

export const board = defineClient(boardModule, (ctx) => {
  const { tools } = ctx.use('ground');
  const clock = ctx.use('valleyclock');
  const survey = ctx.use('survey');
  ctx.use('chat').channel({ channel: VALLEY, label: 'Valley', slash: 'v', color: '#ffe08a' });
  const told = TOLD(ctx.config);
  const me = (): string | undefined => {
    const id = ctx.self();
    return id === null ? undefined : ctx.entity(id)?.get(Name)?.name;
  };
  const say = (r: { ok: boolean; code?: string }): void => {
    const why = r.ok ? undefined : (told[r.code ?? ''] ?? refusal(r.code ?? ''));
    if (why !== undefined) tools.say(why);
  };

  let pinned: Notices = { notices: [], writs: [] };
  ctx.on(NoticesEvent, (e) => {
    pinned = e;
  });

  const noticesTab = (): Parts => {
    const hours = clock.now()?.time.hours ?? 0;
    const own = me();
    return [
      ...(pinned.notices.length === 0 ? ['Nothing is pinned here. It will not last.'] : []),
      ...pinned.notices.flatMap((n) => [
        `${n.by}, of ${n.against}'s work ${n.where}. ${leftText(n.until, hours)}.${n.signed.length > 0 ? ` Signed off by ${n.signed.join(' and ')}.` : ''}`,
        ...((n.by === own || n.against === own) && !n.signed.includes(own) ? [[{ text: 'Sign it off', press: () => ctx.send(SignIntent, { notice: n.id }) }]] : []),
      ]),
      ...pinned.writs.map((w) => `Writ: ${w.by} may put back ${w.left} more tiles of ${w.against}'s work ${w.where}. ${leftText(w.until, hours)}.`),
      `Read a tile with the survey staff to pin a notice against its last hand. After ${ctx.config.noticeDays} days unanswered it is a writ.`,
    ];
  };
  const deals = sluice(ctx, me, (until) => leftText(until, clock.now()?.time.hours ?? 0));
  ctx.use('works').extend(deals.extra);
  const tenancy = ctx.use('tenancy');
  const landTab = (): Parts => {
    const { going, open } = tenancy.land();
    return [
      ...(going.length + open.length === 0 ? ['Every tenancy is looked after.'] : []),
      ...open.map((p) => `${p.name}, at ${p.x}, ${p.y}, is fallow. Who holds no tenancy may take it up by standing there.`),
      ...going.map((p) => `${p.name}, at ${p.x}, ${p.y}: ${p.holder} has not been seen. It goes fallow in ${p.days} ${p.days === 1 ? 'day' : 'days'}.`),
    ];
  };
  let book: z.output<typeof LedgerEvent.schema> = { records: { ditch: null, pond: null, flour: null, crops: null }, tally: null };
  ctx.on(LedgerEvent, (e) => {
    book = e;
  });
  const ledgerTab = (): Parts => {
    const line = (what: string, e: Entry | null, unit: string): string => `${what}: ${e === null ? 'nobody yet' : `${e.name}, ${e.count} ${unit}`}.`;
    const { ditch, pond, flour, crops } = book.records;
    return [
      line('The longest ditch', ditch, 'tiles'),
      line('The largest pond', pond, 'deep tiles'),
      line('The most flour this season', flour, 'ground'),
      line('The most crops this season', crops, 'cut'),
      'Worked out at the turn of each valley day.',
      ...(book.tally === null ? [] : [`Last autumn: ${book.tally}`]),
    ];
  };
  const glassTab = (): Parts => {
    const now = clock.now();
    return now === undefined ? [] : [`Now: ${now.weather.toLowerCase()}.`, `With the next watch: ${now.next.toLowerCase()}.`, 'Rain, downpours and dry winds are called on the valley channel one watch ahead, and so is a flood at the mill.'];
  };
  const here = () => {
    const id = ctx.self();
    return id === null ? undefined : ctx.entity(id)?.position;
  };
  // News and notices name places by these numbers.
  const mapTab = (): Parts => {
    const at = here();
    return [`${MAP_KEY} You are the pink dot${at === undefined ? '' : `, at ${at.x}, ${at.y}`}.`];
  };
  const tabs: { readonly name: string; parts(): Parts }[] = [{ name: 'Notices', parts: noticesTab }, { name: 'Agreements', parts: deals.tab }, { name: 'Land', parts: landTab }, { name: 'Ledger', parts: ledgerTab }, { name: 'Glass', parts: glassTab }, { name: 'Map', parts: mapTab }];
  const MAP = tabs.length - 1;
  let tab = 0;
  let chart: Chart | undefined;
  /** When the map was last asked for. */
  let asked = Number.NEGATIVE_INFINITY;
  ctx.on(MapEvent, (e) => {
    chart = e;
  });
  let fresh = false;
  /** Where the player stood when the miller showed the board: it closes once they walk off. */
  let from: { readonly x: number; readonly y: number } | undefined;
  const apart = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const panel = ctx.panel({
    id: 'board:board',
    title: 'The board at Sallow Mill',
    position: 'center',
    mount(el) {
      const page = document.createElement('div');
      const canvas = document.createElement('canvas');
      canvas.style.cssText = 'display:none;width:512px;max-width:100%;margin-top:10px;border-radius:4px';
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', 'The valley map');
      el.append(page, canvas);
      const paint = painter(page, say);
      page.style.maxWidth = '512px';
      page.classList.add('ws-wide');
      let painted: { chart: Chart; at: string } | undefined;
      ctx.onFrame(() => {
        if (!panel.isOpen) return;
        const at = here();
        canvas.style.display = tab === MAP ? 'block' : 'none';
        if (tab === MAP) {
          if (performance.now() - asked > ctx.config.mapMs + 200) {
            asked = performance.now();
            void ctx.send(MapIntent, {});
          }
          const spot = `${at?.x},${at?.y}`;
          if (chart !== undefined && (painted?.chart !== chart || painted.at !== spot)) {
            painted = { chart, at: spot };
            paintChart(canvas, chart, at);
          }
        }
        if (from !== undefined && at !== undefined && apart(from, at) > ctx.config.range) return panel.close();
        const row = tabs.map((t, i) => ({
          text: t.name,
          now: i === tab,
          press: () => {
            tab = i;
            return Promise.resolve(OK);
          },
        }));
        paint({ title: tabs[tab]?.name ?? '', parts: [...(row.length > 1 ? [row] : []), ...(tabs[tab]?.parts() ?? [])] }, fresh);
        fresh = false;
      });
      return undefined;
    },
  });
  const mapOpen = (): boolean => panel.isOpen && tab === MAP;
  const toggleMap = (): void => {
    if (mapOpen()) return panel.close();
    tab = MAP;
    from = undefined;
    fresh = true;
    panel.open();
  };
  ctx.bind('KeyM', 'The valley map', toggleMap);
  tools.button({ name: 'Map', press: toggleMap, isOpen: mapOpen });
  ctx.on(OpenedEvent, () => {
    tab = 0;
    fresh = true;
    from = here();
    panel.open();
  });

  // The board and the glass are drawn on the map, and a click on them would do nothing.
  const { boardAt, glassAt, map } = ctx.config;
  const is = (a: { x: number; y: number }, b: { x: number; y: number }): boolean => ctx.map()?.id === map && a.x === b.x && a.y === b.y;
  tools.clicksPast((at) => is(at, boardAt) || is(at, glassAt));
  const lookAt = (at: { readonly x: number; readonly y: number }): boolean => {
    if (is(at, boardAt)) {
      tools.say('Notices, land and the ledger hang here. Ask the miller to show you the board.');
      return true;
    }
    const now = clock.now();
    if (!is(at, glassAt) || now === undefined) return false;
    tools.say(`The weather glass: ${now.weather.toLowerCase()} now, ${now.next.toLowerCase()} with the next watch.`);
    return true;
  };
  ctx.onTileClick((at, button) => button === 'primary' && lookAt(at));
  tools.onClick(lookAt);

  // What may be done about a tile that was just read.
  let read: Reading | undefined;
  let freshTile = false;
  const about = (r: Reading): Parts => {
    const own = me();
    const hand = r.hand?.name;
    const writ = pinned.writs.find((w) => w.by === own && apart(w, r) <= ctx.config.reach && (hand === w.against || hand === own));
    const row = [
      ...(writ !== undefined && r.change !== 0 ? [{ text: r.change > 0 ? 'Dig it back a spit' : 'Fill it back a spit', press: () => ctx.send(RestoreIntent, { x: r.x, y: r.y }) }] : []),
      ...(hand !== undefined && hand !== own && writ === undefined && !pinned.notices.some((n) => n.by === own)
        ? [
            {
              text: 'Pin a notice',
              press: async () => {
                const answer = await ctx.send(PinIntent, { x: r.x, y: r.y });
                if (answer.ok) tools.say(`Your notice hangs at the mill. ${hand} has ${ctx.config.noticeDays} days.`);
                return answer;
              },
            },
          ]
        : []),
    ];
    return row.length === 0 ? [] : [readingText(r), ...(writ === undefined ? [] : [`Your writ: ${writ.left} more tiles, at no wind.`]), row];
  };
  const tile = ctx.panel({
    id: 'board:tile',
    title: 'The staff says',
    position: 'top-right',
    mount(el) {
      const paint = painter(el, say);
      ctx.onFrame(() => {
        if (!tile.isOpen) return;
        const at = here();
        const parts = read === undefined || at === undefined || apart(at, read) > 1 ? [] : about(read);
        if (parts.length === 0) return tile.close();
        paint({ title: `The tile at ${read?.x}, ${read?.y}`, parts }, freshTile);
        freshTile = false;
      });
      return undefined;
    },
  });
  ctx.on(ReadingEvent, (r) => {
    read = r;
    if (about(r).length === 0) return;
    freshTile = !tile.isOpen;
    tile.open();
  });
  ctx.on(WorkedEvent, ({ x, y }) => {
    if (tile.isOpen && read?.x === x && read.y === y) void ctx.send(ReadIntent, { x, y });
  });

  ctx.effect({
    id: 'board:noticed-tint',
    slot: 'world',
    order: TINTS + 0.1,
    draw: () => (survey.shown() ? pinned.notices.map(({ x, y }) => ({ kind: 'rect' as const, x, y, w: 1, h: 1, color: NOTICED, alpha: 0.45 })) : []),
  });
  ctx.effect({
    id: 'board:noticed',
    slot: 'world',
    order: 51,
    draw: () => (survey.shown() ? pinned.notices.map(({ x, y }) => mark('noticed', x, y)) : []),
  });
  return {};
});
