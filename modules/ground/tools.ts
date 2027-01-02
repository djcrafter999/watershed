import type { ClientContext } from '@flagstone-engine/client';
import { Bag } from '@flagstone-engine/inventory/shared';
import type { IntentResult } from '@flagstone-engine/sim';
import { layPaper } from './paper.ts';
import { EARTH, type GroundConfig, type groundModule, HAND_BARROW, WHEELBARROW } from './shared.ts';
import { byHand } from './touch.ts';

/** How long the bar shows a message. */
const SAY_MS = 7000;
/** The keys of the windows, which nothing else on the screen names. */
const KEYS = 'F use tool · R turn · E talk · I bag · L lessons · M map · H heights · U build · N news · Esc closes a window'
  // A key and its word stay on one line.
  .replace(/(\w) (\w)/g, '$1\u00a0$2');

const SLOTS = [1, 2, 3, 4, 5] as const;
/** One place on the tool bar. */
export interface Tool {
  /** 1 to 5: its key and its place. */
  readonly slot: (typeof SLOTS)[number];
  readonly name: string;
  /** What a click does, in a few words, under the bar while the tool is chosen. */
  readonly hint: string | (() => string);
  /** A frame of the item sheet. */
  readonly icon: { readonly sprite: string; readonly animation: string };
  /** The key pressed again while the tool is chosen: true keeps it chosen (another seed), false puts it away. */
  again?(): boolean;
  /** What to tell the player for a refusal's code; the ground's own words where this gives none. */
  refusal?(code: string): string | undefined;
  /** The tool used on a tile in reach. A refusal is told to the player. */
  use(tile: { readonly x: number; readonly y: number }): Promise<IntentResult> | undefined;
}
/** A button on the bar for what only a key opens. Touch screens show these in place of the line of keys. */
export interface TouchButton {
  readonly name: string;
  /** Does what the key does: opens it, or closes it when it is open. */
  press(): void;
  isOpen(): boolean;
}
export interface ToolBar {
  /** Puts a tool on the bar. Other modules add theirs in their setup. */
  add(tool: Tool): void;
  /** Adds a button for touch screens. */
  button(button: TouchButton): void;
  /** Chooses the tool of a slot, or puts it away when it is chosen already. */
  choose(slot: number): void;
  chosen(): number | null;
  /** Clicks beside the player are offered to `pass` first: true means the tile holds something the click is for, such as somebody to talk to, and the tool leaves it alone. */
  clicksPast(pass: (tile: { readonly x: number; readonly y: number }) => boolean): void;
  /** What a click beside the player does where no tool takes it: true when it was for the asked module. The F key clicks through this. */
  onClick(handler: (tile: { readonly x: number; readonly y: number }) => boolean): void;
  /** Clicks a tile beside the player, as the mouse does: the chosen tool first, then `onClick`. False when nothing took it. */
  click(tile: { readonly x: number; readonly y: number; readonly floor: number }): boolean;
  /** Tells the player something, over the bar for a few seconds. */
  say(line: string): void;
  /** Uses a slot's tool on a tile, as a click there does. */
  use(slot: number, tile: { readonly x: number; readonly y: number }): Promise<void>;
}

/**
 * The tool bar: keys 1 to 5 choose a tool; then a click on the player's own
 * tile or one beside it uses it there. Other clicks walk as ever.
 */
export function toolBar(
  ctx: Pick<ClientContext<typeof groundModule>, 'bind' | 'onTileClick' | 'panel' | 'self' | 'entity' | 'log' | 'icon' | 'onFrame'>,
  config: GroundConfig,
  refusal: (code: string) => string | undefined,
): ToolBar {
  const tools = new Map<number, Tool>();
  const buttons: TouchButton[] = [];
  let chosen: number | null = null;
  /** The engine's `log` goes to the browser's console, which no player sees. */
  let said = { line: '', until: 0, refusal: false };
  const say = (line: string, refusal = false): void => {
    said = { line, until: performance.now() + SAY_MS, refusal };
    ctx.log(line);
  };
  const choose = (slot: number): void => {
    const tool = tools.get(slot);
    if (tool === undefined) return;
    if (chosen !== slot) chosen = slot;
    else if (tool.again?.() !== true) chosen = null;
  };
  const past: ((tile: { readonly x: number; readonly y: number }) => boolean)[] = [];
  for (const slot of SLOTS)
    ctx.bind(`Digit${slot}`, `Tool ${slot}`, () => choose(slot));

  const use = async (slot: number, tile: { readonly x: number; readonly y: number }): Promise<void> => {
    const tool = tools.get(slot);
    const r = await tool?.use(tile);
    const why = r === undefined || r.ok ? undefined : (tool?.refusal?.(r.code) ?? refusal(r.code));
    if (why !== undefined) say(why, true);
    // What was refused before is out of date once something worked; other news stays.
    else if (r?.ok === true && said.refusal) said = { line: '', until: 0, refusal: false };
  };
  const others: ((tile: { readonly x: number; readonly y: number }) => boolean)[] = [];
  const clicked = (tile: { readonly x: number; readonly y: number; readonly floor: number }, button: 'primary' | 'secondary'): boolean => {
    const tool = chosen === null ? undefined : tools.get(chosen);
    const id = ctx.self();
    const at = id === null ? undefined : ctx.entity(id)?.position;
    if (tool === undefined || button !== 'primary' || at === undefined || tile.floor !== at.floor) return false;
    if (Math.max(Math.abs(tile.x - at.x), Math.abs(tile.y - at.y)) > 1) return false;
    if (past.some((pass) => pass(tile))) return false;
    void use(tool.slot, { x: tile.x, y: tile.y });
    return true;
  };
  ctx.onTileClick(clicked);

  const hint = (): string => {
    const h = chosen === null ? undefined : tools.get(chosen)?.hint;
    return (typeof h === 'function' ? h() : h) ?? byHand('Press 1 to 5 for a tool', 'Tap a tool to choose it');
  };
  /** Earth in the bag and the most that can be carried, as `2 / 6`. */
  const earth = (): string => {
    const id = ctx.self();
    const slots = (id === null ? undefined : ctx.entity(id)?.get(Bag))?.slots ?? [];
    const count = (item: string): number => slots.reduce((n, s) => n + (s?.item === item ? s.count : 0), 0);
    return `${count(EARTH)} / ${count(WHEELBARROW) > 0 ? config.carryWheelbarrow : count(HAND_BARROW) > 0 ? config.carryHandBarrow : config.carryBare}`;
  };

  ctx.panel({
    id: 'ground:tools',
    title: 'Tools',
    hud: true,
    position: 'bottom-right',
    mount(el) {
      layPaper();
      el.classList.add('ws-paper', 'ws-bar');
      el.style.cssText = 'padding:10px 12px;box-sizing:border-box';
      let last = '';
      // Kept between drawings, so that a finger on a button does not lose it.
      const touch = document.createElement('div');
      touch.className = 'ws-row ws-touch';
      const shown: { readonly it: TouchButton; readonly el: HTMLButtonElement }[] = [];
      ctx.onFrame(() => {
        for (const it of buttons.slice(shown.length)) {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = it.name;
          b.addEventListener('click', () => {
            b.blur();
            it.press();
          });
          touch.append(b);
          shown.push({ it, el: b });
        }
        for (const { it, el: b } of shown) {
          const open = String(it.isOpen());
          if (b.getAttribute('aria-pressed') === open) continue;
          b.setAttribute('aria-pressed', open);
          b.className = open === 'true' ? 'ws-button ws-now' : 'ws-button';
        }
        const line = performance.now() < said.until ? said.line : '';
        const key = `${chosen} ${tools.size} ${earth()} ${hint()} ${line}`;
        if (key === last) return;
        last = key;
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;gap:6px';
        for (const slot of SLOTS) {
          const tool = tools.get(slot);
          if (tool === undefined) continue;
          const b = document.createElement('button');
          const on = slot === chosen;
          b.dataset.tool = String(slot);
          b.setAttribute('aria-pressed', String(on));
          b.className = on ? 'ws-button ws-now' : 'ws-button';
          b.style.cssText = 'flex:0 1 68px;min-width:0;padding:5px 2px 4px;font-size:13px';
          const name = document.createElement('div');
          name.textContent = `${slot} ${tool.name}`;
          b.append(ctx.icon(tool.icon.sprite, tool.icon.animation, 28), name);
          b.addEventListener('click', () => {
            choose(slot);
            b.blur();
          });
          row.append(b);
        }
        const note = document.createElement('div');
        note.style.cssText = 'margin-top:6px;display:flex;justify-content:space-between;gap:12px';
        const carried = document.createElement('strong');
        carried.dataset.earth = earth();
        carried.textContent = `Earth ${earth()}`;
        const says = document.createElement('span');
        says.textContent = hint();
        note.append(says, carried);
        const keys = document.createElement('div');
        keys.className = 'ws-faint ws-keys';
        keys.style.cssText = 'margin-top:4px;max-width:364px;font-size:13px';
        keys.textContent = KEYS;
        const told = document.createElement('div');
        told.setAttribute('role', 'status');
        told.style.cssText = `margin-bottom:6px;max-width:364px;font-size:15px;font-weight:600;display:${line === '' ? 'none' : 'block'}`;
        told.textContent = line;
        el.replaceChildren(told, row, note, keys, touch);
      });
      return undefined;
    },
  });
  return { add: (tool) => tools.set(tool.slot, tool), button: (button) => void buttons.push(button), choose, clicksPast: (pass) => void past.push(pass), onClick: (handler) => void others.push(handler), click: (tile) => clicked(tile, 'primary') || others.some((take) => take(tile)), chosen: () => chosen, say: (line) => say(line), use };
}
