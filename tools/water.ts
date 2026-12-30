import { writeFileSync } from 'node:fs';
import { type Frame, noise, sheet } from './pixels.ts';

/**
 * Draws content/sprites/water.png: what lies on the water, in rows of four,
 * one for each way (south, east, north, west; modules/water/shared.ts):
 *   0 to 2   flow marks, slow, quick and fast
 *   3 to 6   foam below a drop, four frames in turn
 *   7 and 8  the soft edge where water meets land on that side
 *   node tools/water.ts
 */
const ROWS = 9;
type Put = (along: number, across: number, color: string) => void;
/** `along` runs the way of the frame from 0 to 15, `across` from side to side. */
const turned = (f: Frame, way: number): Put => (along, across, color) => {
  const [x, y] = [[across, along], [along, across], [across, 15 - along], [15 - along, across]][way] ?? [0, 0];
  f.set(x, y, color);
};
const PALE = '#eef9ffe0';
const FAINT = '#dff2fc90';

function mark(put: Put, speed: number): void {
  // A chevron: a longer tail and a second line for quicker water.
  const arms = 2 + (speed > 0 ? 1 : 0);
  for (let k = 0; k <= arms; k++) {
    put(9 - k, 7 - k, k === 0 ? PALE : k === arms ? FAINT : PALE);
    put(9 - k, 8 + k, k === 0 ? PALE : k === arms ? FAINT : PALE);
  }
  for (let k = 1; k <= speed * 2; k++) {
    put(8 - k, 7, FAINT);
    put(8 - k, 8, FAINT);
  }
}
function foam(put: Put, turn: number): void {
  // The low tile's near edge churns, and flecks run on from it.
  for (let across = 0; across < 16; across++) {
    const reach = 2 + Math.floor(noise(across >> 1, turn, 71) * 3);
    for (let along = 0; along < reach; along++) put(along, across, along === reach - 1 ? '#d8effad0' : '#fbfeffff');
    if (noise(across, turn, 72) > 0.8) put(5 + Math.floor(noise(across, turn, 73) * 4), across, '#f2fbffc0');
  }
}
function edge(put: Put, variant: number): void {
  // The last pixels towards the land: wet sand, broken, then a thin pale line.
  for (let across = 0; across < 16; across++) {
    const deep = 1 + Math.floor(noise(across >> 1, variant, 81) * 2);
    for (let k = 0; k < deep; k++) put(15 - k, across, '#7d8a5cd0');
    put(15 - deep, across, noise(across, variant, 82) > 0.35 ? '#d6eef8a0' : '#d6eef840');
  }
}
const art = sheet(ROWS * 4, { columns: 4 });
for (let row = 0; row < ROWS; row++)
  for (let way = 0; way < 4; way++) {
    const put = turned(art.frame(row * 4 + way), way);
    if (row < 3) mark(put, row);
    else if (row < 7) foam(put, row - 3);
    else edge(put, row - 7);
  }
art.save('content/sprites/water.png');
const animations = { idle: { frames: [0], ms: 1000 } };
writeFileSync('content/sprites/water.sprite.json', `${JSON.stringify({ image: 'water.png', frameWidth: 32, frameHeight: 32, anchor: { x: 0.5, y: 0.5 }, animations }, null, 2)}\n`);
