import type { MapBuilder } from '@flagstone-engine/schema';
import { type Hamlet, hamlet } from '../tools/hamlet.ts';
import { HEIGHT, HOLLOW, LESSON, MILL, places, PLOT, plots, POND, QUARRY, WIDTH } from '../tools/wend.ts';

/**
 * Builds the Wend valley (docs/content.md, Maps): grass, the 60
 * plots, Sallow Mill, the Lesson Ground, the Quarry Face and the named places.
 * Its shape, river and becks are in its heightmap (tools/wend.ts).
 *
 * This script made content/maps/wend_valley/ once. The map is finished by
 * hand from there: do not run it again.
 */
const GRASS = 1;

export default (b: MapBuilder): string => {
  const map = b.newMap('wend_valley', {
    width: WIDTH,
    height: HEIGHT,
    tilesets: ['watershed:meadow', 'watershed:hamlet'],
    layers: [{ id: 'ground', pass: 'ground' }],
  });
  map.props({
    persistence: { tiles: true, entities: true },
    properties: { heightmap: 'watershed:wend_valley', weather: 'clear', tenancies: true },
  });
  map.fill(GRASS);
  for (const more of [2, 3, 4]) map.scatter(GRASS + more - 1, { count: 40_000, seed: more, onTile: GRASS });

  // The four meadow tiles come first.
  const put = (name: Hamlet, x: number, y: number, w = 1, h = 1): void => void map.rect(x, y, w, h, GRASS + 4 + hamlet(name));
  const { x, y, w, h, door, start } = MILL;
  put('roof', x, y, w, h - 2);
  put('wall', x, y + h - 2, w, 2);
  put('wheel', x + 2, y);
  put('door', door.x, door.y);
  put('cobbles', x - 2, start.y, w + 4, 4);
  put('board', x + 8, start.y + 1);
  put('glass', x + 6, start.y + 1);
  put('stall', x - 2, start.y + 2, 2, 1);
  // The carter's yard, open to the west.
  put('fence', 271, 194, 10, 8);
  put('cobbles', 272, 195, 8, 6);
  put('path', 270, 198, 2, 2);
  put('cart', 274, 196);
  put('cart', 277, 196);
  // Down to the Lesson Ground, which has a peg every four tiles round it.
  put('path', start.x, start.y + 4, 2, LESSON.y - start.y - 4);
  for (let i = 0; i <= LESSON.w; i += 4)
    for (let j = 0; j <= LESSON.h; j += 4)
      if (i === 0 || j === 0 || i === LESSON.w || j === LESSON.h)
        put('peg', LESSON.x + Math.min(i, LESSON.w - 1), LESSON.y + Math.min(j, LESSON.h - 1));
  for (const at of [HOLLOW, POND]) put('mark', at.x, at.y);
  put('rock', QUARRY.x, QUARRY.y, QUARRY.w, QUARRY.h);
  for (const { sign, id, x, y, ...props } of places()) {
    if (sign) put('sign', x, y);
    map.place({ id, type: 'place', x, y, props });
  }
  for (const [id, x, y, npc] of [['miller', 259, 198, 'miller_quern'], ['seedwife', 254, 199, 'seedwife_marle'], ['carter', 275, 198, 'carter_pellow']] as const)
    map.place({ id, type: 'npc_spawner', x, y, props: { npc: `watershed:${npc}` } });
  map.place({ id: 'start', type: 'spawn_point', x: start.x, y: start.y });
  let flats = 0;
  let crofts = 0;
  for (const { x, y, croft } of plots()) {
    const n = croft ? ++crofts : ++flats;
    map.place({
      id: croft ? `croft_${n}` : `flat_${n}`,
      type: 'building_plot',
      x,
      y,
      props: { width: PLOT.w, height: PLOT.h, name: croft ? `Croft ${n}` : `Flat ${n}` },
    });
  }
  return `Built the Wend valley with ${flats} plots on the flats and ${crofts} crofts.`;
};
