import type { ClientContext } from '@flagstone-engine/client';
import type { groundModule } from './shared.ts';

const WINDOW = '.tw-panels .tw-window';
const isOpen = (w: HTMLElement): boolean => w.isConnected && !w.hidden;

/**
 * ENGINE-GAP: https://github.com/djcrafter999/watershed/issues/17. The
 * engine's windows take no focus when they open. Here the focus goes to a
 * window that opens, so that Tab goes on inside it. Remove when the engine
 * does. Escape is the engine's: it closes the window opened last.
 */
export function windowKeys(ctx: Pick<ClientContext<typeof groundModule>, 'onFrame'>): void {
  const changed = (w: HTMLElement): void => {
    if (!isOpen(w)) return;
    const at = document.activeElement;
    // Who is writing goes on writing, and a window that chose a button of its own keeps it.
    if (at instanceof HTMLInputElement || w.contains(at)) return;
    w.tabIndex = -1;
    w.focus({ preventScroll: true });
  };
  let watching = false;
  ctx.onFrame(() => {
    const root = watching ? null : document.querySelector('.tw-panels');
    if (root === null) return;
    watching = true;
    new MutationObserver((records) => {
      for (const { target } of records) if (target instanceof HTMLElement && target.matches(WINDOW)) changed(target);
    }).observe(root, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  });
}
