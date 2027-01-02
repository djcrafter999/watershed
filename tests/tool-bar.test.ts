import { expect, test, vi } from 'vitest';
import { GroundConfigSchema } from '../modules/ground/shared.ts';
import { toolBar } from '../modules/ground/tools.ts';

type Click = (tile: { x: number; y: number; floor: number }, button: 'primary' | 'secondary') => boolean;

test('a tool leaves a click beside the player alone when the tile holds somebody to talk to', () => {
  let click: Click = () => false;
  const ctx = {
    bind: () => undefined,
    onTileClick: (handler: Click) => {
      click = handler;
    },
    panel: () => undefined,
    self: () => 1,
    entity: () => ({ position: { x: 5, y: 5, floor: 0 } }),
    log: () => undefined,
  };
  const bar = toolBar(ctx as never, GroundConfigSchema.parse({}), () => undefined);
  const dug: unknown[] = [];
  bar.add({
    slot: 1,
    name: 'Spade',
    hint: '',
    icon: { sprite: '', animation: '' },
    use: (at) => {
      dug.push(at);
      return undefined;
    },
  });
  bar.choose(1);
  bar.clicksPast(({ x, y }) => x === 4 && y === 5);
  expect(click({ x: 4, y: 5, floor: 0 }, 'primary')).toBe(false);
  expect(dug).toEqual([]);
  expect(click({ x: 6, y: 5, floor: 0 }, 'primary')).toBe(true);
  expect(dug).toEqual([{ x: 6, y: 5 }]);
});

test('a refusal goes once something worked, and other news stays', async () => {
  const frames: (() => void)[] = [];
  const texts: string[] = [];
  const el = (): Record<string, unknown> => ({ style: {}, dataset: {}, classList: { add: () => undefined }, setAttribute: () => undefined, addEventListener: () => undefined, append: () => undefined });
  vi.stubGlobal('document', { createElement: el, getElementById: () => ({}), head: { append: () => undefined } });
  const root = { ...el(), replaceChildren: (told: { textContent: string }) => void texts.push(told.textContent) };
  const ctx = {
    bind: () => undefined,
    onTileClick: () => undefined,
    panel: ({ mount }: { mount(el: unknown): void }) => mount(root),
    onFrame: (frame: () => void) => void frames.push(frame),
    icon: () => ({}),
    self: () => null,
    log: () => undefined,
  };
  const bar = toolBar(ctx as never, GroundConfigSchema.parse({}), () => 'Something is in the way.');
  let answer: { ok: true } | { ok: false; code: string } = { ok: false, code: 'blocked' };
  bar.add({ slot: 1, name: 'Spade', hint: '', icon: { sprite: '', animation: '' }, use: () => Promise.resolve(answer) });
  const told = async (): Promise<string | undefined> => {
    await bar.use(1, { x: 1, y: 1 });
    for (const frame of frames) frame();
    return texts.at(-1);
  };
  expect(await told()).toBe('Something is in the way.');
  answer = { ok: true };
  expect(await told()).toBe('');
  bar.say('Height 14, dry.');
  expect(await told()).toBe('Height 14, dry.');
  vi.unstubAllGlobals();
});

test('a touch button opens and closes what its key does, and shows whether it is open', () => {
  type El = { textContent?: string; className?: string; children: El[]; attributes: Map<string, string>; click?: () => void };
  const el = () => {
    const it: El = { children: [], attributes: new Map() };
    return Object.assign(it, {
      style: {},
      dataset: {},
      classList: { add: () => undefined },
      setAttribute: (name: string, value: string) => void it.attributes.set(name, value),
      getAttribute: (name: string) => it.attributes.get(name) ?? null,
      addEventListener: (_: string, listener: () => void) => void (it.click = listener),
      append: (...more: El[]) => void it.children.push(...more),
      replaceChildren: (...all: El[]) => void (it.children = all),
      blur: () => undefined,
    });
  };
  vi.stubGlobal('document', { createElement: el, getElementById: () => ({}), head: { append: () => undefined } });
  const frames: (() => void)[] = [];
  const root = el();
  const ctx = {
    bind: () => undefined,
    onTileClick: () => undefined,
    panel: ({ mount }: { mount(el: unknown): void }) => mount(root),
    onFrame: (frame: () => void) => void frames.push(frame),
    self: () => null,
  };
  const bar = toolBar(ctx as never, GroundConfigSchema.parse({}), () => undefined);
  let open = false;
  bar.button({
    name: 'Map',
    press: () => {
      open = !open;
    },
    isOpen: () => open,
  });
  const draw = (): El | undefined => {
    for (const frame of frames) frame();
    return root.children.find((c) => c.className?.includes('ws-touch'))?.children[0];
  };
  const button = draw();
  expect(button?.textContent).toBe('Map');
  for (const now of [false, true, false]) {
    expect(draw()).toBe(button);
    expect(open).toBe(now);
    expect(button?.attributes.get('aria-pressed')).toBe(String(now));
    button?.click?.();
  }
  vi.unstubAllGlobals();
});

test('words follow the screen: what to tap on a touch screen, else the keys', async () => {
  for (const coarse of [true, false]) {
    vi.resetModules();
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: coarse && query === '(pointer: coarse)' }));
    const { refusal } = await import('../modules/ground/client.ts');
    expect(refusal('no_earth')).toBe(`You have no earth to tip. ${coarse ? 'Tap the spade' : 'Press 1'} and dig some.`);
  }
  vi.unstubAllGlobals();
});
