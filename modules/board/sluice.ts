import type { ClientContext } from '@flagstone-engine/client';
import { Name } from '@flagstone-engine/sim';
import { Tradable } from '@flagstone-engine/trade/shared';
import type { z } from '@flagstone-engine/schema';
import type {} from '../ground/client.ts';
import type { Extra } from '../works/client.ts';
import type { Button, View } from '../ground/window.ts';
import { AgreeIntent, AgreementsEvent, type boardModule, OfferIntent } from './shared.ts';
import { byHand } from '../ground/touch.ts';

/** "open in watches 1 and 3", "closed all day". */
export function scheduleText(open: readonly boolean[]): string {
  const watches = open.flatMap((on, i) => (on ? [String(i + 1)] : []));
  if (watches.length === 0) return 'closed all day';
  if (watches.length === open.length) return 'open all day';
  const last = watches.pop() ?? '';
  return `open in watch${watches.length === 0 ? '' : 'es'} ${watches.length === 0 ? last : `${watches.join(', ')} and ${last}`}`;
}

/** What the board adds to a sluice's window, and its tab of agreements. */
export function sluice(
  ctx: ClientContext<typeof boardModule>,
  me: () => string | undefined,
  /** "3 days left" to a valley hour. */
  left: (until: number) => string,
): { extra(works: { readonly x: number; readonly y: number; readonly mine: boolean; readonly open: readonly boolean[] | undefined }): Extra; tab(): View['parts'] } {
  let known: z.output<typeof AgreementsEvent.schema> = { agreements: [], offers: [] };
  ctx.on(AgreementsEvent, (e) => {
    const own = me();
    const fresh = e.offers.find((o) => o.to === own && !known.offers.some((k) => k.x === o.x && k.y === o.y && k.from === o.from && k.open.join() === o.open.join()));
    if (fresh !== undefined) ctx.use('ground').tools.say(`${fresh.from} offers you a schedule for the sluice at ${fresh.x}, ${fresh.y}: ${scheduleText(fresh.open)}. ${byHand('Click the sluice, or face it and press F, to answer.', 'Tap the sluice to answer.')}`);
    known = e;
  });
  /** The schedule being made up for an agreed sluice, and which one it is for. */
  let draft: { key: string; open: readonly boolean[] } | undefined;

  /** Players who stand near enough to sign. */
  const beside = (x: number, y: number): string[] =>
    ctx.entities().flatMap((e) => {
      const name = e.get(Name)?.name;
      const at = e.position;
      return e.get(Tradable) !== undefined && name !== undefined && name !== me() && at !== undefined && Math.max(Math.abs(at.x - x), Math.abs(at.y - y)) <= ctx.config.signRange ? [name] : [];
    });

  const extra = ({ x, y, mine, open }: Parameters<ReturnType<typeof sluice>['extra']>[0]): Extra => {
    if (open === undefined) return { parts: [], locked: false };
    const own = me();
    const deal = known.agreements.find((a) => a.x === x && a.y === y);
    const offer = known.offers.find((o) => o.x === x && o.y === y);
    const parts: (string | readonly Button[])[] = [];
    if (deal !== undefined) parts.push(`An agreement of ${deal.owner} and ${deal.with}, ${left(deal.until)}. A change needs both within ${ctx.config.signRange} tiles.`);
    if (offer !== undefined && offer.to === own)
      parts.push(`${offer.from} offers: ${scheduleText(offer.open)}.`, [{ text: deal === undefined ? 'Sign the agreement' : 'Agree to the change', press: () => ctx.send(AgreeIntent, { x, y, open: [...offer.open] }) }]);
    else if (offer !== undefined && offer.from === own) parts.push(`You offered ${offer.to}: ${scheduleText(offer.open)}. It waits for an answer.`);
    if (deal === undefined && mine) {
      const near = beside(x, y);
      if (near.length > 0) parts.push(near.slice(0, 3).map((name) => ({ text: `Sign this with ${name}`, press: () => ctx.send(OfferIntent, { x, y, to: name, open: [...open] }) })));
      else parts.push(`With a neighbour within ${ctx.config.signRange} tiles you can sign an agreement on this schedule.`);
    }
    if (deal !== undefined && (deal.owner === own || deal.with === own)) {
      const key = `${x},${y} ${open.join()}`;
      const wanted = draft?.key === key ? draft.open : open;
      const other = deal.owner === own ? deal.with : deal.owner;
      parts.push(
        'A change to offer:',
        wanted.map((on, i) => ({
          text: `${i + 1}: ${on ? 'open' : 'closed'}`,
          tint: on ? ('open' as const) : ('closed' as const),
          press: () => {
            draft = { key, open: wanted.map((o, j) => (j === i ? !o : o)) };
            return Promise.resolve({ ok: true as const });
          },
        })),
        [{ text: `Offer it to ${other}`, off: wanted.every((on, i) => on === open[i]), press: () => ctx.send(OfferIntent, { x, y, to: other, open: [...wanted] }) }],
      );
    }
    return { parts, locked: deal !== undefined };
  };
  return {
    extra,
    tab: () => [
      ...(known.agreements.length === 0 ? ['No sluice is under an agreement.'] : known.agreements.map((a) => `${a.owner} and ${a.with}, on the sluice ${a.where}. ${left(a.until)}.`)),
      `The owner of a sluice signs one with a neighbour in the sluice's window. It stands for ${ctx.config.agreementDays} days.`,
    ],
  };
}
