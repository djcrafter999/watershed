import type { z } from '@flagstone-engine/schema';
import { CELL, type MapEvent, readCell } from './shared.ts';

export type Chart = z.output<typeof MapEvent.schema>;
/** Low to high ground, and film to deep water. */
const LAND = ['#5d8a4a', '#76a05a', '#94b56c', '#b3c987', '#d3dfae'] as const;
const WATER = ['#86bfe0', '#4f9ad0', '#2a6db2', '#153f7d'] as const;
const PLOTS = { mine: '#ffd23d', held: '#1a1712', fallow: '#a81f10', free: '#1a1712aa' } as const;
/** Told apart by shape too: a plot somebody holds is filled, a fallow one crossed, a free one empty. */
const HELD = '#fbf3dc';
/** Canvas dots along the side of one square: about twice what is shown, for sharp letters. */
const DOTS = 8;
const LETTERS = 27;

/** Paints the valley map, with the player where it stands. */
export function paintChart(canvas: HTMLCanvasElement, chart: Chart, me: { readonly x: number; readonly y: number } | undefined): void {
  const wide = Math.ceil(chart.width / CELL);
  const high = Math.ceil(chart.height / CELL);
  canvas.width = wide * DOTS;
  canvas.height = high * DOTS;
  const g = canvas.getContext('2d');
  if (g === null) return;
  for (let y = 0; y < high; y++)
    for (let x = 0; x < wide; x++) {
      const { band, water } = readCell(chart.cells, y * wide + x);
      g.fillStyle = (water === 0 ? LAND[band] : WATER[water - 1]) ?? LAND[0];
      g.fillRect(x * DOTS, y * DOTS, DOTS, DOTS);
    }
  const dot = DOTS / CELL;
  // The player's own last, over its neighbours' edges.
  for (const p of [...chart.plots].sort((a, b) => Number(a.state === 'mine') - Number(b.state === 'mine'))) {
    const [x, y, w, h] = [p.x * dot + 0.5, p.y * dot + 0.5, p.w * dot - 1, p.h * dot - 1];
    if (p.state === 'held') {
      g.fillStyle = HELD;
      g.fillRect(x, y, w, h);
    }
    if (p.state === 'mine') {
      // A dark edge under the yellow one, which is lost on pale ground.
      g.strokeStyle = PLOTS.held;
      g.lineWidth = 10;
      g.strokeRect(x, y, w, h);
    }
    g.strokeStyle = PLOTS[p.state];
    g.lineWidth = p.state === 'mine' ? 6 : p.state === 'fallow' ? 4 : 2;
    g.beginPath();
    g.rect(x, y, w, h);
    if (p.state === 'fallow') {
      g.moveTo(x, y);
      g.lineTo(x + w, y + h);
      g.moveTo(x + w, y);
      g.lineTo(x, y + h);
    }
    g.stroke();
  }
  g.font = `600 ${LETTERS}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.lineWidth = 6;
  g.strokeStyle = '#1a1712';
  g.fillStyle = '#f3ead2';
  // Each name where it belongs, or a line lower or higher when another is in its way.
  const written: { left: number; right: number; y: number }[] = [];
  for (const { name, x, y } of chart.places) {
    const half = g.measureText(name).width / 2 + 6;
    const at = Math.min(canvas.width - half, Math.max(half, x * dot));
    const free = (row: number): boolean => written.every((w) => Math.abs(w.y - row) >= LETTERS || w.right < at - half || w.left > at + half);
    const middle = y * dot + 8;
    const row = [0, 1, -1, 2, -2].map((n) => middle + n * LETTERS).find(free) ?? middle;
    written.push({ left: at - half, right: at + half, y: row });
    g.strokeText(name, at, row);
    g.fillText(name, at, row);
  }
  if (me === undefined) return;
  g.beginPath();
  g.arc(me.x * dot, me.y * dot, 9, 0, 2 * Math.PI);
  g.lineWidth = 4;
  g.strokeStyle = '#1a1712';
  g.fillStyle = '#ff4fa0';
  g.fill();
  g.stroke();
}
