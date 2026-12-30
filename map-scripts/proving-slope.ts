import type { MapBuilder } from '@flagstone-engine/schema';

/**
 * Builds the proving slope (docs/content.md, Maps): bare grass with one
 * test plot. Its heights, spring and outfall are in its heightmap
 * (content/heightmaps/), not in the tiles.
 *
 * content/maps/proving_slope/ is this script's output. To change the map,
 * edit this script, delete that folder and run:
 *   flagstone map script map-scripts/proving-slope.ts
 */

/** The first tile of the meadow tileset; the other three are the same grass with other blades. */
const GRASS = 1;

export default (b: MapBuilder): string => {
  const map = b.newMap('proving_slope', {
    width: 128,
    height: 128,
    tilesets: ['watershed:meadow'],
    layers: [{ id: 'ground', pass: 'ground' }],
  });
  map.props({
    persistence: { tiles: true, entities: true },
    properties: { heightmap: 'watershed:proving_slope', weather: 'clear' },
  });
  map.fill(GRASS);
  for (const more of [2, 3, 4]) map.scatter(GRASS + more - 1, { count: 4000, seed: more, onTile: GRASS });
  map.place({ id: 'start', type: 'spawn_point', x: 60, y: 8 });
  map.place({
    id: 'test_plot',
    type: 'building_plot',
    x: 72,
    y: 24,
    props: { width: 16, height: 12, name: 'Test plot' },
  });
  return 'Built the proving slope.';
};
