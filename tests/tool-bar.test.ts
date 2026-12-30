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
