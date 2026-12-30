import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { windowKeys } from '../modules/ground/keys.ts';

/** As much of a page as the keys of the windows touch. */
class Element {
  hidden = true;
  isConnected = true;
  tabIndex = 0;
  matches = (): boolean => true;
  contains = (e: unknown): boolean => e === this;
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
  windowKeys({ onFrame: (draw) => draw(0) });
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
