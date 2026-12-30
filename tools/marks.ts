import { writeFileSync } from 'node:fs';
import { sheet } from './pixels.ts';

/**
 * Draws content/sprites/marks.png: the signs that say by their shape what a
 * tint says by its colour, in the order of `MARKS` (modules/ground/marks.ts).
 *   node tools/marks.ts
 */
const PALE = '#fffae6';
const DARK = '#18140e';
const SIGNS: readonly { readonly name: string; readonly x: number; readonly y: number; readonly color?: string; readonly rows: readonly string[] }[] = [
  // Under the number of the tile.
  { name: 'grows', x: 5, y: 10, rows: ['....#', '...##', '#.##.', '###..', '.#...'] },
  { name: 'waits', x: 5, y: 12, rows: ['#####'] },
  { name: 'dies', x: 5, y: 10, rows: ['#...#', '##.##', '.###.', '##.##', '#...#'] },
  { name: 'own', x: 5, y: 10, rows: ['..#..', '.###.', '#####', '.###.', '..#..'] },
  { name: 'other', x: 5, y: 10, rows: ['#####', '#...#', '#...#', '#...#', '#####'] },
  // Beside the number: a tile under a notice is also somebody's work.
  { name: 'noticed', x: 1, y: 3, rows: ['##', '##', '##', '..', '##'] },
  // In the corner of a crop's tile.
  { name: 'drowned', x: 10, y: 1, color: '#8fd0ff', rows: ['..#..', '..#..', '.###.', '#####', '.###.'] },
  { name: 'parched', x: 10, y: 1, color: '#ffc845', rows: ['#.#.#', '.###.', '#####', '.###.', '#.#.#'] },
];
const art = sheet(SIGNS.length);
SIGNS.forEach(({ rows, x, y, color }, n) => {
  const f = art.frame(n);
  f.art(rows, { '#': color ?? PALE }, x, y);
  f.outline(DARK);
});
art.save('content/sprites/marks.png');
const animations = Object.fromEntries([['idle', 0] as const, ...SIGNS.map(({ name }, n) => [name, n] as const)].map(([name, n]) => [name, { frames: [n], ms: 1000 }]));
writeFileSync('content/sprites/marks.sprite.json', `${JSON.stringify({ image: 'marks.png', frameWidth: 32, frameHeight: 32, anchor: { x: 0.5, y: 0.5 }, animations }, null, 2)}\n`);
