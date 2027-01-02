import { defineClient } from '@flagstone-engine/client';
import { Flags } from '@flagstone-engine/flags/shared';
import { Bag } from '@flagstone-engine/inventory/shared';
import type {} from '@flagstone-engine/quests/client';
import { Name } from '@flagstone-engine/sim';
import { EARTH } from '../ground/shared.ts';
import type {} from '../ground/client.ts';
import { wantsStill } from '../ground/still.ts';
import { byHand } from '../ground/touch.ts';
import type {} from '../survey/client.ts';
import type {} from '../tenancy/client.ts';
import { TENANCY_HELD } from '../tenancy/shared.ts';
import { finished, type Guide, guideItems, hinter, pointer, type Standing } from './guide.ts';
import { BANK, GATE, GuideEvent, lessonsModule, LEVEL, NEIGHBOUR, SEED_GIVEN, WET_DRY } from './shared.ts';

/** Within this many tiles of a lesson's place the player is there; from further off an arrow points to it. */
const THERE = 7;
const LESSONS: ReadonlySet<string> = new Set([LEVEL, BANK, WET_DRY, GATE, NEIGHBOUR]);
/** Nearer than this to the miller no arrow is needed. */
const BESIDE = 4;
const LOOK_MS = 250;

/** What a new player needs in the first minutes: a hint the first time a thing matters, and marks on the Lesson Ground. */
export const lessons = defineClient(lessonsModule, (ctx) => {
  const ground = ctx.use('ground');
  const quests = ctx.use('quests');
  const survey = ctx.use('survey');
  const tenancy = ctx.use('tenancy');
  let guides: readonly Guide[] = [];
  let miller: { readonly x: number; readonly y: number } | null = null;
  ctx.on(GuideEvent, (e) => {
    ({ guides, miller } = e);
  });

  const place = () => {
    const id = ctx.self();
    return id === null ? undefined : ctx.where(id);
  };
  /** The lesson under way, while the player still has something of it to do. */
  const current = (): Guide | undefined => {
    const active = quests.active();
    return guides.find((g) => active.includes(g.quest) && quests.objectives(g.quest).some((o) => o.current < o.needed));
  };
  /** A lesson that only the miller has to hear of. */
  const ready = (): string | undefined => quests.active().find((id) => LESSONS.has(id) && quests.objectives(id).every((o) => o.current >= o.needed));
  const near = (guide: Guide, at: { readonly x: number; readonly y: number }): boolean => Math.hypot(guide.at.x - at.x, guide.at.y - at.y) <= THERE;

  ctx.effect({
    id: 'lessons:guide',
    slot: 'world',
    order: 60,
    draw: () => {
      const guide = current();
      const at = place();
      if (at === undefined) return [];
      if (guide === undefined) {
        const over = ready();
        // The later lessons end wherever the tenancy is: no arrow follows the player about there.
        if (miller === null || (over !== LEVEL && over !== BANK) || Math.hypot(miller.x - at.x, miller.y - at.y) <= BESIDE) return [];
        return pointer(at, miller);
      }
      const marks = guideItems(guide, ground.height, wantsStill() ? null : performance.now() / 1000);
      return near(guide, at) ? marks : [...marks, ...pointer(at, guide.at)];
    },
  });

  const standing = (): Standing | undefined => {
    const id = ctx.self();
    const at = place();
    const me = id === null ? undefined : ctx.entity(id);
    const flags = me?.get(Flags);
    if (at === undefined || flags === undefined || guides.length === 0) return undefined;
    const guide = current();
    const worked = guide?.marks.filter((m) => finished(m, ground.height(m.x, m.y))).length ?? 0;
    return {
      done: flags.values['watershed:lessons_done'] ?? 0,
      quest: guide?.quest,
      busy: quests.active().length > 0,
      there: guide !== undefined && near(guide, at),
      tool: ground.tools.chosen(),
      earth: (me?.get(Bag)?.slots ?? []).reduce((n, s) => n + (s?.item === EARTH ? s.count : 0), 0),
      worked,
      left: (guide?.marks.length ?? 0) - worked,
      heights: survey.shown(),
      ready: ready() !== undefined,
      landless: quests.active().includes(WET_DRY) && (flags.values[TENANCY_HELD] ?? 0) === 0,
      sowing: quests.active().includes(WET_DRY) && flags.values[SEED_GIVEN] === 1 && ready() === undefined,
      home: tenancy.mine(Math.round(at.x), Math.round(at.y)),
    };
  };

  /** The hints a character is done with, kept in the browser: at worst one comes twice on another machine. */
  const hintsOf = (name: string) => {
    const key = `watershed.hints.${name}`;
    let seen = new Set<string>();
    try {
      const kept: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (Array.isArray(kept)) seen = new Set(kept.map(String));
    } catch {
      // No storage, or something else in it: every hint is new.
    }
    return hinter(seen, () => {
      try {
        localStorage.setItem(key, JSON.stringify([...seen]));
      } catch {
        // Private mode: the hints come again next time.
      }
    });
  };
  ctx.panel({
    id: 'lessons:hint',
    title: 'Hint',
    hud: true,
    position: 'top-left',
    mount(el) {
      el.classList.add('ws-paper');
      el.setAttribute('role', 'status');
      el.style.cssText = 'padding:10px 14px;max-width:290px;font-size:15px;line-height:1.4;font-weight:600;display:none';
      let next: ReturnType<typeof hinter> | undefined;
      let looked = 0;
      let last = '';
      ctx.onFrame(() => {
        const now = performance.now();
        if (now - looked < LOOK_MS) return;
        looked = now;
        const id = ctx.self();
        const name = id === null ? undefined : ctx.entity(id)?.get(Name)?.name;
        const s = standing();
        if (name === undefined || s === undefined) return;
        next ??= hintsOf(name);
        const hint = next(s, now);
        const text = hint === undefined ? '' : byHand(hint.text, hint.touch ?? hint.text);
        if (text === last) return;
        last = text;
        el.textContent = text;
        el.style.display = text === '' ? 'none' : 'block';
      });
      return undefined;
    },
  });
  return {};
});
