import type { ClientContext } from '@flagstone-engine/client';
import type { groundModule } from './shared.ts';

const WINDOW = '.tw-panels .tw-window';
const isOpen = (w: HTMLElement): boolean => w.isConnected && !w.hidden;

/**
 * ENGINE-GAP: https://github.com/djcrafter999/watershed/issues/17. The
 * engine's windows take no focus when they open and no key closes them. Here
 * the focus goes to a window that opens, so that Tab goes on inside it, and
 * Escape closes the window that has the focus, or else the one opened last.
 * Remove when the engine does both.
 */
export function windowKeys(ctx: Pick<ClientContext<typeof groundModule>, 'bind' | 'onFrame'>): void {
  /** Windows in the order they were opened. */
  let opened: HTMLElement[] = [];
  ctx.bind('Escape', 'Close the window', () => {
    const open = opened.filter(isOpen);
    const top = open.find((w) => w.contains(document.activeElement)) ?? open.at(-1);
    // Its own close button: the shop and the talk tell the server when they close.
    top?.querySelector<HTMLButtonElement>('.tw-window-title button')?.click();
  });
  const changed = (w: HTMLElement): void => {
    opened = opened.filter((o) => o !== w && isOpen(o));
    if (!isOpen(w)) return;
    opened.push(w);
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
