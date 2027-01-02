import { defineClient, type EffectItem } from '@flagstone-engine/client';
import { Name } from '@flagstone-engine/sim';
import type {} from '../crops/client.ts';
import type {} from '../ground/client.ts';
import type {} from '../tenancy/client.ts';
import type { Bounds } from '../ground/draw.ts';
import { MARKS_SPRITE, type Mark } from '../ground/marks.ts';
import { byHand } from '../ground/touch.ts';
import { FIT_MARKS, FITS, OTHERS, OWN, surveyItems, type SurveyView, TINTS } from './draw.ts';
import { ReadingEvent, readingText, ReadIntent, surveyModule } from './shared.ts';

/** The survey module's browser API. */
export interface SurveyClientApi {
  /** Is the overlay of heights on? */
  shown(): boolean;
}
declare module '@flagstone-engine/client' {
  interface ClientModuleApis {
    survey: SurveyClientApi;
  }
}

type Line = readonly [mark: Mark, tint: number, words: string];
/** What the tints and signs of the overlay mean: for the seed in hand, and without one. */
const SUITS: readonly Line[] = [[FIT_MARKS[0], FITS[0], 'On your land: the seed grows here'], [FIT_MARKS[1], FITS[1], 'It waits here'], [FIT_MARKS[2], FITS[2], 'It dies here']];
const WHOSE: readonly Line[] = [['own', OWN, 'Your work'], ['other', OTHERS, "Somebody else's work"], ['noticed', 0xff9a1f, 'Under a notice']];

export const survey = defineClient(surveyModule, (ctx): SurveyClientApi => {
  const ground = ctx.use('ground');
  const crops = ctx.use('crops');
  const tenancy = ctx.use('tenancy');
  ctx.on(ReadingEvent, (r) => ground.tools.say(readingText(r)));
  ground.tools.add({
    slot: 4,
    name: 'Staff',
    hint: byHand('Reads a tile; H shows all heights', 'Reads a tile; Heights shows all'),
    icon: { sprite: 'watershed:items', animation: 'survey_staff' },
    use: (at) => ctx.send(ReadIntent, at),
    refusal: (code) => (code === 'no_staff' ? 'You have no survey staff. Wat Pellow sells them, in the yard east of the mill.' : undefined),
  });

  let shown = false;
  // The plan's L opens the engine's quest log (docs/engine-notes.md).
  const toggle = (): void => {
    shown = !shown;
  };
  ctx.bind('KeyH', 'Show heights', toggle);
  ground.tools.button({ name: 'Heights', press: toggle, isOpen: () => shown });
  const me = (): string | undefined => {
    const id = ctx.self();
    return id === null ? undefined : ctx.entity(id)?.get(Name)?.name;
  };
  let drawn: { key: string; tints: EffectItem[]; numbers: EffectItem[] } = { key: '', tints: [], numbers: [] };
  const look = (b: Bounds): typeof drawn => {
    const own = me();
    const view: SurveyView = {
      height: ground.height,
      whose: (x, y) => {
        const hand = ground.hand(x, y);
        return hand === undefined ? undefined : hand === own ? 'own' : 'other';
      },
      fit: (x, y) => (tenancy.mine(x, y) ? crops.fit(x, y) : undefined),
    };
    // How well the tenancy suits the seed goes by the water, which moves: it is worked out once a second.
    const sown = ground.tools.chosen() === 3 ? Math.floor(performance.now() / 1000) : '';
    const key = `${ground.version()} ${b.x0} ${b.y0} ${b.x1} ${b.y1} ${own} ${sown}`;
    if (key !== drawn.key) {
      const items = surveyItems(view, b);
      drawn = { key, tints: items.filter((i) => i.kind === 'rect'), numbers: items.filter((i) => i.kind !== 'rect') };
    }
    return drawn;
  };
  // The tints lie on the ground and the water, under the crops and their signs; the numbers over everything.
  ctx.effect({ id: 'survey:tints', slot: 'world', order: TINTS, draw: ({ bounds }) => (shown ? look(bounds).tints : []) });
  ctx.effect({ id: 'survey:heights', slot: 'world', order: 50, draw: ({ bounds }) => (shown ? look(bounds).numbers : []) });
  ctx.panel({
    id: 'survey:key',
    title: 'Heights',
    hud: true,
    position: 'top-left',
    mount(el) {
      el.classList.add('ws-paper');
      el.style.cssText = 'padding:8px 14px;display:none';
      let last: readonly Line[] | undefined;
      ctx.onFrame(() => {
        const lines = !shown ? undefined : ground.tools.chosen() === 3 ? SUITS : WHOSE;
        if (lines === last) return;
        last = lines;
        el.style.display = lines === undefined ? 'none' : 'block';
        el.replaceChildren(
          ...(lines ?? []).map(([sign, tint, words]) => {
            const row = document.createElement('div');
            row.style.cssText = 'display:flex;align-items:center;gap:8px;margin:3px 0';
            const icon = ctx.icon(MARKS_SPRITE, sign, 32);
            icon.style.background = `#${tint.toString(16).padStart(6, '0')}`;
            row.append(icon, words);
            return row;
          }),
        );
      });
      return undefined;
    },
  });
  return { shown: () => shown };
});
