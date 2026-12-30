import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { windowKeys } from '../modules/ground/keys.ts';

/** As much of a page as the keys of the windows touch. */
class Element {
  hidden = true;
  isConnected = true;
  tabIndex = 0;
  readonly button = { click: () => this.set(true) };
  matches = (): boolean => true;
  contains = (e: unknown): boolean => e === this;
  querySelector = (): unknown => this.button;
  focus(): void {
    page.activeElement = this;
  }
  set(hidden: boolean): void {
    this.hidden = hidden;
    seen([{ target: this }]);
  }
}
class Input extends Element {}
const page = { activeElement: undefined as unknown, querySelector: (): unknown => ({}) };
let seen: (records: { target: Element }[]) => void = () => undefined;
let escape = (): void => undefined;

beforeEach(() => {
  page.activeElement = undefined;
  vi.stubGlobal('document', page);
  vi.stubGlobal('HTMLElement', Element);
  vi.stubGlobal('HTMLInputElement', Input);
  vi.stubGlobal('MutationObserver', class {
    constructor(f: typeof seen) {
      seen = f;
    }
    observe(): void {}
  });
  const ctx: Parameters<typeof windowKeys>[0] = {
    bind: (code, _label, press) => {
      if (code === 'Escape') escape = press;
    },
    onFrame: (draw) => draw(0),
  };
  windowKeys(ctx);
});
afterEach(() => vi.unstubAllGlobals());

test('a window that opens takes the focus, but not from somebody who writes', () => {
  const [bag, shop, chat] = [new Element(), new Element(), new Input()];
  bag.set(false);
  expect(page.activeElement).toBe(bag);
  chat.focus();
  shop.set(false);
  expect(page.activeElement).toBe(chat);
});

test('Escape closes the window with the focus, and then the one opened last', () => {
  const [bag, shop, talk] = [new Element(), new Element(), new Element()];
  for (const w of [bag, shop, talk]) w.set(false);
  bag.focus();
  escape();
  expect([bag, shop, talk].map((w) => w.hidden)).toEqual([true, false, false]);
  page.activeElement = undefined;
  escape();
  expect([shop, talk].map((w) => w.hidden)).toEqual([false, true]);
  escape();
  escape();
  expect(shop.hidden).toBe(true);
});
