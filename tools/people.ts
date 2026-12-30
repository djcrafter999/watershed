import { writeFileSync } from 'node:fs';
import { type Frame, mirror, type Palette, type Rows, sheet } from './pixels.ts';

/**
 * Draws the people: content/sprites/tenant_1.png to tenant_4.png for players,
 * and miller.png, seedwife.png and carter.png. A frame is one tile wide and one and a
 * half high. Each sheet has a row for each way (south, west, east, north):
 * standing, a step, standing, the other step, then the spade raised and down.
 *   node tools/people.ts
 */
const W = 16;
const H = 24;
const COLUMNS = 6;
const WAYS = ['south', 'west', 'east', 'north'] as const;
const INK = '#33241a';
const HAFT = '#b08455';
const BLADE = '#c3ccd4';

type Hat = 'straw' | 'cap' | 'scarf' | 'none' | 'brim';
interface Look {
  readonly skin: readonly [string, string];
  readonly hair: readonly [string, string];
  /** Smock: light, base, shade. */
  readonly smock: readonly [string, string, string];
  readonly legs: string;
  readonly boots: string;
  readonly hat: Hat;
  readonly hatColor: readonly [string, string, string];
  readonly long?: boolean;
  readonly beard?: boolean;
  readonly apron?: string;
}
const STRAW = ['#f0d587', '#dcb75e', '#a9813a'] as const;
const LOOKS: Readonly<Record<string, Look>> = {
  tenant_1: { skin: ['#f0c79c', '#d59d72'], hair: ['#8a5a34', '#5f3c22'], smock: ['#7fa3d6', '#5b82bd', '#3f6096'], legs: '#5a4a3c', boots: '#3f2c20', hat: 'straw', hatColor: STRAW },
  tenant_2: { skin: ['#8d5a3b', '#6d4129'], hair: ['#2c211d', '#1c1513'], smock: ['#e8d9b0', '#cdb884', '#a08c5c'], legs: '#4a5a48', boots: '#3f2c20', hat: 'scarf', hatColor: ['#d9694f', '#b84c38', '#8c3528'], long: true },
  tenant_3: { skin: ['#f3d3b2', '#d9a985'], hair: ['#c96f35', '#9a4e22'], smock: ['#8fbf6d', '#6a9c4c', '#4b7535'], legs: '#54463f', boots: '#4a3424', hat: 'cap', hatColor: ['#8c7a68', '#6d5d4e', '#4c4036'] },
  tenant_4: { skin: ['#c98f62', '#a66d45'], hair: ['#4a3a34', '#322622'], smock: ['#c58fc0', '#a26c9e', '#7a4d78'], legs: '#46485c', boots: '#33282a', hat: 'none', hatColor: STRAW, long: true },
  miller: { skin: ['#f0c79c', '#d59d72'], hair: ['#e8e4da', '#bdb8ac'], smock: ['#f7f3e8', '#ddd6c4', '#b3ab96'], legs: '#6b5b4a', boots: '#3f2c20', hat: 'cap', hatColor: ['#ffffff', '#e4dfd2', '#b9b2a2'], beard: true, apron: '#8aa0b0' },
  seedwife: { skin: ['#e8b98c', '#c88f64'], hair: ['#b9b4ac', '#8d887f'], smock: ['#c7664f', '#a34a38', '#783427'], legs: '#783427', boots: '#3f2c20', hat: 'scarf', hatColor: ['#f0cd62', '#d8ab3c', '#a47c26'], long: true, apron: '#efe5c8' },
  carter: { skin: ['#dda678', '#b98056'], hair: ['#5a3f2a', '#3c291b'], smock: ['#a08a5a', '#7e6b42', '#5a4c2e'], legs: '#3e4a5c', boots: '#2e221a', hat: 'brim', hatColor: ['#7a5a3c', '#5c4229', '#3f2c1b'], beard: true },
};

const SOUTH_HEAD: Rows = ['..hhhhhh..', '.hhhhhhhh.', '.hhsssshh.', '.hssssssh.', '.hsesseshj', '..ssssss..', '...SssS...'].map((r) => r.slice(0, 10));
const NORTH_HEAD: Rows = ['..hhhhhh..', '.hhhhhhhh.', '.hhhhhhhh.', '.hhhhhhhh.', '.HhhhhhhH.', '..HHHHHH..', '...SssS...'];
/** Looking west. */
const WEST_HEAD: Rows = ['..hhhhhh..', '.hhhhhhhh.', '.sssshhhh.', '.ssssshhh.', '.sesssShh.', '..ssssSH..', '...sssS...'];
const palette = (l: Look): Palette => ({
  h: l.hair[0], H: l.hair[1], j: l.hair[1], s: l.skin[0], S: l.skin[1], e: INK,
  a: l.hatColor[0], b: l.hatColor[1], c: l.hatColor[2],
});
const HATS: Readonly<Record<Hat, Rows>> = {
  straw: ['....aaaa....', '...abbbba...', '...cccccc...', '.aabbbbbbaa.', '..cbbbbbbc..'],
  brim: ['....aaaa....', '...abbbbb...', '...bbbbbb...', '.bbccccccbb.'],
  cap: ['....aaaa....', '...abbbbb...', '..abbbbbbb..', '..cccccccc..'],
  scarf: ['....aaaa....', '...abbbbb...', '..abbbbbbb..', '..bbccccbb..', '..b......b..', '..b......b..'],
  none: [],
};

function person(f: Frame, l: Look, way: (typeof WAYS)[number], step: number): void {
  const [light, base, shade] = l.smock;
  const west = way === 'west';
  const dig = step >= 4;
  const up = step === 1 || step === 3 ? 0 : 1;
  const side = west ? 1 : 0;
  // Legs: apart on a step.
  const [left, right] = west ? (step === 1 ? [4, 9] : step === 3 ? [5, 8] : [6, 8]) : [5, 9];
  for (const [n, x] of [left, right].entries()) {
    const raised = !west && ((step === 1 && n === 0) || (step === 3 && n === 1)) ? 1 : 0;
    f.rect(x, 18, 2, 3 - raised, l.legs);
    f.rect(x - (west ? 1 : 0), 21 - raised, west ? 3 : 2, 1, l.boots);
  }
  const top = 10 + up;
  // Smock, wider at the hem.
  f.rect(4 + side, top, 8 - side * 2, 8, base);
  f.rect(4 + side, top, 8 - side * 2, 1, light);
  f.rect(3 + side, 16, 10 - side * 2, 3, base);
  f.rect(3 + side, 18, 10 - side * 2, 1, shade);
  f.rect(11 - side, top + 1, 1, 7, shade);
  if (l.apron !== undefined && way !== 'north') f.rect(west ? 4 : 6, 14, west ? 3 : 4, 4, l.apron);
  f.rect(4 + side, 14, 8 - side * 2, 1, shade);
  // Head.
  const y = 2 + up;
  const colors = palette(l);
  const head = way === 'south' ? SOUTH_HEAD.map((r) => r.replace('j', '.')) : way === 'north' ? NORTH_HEAD : WEST_HEAD;
  f.art(head, colors, 3, y + 1);
  if (l.long === true) {
    const from = way === 'south' ? [3, 12] : way === 'north' ? [4, 5, 6, 7, 8, 9, 10, 11] : [9, 10];
    for (const x of from) f.rect(x, y + 5, 1, 5, x % 2 === 0 ? l.hair[1] : l.hair[0]);
  }
  if (l.beard === true && way === 'south') {
    f.rect(5, y + 6, 6, 2, l.hair[0]);
    f.rect(6, y + 8, 4, 1, l.hair[1]);
    f.rect(7, y + 6, 2, 1, l.skin[1]);
  }
  if (l.beard === true && west) {
    f.rect(4, y + 6, 4, 2, l.hair[0]);
    f.rect(5, y + 8, 2, 1, l.hair[1]);
  }
  f.art(HATS[l.hat], colors, 2, y - (l.hat === 'straw' ? 2 : 1));
  // Arms, and the spade.
  const swing = step === 1 ? 1 : step === 3 ? -1 : 0;
  if (!dig) {
    const arms = west ? [7] : [3, 12];
    for (const [n, x] of arms.entries()) {
      const drop = west ? 0 : (n === 0 ? swing : -swing);
      f.rect(x + (west ? -swing : 0), top + 1, west ? 2 : 1, 4 + drop, west ? shade : n === 0 ? light : shade);
      f.rect(x + (west ? -swing * 2 : 0), top + 5 + drop, west ? 2 : 1, 1, l.skin[0]);
    }
    return;
  }
  const down = step === 5;
  const x = west ? 3 : 8;
  const from = down ? 11 : 9;
  if (way !== 'north') {
    f.rect(x, from, 1, 8, HAFT);
    f.rect(x - 1, from, 3, 1, HAFT);
    f.rect(x - 1, from + 8, 3, 3, BLADE);
    f.rect(x + 1, from + 8, 1, 3, '#8f9aa5');
  }
  for (const [ax, w] of west ? [[4, 4]] as const : [[4, 3], [9, 3]] as const) f.rect(ax, from + 3, w, 1, light);
  if (way !== 'north') f.rect(x, from + 3, 1, 1, l.skin[0]);
}

for (const [name, look] of Object.entries(LOOKS)) {
  const art = sheet(COLUMNS * WAYS.length, { w: W, h: H, columns: COLUMNS });
  WAYS.forEach((way, row) => {
    for (let step = 0; step < COLUMNS; step++) {
      const f = art.frame(row * COLUMNS + step);
      if (way === 'east') {
        // Drawn looking west and turned round.
        const flip: Frame = { ...f, rect: (x, y, w, h, c) => f.rect(W - x - w, y, w, h, c), art: (rows, p, x = 0, y = 0) => f.art(mirror(rows), p, W - x - (rows[0]?.length ?? 0), y) };
        person(flip, look, 'west', step);
      } else person(f, look, way, step);
      f.outline(INK);
    }
  });
  art.save(`content/sprites/${name}.png`);
  const at = (row: number, ...frames: number[]): number[] => frames.map((n) => row * COLUMNS + n);
  const animations = {
    idle: { frames: [0], ms: 1000 },
    walk: { frames: at(0, 1, 0, 3, 2), ms: 110 },
    dig: { frames: at(0, 4, 5), ms: 300 },
    ...Object.fromEntries(WAYS.flatMap((way, row) => [
      [`idle_${way}`, { frames: at(row, 0), ms: 1000 }],
      [`walk_${way}`, { frames: at(row, 1, 0, 3, 2), ms: 110 }],
      [`dig_${way}`, { frames: at(row, 4, 5), ms: 300 }],
    ])),
  };
  writeFileSync(`content/sprites/${name}.sprite.json`, `${JSON.stringify({ image: `${name}.png`, frameWidth: 32, frameHeight: 48, animations }, null, 2)}\n`);
}
