import type { IntentResult } from '@flagstone-engine/sim';

/** A small window: a title, lines about it, and rows of buttons. */
export interface View {
  readonly title: string;
  readonly parts: readonly (string | readonly Button[])[];
}
export interface Button {
  readonly text: string;
  readonly press: () => Promise<IntentResult>;
  /** What another player's works shows, but does not let them do. */
  readonly off?: boolean;
  /** The colour of a button that stands for a state. */
  readonly tint?: 'open' | 'closed';
  /** The one that counts now. */
  readonly now?: boolean;
}

/**
 * Shows views in an element, and leaves it alone while nothing changed, so a
 * button keeps its focus. `fresh` says the window was just opened: then its
 * first button gets the focus, and the keyboard is enough to use it.
 */
export function painter(el: HTMLElement, answered: (r: IntentResult) => void): (view: View, fresh: boolean) => void {
  el.classList.add('ws-paper');
  el.style.cssText = 'min-width:260px;max-width:380px;display:flex;flex-direction:column;gap:10px';
  let last = '';
  let shown: View = { title: '', parts: [] };
  return (view, fresh) => {
    shown = view;
    const key = JSON.stringify(view);
    if (key === last && !fresh) return;
    last = key;
    const focused = [...el.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
    const title = document.createElement('strong');
    title.textContent = view.title;
    el.replaceChildren(title);
    view.parts.forEach((part, p) => {
      const box = document.createElement('div');
      if (typeof part === 'string') box.textContent = part;
      else {
        box.style.cssText = 'display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:6px';
        part.forEach((button, b) => {
          const it = document.createElement('button');
          it.type = 'button';
          it.className = ['ws-button', ...(button.now === true ? ['ws-now'] : []), ...(button.tint === undefined ? [] : [`ws-${button.tint}`])].join(' ');
          it.textContent = button.text;
          if (button.tint !== undefined) it.setAttribute('aria-pressed', String(button.tint === 'open'));
          it.disabled = button.off === true;
          if (it.disabled && button.tint === undefined) it.style.opacity = '0.5';
          it.addEventListener('click', () => {
            // The view of now: it may have changed in what its words do not show.
            const now = shown.parts[p];
            if (typeof now === 'object') void now[b]?.press().then(answered);
          });
          box.append(it);
        });
      }
      el.append(box);
    });
    const buttons = [...el.querySelectorAll('button')].filter((b) => !b.disabled);
    if (fresh) (buttons.find((b) => b.classList.contains('ws-now')) ?? buttons[0])?.focus();
    else if (focused >= 0) (el.querySelectorAll('button')[focused] ?? buttons[0])?.focus();
  };
}
