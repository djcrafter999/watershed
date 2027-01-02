/**
 * The look of the game's panels: ink on parchment, framed in dark wood. The
 * engine's own windows (bag, shop, talk) get the same frame and a dark page,
 * because the colours of their text are made for one.
 */
const CSS = `
.ws-paper { background: #efe5c8; color: #35271a; }
.tw-hud.ws-paper:empty { display: none; }
.tw-hud.ws-paper { border: 2px solid #4a3421; border-radius: 4px; box-shadow: inset 0 0 0 2px #efe5c8, inset 0 0 0 3px #c3ab7c, 0 2px 8px #0006; }
.tw-panels .tw-window { background: #2c2118f5; border: 2px solid #1f160e; border-radius: 5px; box-shadow: inset 0 0 0 1px #8a6d45, 0 6px 20px #0008; }
.tw-panels .tw-window-title { background: #5a3f28; color: #f7e9c6; border-bottom: 1px solid #1f160e; border-radius: 3px 3px 0 0; padding: 5px 10px; font: 600 15px Georgia, 'Times New Roman', serif; }
.tw-panels .tw-window-title button { color: #e2c994; padding: 0 4px; }
.tw-panels .tw-window-body { box-sizing: border-box; padding: 8px 10px; }
.tw-panels .tw-window-body:has(.ws-paper), .tw-panels .tw-window-body.ws-paper { background: #efe5c8; border-radius: 0 0 3px 3px; padding: 12px 14px; }
/* Nothing is written smaller than 13 pixels, but for the counts and names in the bag's small squares. */
.tw-panels, .tw-panels .tw-chat { font-size: 14px; }
.tw-panels button, .tw-panels input { font: inherit; }
.tw-panels .tw-window-title button { font-size: 17px; }
.tw-panels [data-panel="building"], .tw-panels [style*="calc(11px"] { font-size: 14px !important; }
.tw-panels [style*="calc(10px"] { font-size: 13px !important; font-weight: 600; }
.tw-panels [style*="calc(9px"] { font-size: 11px !important; line-height: 1.1; text-align: center; color: #b9a98a !important; }
.tw-panels [data-panel="quests:tracker"] { background: #2c2118e6 !important; }
.tw-panels .tw-chat-input::placeholder { color: #c9b78f; opacity: 1; }
.tw-panels :focus-visible:not(.tw-window) { outline: 3px solid #ffd35c; outline-offset: 1px; box-shadow: 0 0 0 5px #1d1719; }
.tw-panels .tw-window:focus { outline: none; }
.ws-paper strong { font-family: Georgia, 'Times New Roman', serif; font-size: 15px; }
.ws-row { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 6px; }
.ws-button { padding: 4px 10px; border: 1px solid #8a6d45; border-radius: 3px; background: #f8f0d8; color: #35271a; font: inherit; cursor: pointer; }
.ws-button:hover:not(:disabled) { background: #fff9e6; }
.ws-button:disabled { cursor: default; }
.tw-panels .ws-button:focus-visible { outline: 3px solid #1f5f8c; box-shadow: none; }
.ws-button.ws-now { border-color: #35271a; background: #e3c98f; box-shadow: inset 0 -2px 0 #a4502f; }
.ws-button.ws-open { background: #a9d2e6; }
.ws-button.ws-closed { background: #d9b98c; }
.ws-button canvas { display: block; margin: 0 auto 2px; }
.ws-faint { color: #6d5838; }
.ws-new { color: #9c3a1c; }
.tw-chat .tw-chat-tabs button { background: #2c2118cc; border-color: #1f160e; color: #d9c59a; }
.tw-chat .tw-chat-tabs button.active { background: #5a3f28; color: #fff3d2; }
.tw-chat .tw-chat-log { background: #2c2118d0; }
.tw-chat .tw-chat-input { background: #2c2118e6; border-color: #8a6d45; }
/* A touch screen has no keys: buttons for what only a key opens stand in place of the line that names them. */
.ws-row.ws-touch { display: none; margin-top: 5px; }
@media (pointer: coarse) {
  .ws-row.ws-touch { display: flex; }
  .ws-touch > .ws-button { flex: 1 1 0; min-height: 36px; }
  /* A tap leaves the button hovered: it still shows that it is on. */
  .ws-touch > .ws-button.ws-now:hover { background: #e3c98f; }
  .ws-keys { display: none; }
  /* On a short page the day and the hints reach down to the tool bar, and lie under it. */
  .ws-bar { position: relative; z-index: 1; }
  /* The map and the news end above these buttons, which are 110 pixels from the foot of the page, so the same button closes them. */
  .tw-dock-center:has([data-panel="board:board"]:not([hidden]), [data-panel="away:list"]:not([hidden])) { top: calc(50% - 39px); max-height: calc(100% - 142px); }
}
/* A phone held upright: rows of buttons wrap, and the tool bar and the board take the page's width. */
@media (max-width: 700px) {
  .ws-row { display: flex; flex-wrap: wrap; }
  .ws-row > .ws-button { flex: 1 0 auto; }
  .ws-bar { width: calc(100vw - 16px); }
  .ws-wide { width: calc(100vw - 52px); }
}
`;
/**
 * ENGINE-GAP: https://github.com/djcrafter999/watershed/issues/23. A long
 * window at the top right, such as the build window, covers the bag. It ends above the bag
 * here while that is open. Remove when the engine keeps the two apart.
 */
const ABOVE_BAG = `
.tw-panels:has(.tw-dock-bottom-right .tw-window:not([hidden])) .tw-dock-top-right { max-height: calc(100vh - 430px) !important; }
`;
const ID = 'watershed-paper';

/** Puts the look on the page, once. */
export function layPaper(): void {
  if (document.getElementById(ID) !== null) return;
  const style = document.createElement('style');
  style.id = ID;
  style.textContent = CSS + ABOVE_BAG;
  document.head.append(style);
}
