import { defineClient } from '@flagstone-engine/client';
import type {} from '@flagstone-engine/inventory/client';
import { Bag } from '@flagstone-engine/inventory/shared';
import { type ComponentValue, Name } from '@flagstone-engine/sim';
import type { z } from '@flagstone-engine/schema';
import type {} from '../ground/client.ts';
import { byHand } from '../ground/touch.ts';
import type {} from '../valleyclock/client.ts';
import type {} from '../water/client.ts';
import { MAX_PAILS } from '../water/shared.ts';
import {
  CARP_FRY,
  Gauge,
  GearIntent,
  Hopper,
  HOPPER,
  LOAD_WORK,
  LoadIntent,
  LookIntent,
  MarksIntent,
  NetIntent,
  PlaceIntent,
  Pond,
  POND_TILES,
  Schedule,
  ScheduleIntent,
  StockIntent,
  TakeEelsIntent,
  TakeUpIntent,
  Trap,
  TRAP_FLOW,
  TRAP_HOLDS,
  UnloadIntent,
  WheelEvent,
  Works,
  worksModule,
} from './shared.ts';
import { type Button, painter, type View } from '../ground/window.ts';

const TOLD: Readonly<Record<string, string>> = {
  no_kit: 'You have no works kit. The miller sells them.',
  on_the_bed: 'Only a weir may stand in the river.',
  off_the_bed: 'A weir stands in the bed of the Wend only.',
  not_here: 'No works may stand here.',
  not_yours: 'This is somebody else\'s tenancy.',
  no_lessons: "Do the miller's first two lessons before you build on common land.",
  planted: 'Something grows here.',
  blocked: 'Something is in the way.',
  too_shallow: 'The water must be 2 spits deep here.',
  too_close: 'Another weir is less than 24 tiles away.',
  valley_full: 'The valley can hold no more works.',
  too_many_works: 'You own as many works as one tenant may.',
  not_your_works: 'Only its owner can do that.',
  too_far: 'Stand beside it.',
  bag_full: 'Your bag is full.',
  has_gear: 'It has gear. Take that off first.',
  no_gear: 'It needs mill gear. The miller sells it.',
  no_mill_house: 'Gear needs a mill house nearer to the wheel.',
  wrong_load: 'This gear does not mill that.',
  hopper_in_use: 'Empty the hopper first.',
  hopper_full: 'The hopper holds 40.',
  hopper_empty: 'There is nothing to take.',
  has_fish: 'Net the fish first.',
  has_eels: 'Take the eels first.',
  pond_small: 'Fish need 12 still tiles 2 spits deep.',
  pond_full: 'The pond holds one fish for each deep tile.',
  no_fry: 'You have no carp fry. The carter sells them.',
  no_net: 'You need a fish net. The carter sells them.',
  only_fry: 'They are too small still. A third of the fry grow up each valley day.',
  no_fish: 'There are no carp here.',
  no_eels: 'The trap is empty.',
  agreed: 'There is an agreement on this sluice. Any change needs you both.',
  marks_crossed: 'The low mark goes under the high one.',
  nobody_there: 'They are not here any more.',
  not_your_sluice: 'Only the parties to it can offer that.',
  not_both_here: 'You must both stand near the sluice.',
  no_offer: 'That offer is gone.',
  no_load: 'You have not that much in your bag.',
};

/** What another module adds to the window of a works. */
export interface Extra {
  readonly parts: View['parts'];
  /** The owner alone may not set its schedule or take it up now. */
  readonly locked: boolean;
}
/** The works module's browser API. */
export interface WorksClientApi {
  /** Adds to the window of any works, by its tile and what the player sees of it. */
  extend(add: (works: { readonly x: number; readonly y: number; readonly mine: boolean; readonly open: readonly boolean[] | undefined }) => Extra): void;
}
declare module '@flagstone-engine/client' {
  interface ClientModuleApis {
    works: WorksClientApi;
  }
}

export const works = defineClient(worksModule, (ctx): WorksClientApi => {
  const extras: Parameters<WorksClientApi['extend']>[0][] = [];
  const { tools } = ctx.use('ground');
  const clock = ctx.use('valleyclock');
  const water = ctx.use('water');
  const inventory = ctx.use('inventory');
  const kinds = ctx.content('works');
  const me = () => {
    const id = ctx.self();
    return id === null ? undefined : ctx.entity(id);
  };
  /** The works whose window is open. */
  let shown: number | null = null;
  let fresh = false;
  const say = (r: { ok: boolean; code?: string }): void => {
    const why = r.ok ? undefined : TOLD[r.code ?? ''];
    if (why !== undefined) tools.say(why);
  };

  const show = (id: number): void => {
    shown = id;
    asked = 0;
    fresh = true;
    window.open();
  };
  /** The kits in the bag, in bag order. */
  const kits = (): string[] => {
    const known = new Set([...kinds.values()].map((k) => k.kit));
    return [...new Set((me()?.get(Bag)?.slots ?? []).flatMap((s) => (s !== null && known.has(s.item) ? [s.item] : [])))];
  };
  const worksAt = (x: number, y: number) => ctx.entities().find((e) => e.get(Works) !== undefined && e.position?.x === x && e.position.y === y);
  let picked: string | null = null;
  const kit = (): string | undefined => {
    const have = kits();
    return picked !== null && have.includes(picked) ? picked : have[0];
  };
  tools.add({
    slot: 5,
    name: 'Works',
    icon: { sprite: 'watershed:works', animation: 'sluice_open' },
    hint: () => {
      const k = kit();
      const kind = [...kinds.values()].find((w) => w.kit === k);
      return kind === undefined ? byHand('Click your works, or F: open it. No kit', 'Tap your works: open it. No kit') : `Places: ${kind.name.toLowerCase()}${kits().length > 1 ? byHand(' (5: next kit)', ' (again: next kit)') : ''}`;
    },
    again: () => {
      const have = kits();
      const next = have[have.indexOf(kit() ?? '') + 1];
      picked = next ?? null;
      return next !== undefined;
    },
    use: ({ x, y }) => {
      const there = worksAt(x, y);
      if (there === undefined) return ctx.send(PlaceIntent, { x, y, kit: kit() ?? '' });
      show(there.id);
      return undefined;
    },
    refusal: (code) => TOLD[code],
  });

  tools.onClick(({ x, y }) => {
    const there = worksAt(x, y);
    if (there !== undefined) show(there.id);
    return there !== undefined;
  });

  /** What the server last said of a wheel, and when it was last asked. */
  let wheel: z.output<typeof WheelEvent.schema> | undefined;
  let asked = 0;
  ctx.on(WheelEvent, (e) => {
    wheel = e;
  });
  const gears = [...ctx.content('mill_gear').values()];
  const nameOf = (item: string): string => (inventory.item(item)?.name ?? item).toLowerCase();
  const inBag = (item: string): number => (me()?.get(Bag)?.slots ?? []).reduce((n, s) => n + (s?.item === item ? s.count : 0), 0);

  const gate = (id: number, open: readonly boolean[], mine: boolean): View['parts'] => {
    const watch = clock.now()?.time.watch;
    return [
      open.map((isOpen, i) => ({
        text: `Watch ${i + 1}: ${isOpen ? 'open' : 'closed'}`,
        tint: isOpen ? 'open' : 'closed',
        now: watch === i + 1,
        off: !mine,
        press: () => ctx.send(ScheduleIntent, { entity: id, open: open.map((o, j) => (j === i ? !o : o)) }),
      })),
      `It is ${open[(watch ?? 1) - 1] === true ? 'open' : 'closed'} now. A watch is one real hour.${mine ? byHand(' Click a watch, or Tab and Space, to open or close it.', ' Tap a watch to open or close it.') : ''}`,
    ];
  };
  const mill = (id: number, hopper: ComponentValue<typeof Hopper> | undefined, mine: boolean): View['parts'] => {
    const w = wheel?.entity === id ? wheel : undefined;
    const parts: View['parts'][number][] = [];
    if (w !== undefined)
      parts.push(
        w.power > 0
          ? `It turns. Flow ${Math.round(w.flow * 10) / 10}, a drop of ${w.drop}: power ${w.power}.`
          : `It stands still. Flow ${Math.round(w.flow * 10) / 10}, a drop of ${w.drop}. It needs a flow of ${ctx.config.wheelFlow} and a drop of 1.`,
      );
    const gear = hopper?.gear ?? null;
    if (hopper === undefined || gear === null) {
      const fits = [...new Set(gears.map((g) => g.gear))].filter((g) => inBag(g) > 0);
      parts.push(w?.house === true ? 'It has no gear.' : `It has no gear. Gear needs a mill house within ${ctx.config.houseRange} tiles.`);
      if (mine && fits.length > 0) parts.push(fits.map((g) => ({ text: `Fit ${nameOf(g)}`, press: () => ctx.send(GearIntent, { entity: id, gear: g }) })));
      return parts;
    }
    const kind = gears.find((g) => g.gear === gear && g.load === hopper.load);
    parts.push(
      `Gear: ${nameOf(gear)}.${w?.house === false ? ' Its mill house is gone.' : ''}`,
      kind === undefined ? 'The hopper is empty.' : `Hopper: ${hopper.loads} ${nameOf(kind.load)} to mill, ${hopper.products} ${nameOf(kind.product)} ready.`,
    );
    if (w !== undefined && w.power > 0) parts.push(`One takes ${Math.round(LOAD_WORK / w.power)} seconds.`);
    if (!mine) return parts;
    const loads = gears.flatMap((g) => {
      const n = Math.min(inBag(g.load), HOPPER - hopper.loads);
      return g.gear !== gear || n === 0 || (hopper.load !== null && hopper.load !== g.load)
        ? []
        : [{ text: `Load ${n} ${nameOf(g.load)}`, press: () => ctx.send(LoadIntent, { entity: id, load: g.load, count: n }) }];
    });
    if (loads.length > 0) parts.push(loads);
    if (kind !== undefined) {
      const take = (what: 'loads' | 'products', item: string): Button => ({ text: `Take the ${nameOf(item)}`, press: () => ctx.send(UnloadIntent, { entity: id, what }) });
      parts.push([...(hopper.products > 0 ? [take('products', kind.product)] : []), ...(hopper.loads > 0 ? [take('loads', kind.load)] : [])]);
    } else parts.push([{ text: `Take the ${nameOf(gear)} off`, press: () => ctx.send(GearIntent, { entity: id, gear: null }) }]);
    return parts;
  };

  const pond = (id: number, fish: ComponentValue<typeof Pond>, mine: boolean): View['parts'] => {
    const fry = Math.min(inBag(CARP_FRY), Math.max(0, fish.deep - fish.carp - fish.fry));
    const rows: Button[] = [
      ...(fry > 0 && fish.deep >= POND_TILES ? [{ text: `Put in ${fry} fry`, press: () => ctx.send(StockIntent, { entity: id, count: fry }) }] : []),
      ...(fish.carp > 0 ? [{ text: 'Net a carp', press: () => ctx.send(NetIntent, { entity: id }) }] : []),
    ];
    return [
      `Pond: ${fish.deep} still tiles 2 spits deep.${fish.deep < POND_TILES ? ` Fish need ${POND_TILES}.` : ''}`,
      `${fish.carp} grown carp and ${fish.fry} fry. It is counted each valley hour.`,
      ...(mine && rows.length > 0 ? [rows] : []),
    ];
  };
  const trap = (id: number, { eels }: ComponentValue<typeof Trap>, mine: boolean): View['parts'] => [
    `${eels} of ${TRAP_HOLDS} eels. It catches one a valley day in a flow of ${TRAP_FLOW} or more.`,
    ...(mine && eels > 0 ? [[{ text: 'Take the eels', press: () => ctx.send(TakeEelsIntent, { entity: id }) }]] : []),
  ];

  const gauge = (id: number, { high, low }: ComponentValue<typeof Gauge>, pails: number, mine: boolean): View['parts'] => {
    const say = (name: string, mark: number | null): string => (mark === null ? `No ${name} mark.` : `${name === 'high' ? 'High' : 'Low'} mark: ${mark} ${mark === 1 ? 'pail' : 'pails'}.`);
    const set = (marks: { high: number | null; low: number | null }) => () => ctx.send(MarksIntent, { entity: id, ...marks });
    const row = (name: 'high' | 'low', mark: number | null): Button[] => [
      ...(mark === null
        ? [{ text: 'Set it', press: set({ high, low, [name]: name === 'high' ? Math.min(MAX_PAILS, Math.max(pails, low ?? 0) + 8) : Math.max(1, Math.min(pails, high ?? MAX_PAILS) - 8) }) }]
        : [-8, -1, 1, 8].map((by) => ({ text: by > 0 ? `+${by}` : String(by), press: set({ high, low, [name]: Math.max(1, Math.min(MAX_PAILS, mark + by)) }) }))),
      ...(mark === null ? [] : [{ text: 'None', press: set({ high, low, [name]: null }) }]),
    ];
    return [
      `The water stands at ${pails} pails. 8 pails are a spit.`,
      say('high', high),
      ...(mine ? [row('high', high)] : []),
      say('low', low),
      ...(mine ? [row('low', low)] : []),
      'Its owner is told when the water crosses a mark, once a valley day for each.',
    ];
  };

  const window = ctx.panel({
    id: 'works:works',
    title: 'Works',
    position: 'top-right',
    mount(el) {
      const paint = painter(el, say);
      ctx.onFrame(() => {
        if (shown === null) return;
        const id = shown;
        const works = ctx.entity(id);
        const at = works?.position;
        const here = me()?.position;
        const w = works?.get(Works);
        const kind = w === undefined ? undefined : kinds.get(w.kind);
        // It was taken up, or the player walked off.
        if (w === undefined || kind === undefined || at === undefined || here === undefined || Math.max(Math.abs(at.x - here.x), Math.abs(at.y - here.y)) > 1) {
          shown = null;
          window.close();
          return;
        }
        if (performance.now() - asked > 2000) {
          asked = performance.now();
          void ctx.send(LookIntent, { entity: id });
        }
        const mine = me()?.get(Name)?.name === w.ownerName;
        const open = works?.get(Schedule)?.open;
        const hopper = works?.get(Hopper);
        const fish = works?.get(Pond);
        const eels = works?.get(Trap);
        const marks = works?.get(Gauge);
        const more = extras.map((add) => add({ x: at.x, y: at.y, mine, open }));
        const locked = more.some((m) => m.locked);
        paint({
          title: `${kind.name}, ${mine ? 'yours' : `owned by ${w.ownerName}`}`,
          parts: [
            ...(open === undefined ? [] : gate(id, open, mine && !locked)),
            ...(kind.turns === undefined ? [] : mill(id, hopper, mine)),
            ...(fish === undefined ? [] : pond(id, fish, mine)),
            ...(eels === undefined ? [] : trap(id, eels, mine)),
            ...(marks === undefined ? [] : gauge(id, marks, water.water(at.x, at.y)?.pails ?? 0, mine)),
            ...more.flatMap((m) => m.parts),
            ...(mine && !locked && (hopper?.gear ?? null) === null && (fish?.carp ?? 0) + (fish?.fry ?? 0) + (eels?.eels ?? 0) === 0 ? [[{ text: 'Take it up', press: () => ctx.send(TakeUpIntent, { entity: id }) }]] : []),
          ],
        }, fresh);
        fresh = false;
      });
      return undefined;
    },
  });
  ctx.onEntityClick((id) => {
    const works = ctx.entity(id);
    const at = works?.position;
    const here = me()?.position;
    if (at === undefined || here === undefined || works?.get(Works) === undefined) return false;
    // From further off the click walks there, as any click does.
    if (Math.max(Math.abs(at.x - here.x), Math.abs(at.y - here.y)) > 1) return false;
    show(id);
    return true;
  });
  return { extend: (add) => void extras.push(add) };
});
