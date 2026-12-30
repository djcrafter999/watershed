import type { ClientContext } from '@flagstone-engine/client';
import { type Direction, FaceIntent, Position } from '@flagstone-engine/sim';
import type { groundModule } from './shared.ts';
import type { ToolBar } from './tools.ts';

const STEP: Readonly<Partial<Record<Direction, { readonly dx: number; readonly dy: number; readonly next: Direction }>>> = {
  north: { dx: 0, dy: -1, next: 'east' },
  east: { dx: 1, dy: 0, next: 'south' },
  south: { dx: 0, dy: 1, next: 'west' },
  west: { dx: -1, dy: 0, next: 'north' },
};
const FRAME = '#fff6dc';

/**
 * Play without a mouse: F clicks the tile the player faces, and R turns the
 * player on the spot, because a step towards a tile somebody stands on, or a
 * wall, does not. While a tool is chosen the faced tile is shaded.
 */
export function faceKeys(ctx: Pick<ClientContext<typeof groundModule>, 'bind' | 'self' | 'entity' | 'send' | 'markTiles' | 'onFrame'>, tools: Pick<ToolBar, 'chosen' | 'click' | 'say'>): void {
  const me = () => {
    const id = ctx.self();
    return id === null ? undefined : ctx.entity(id)?.get(Position);
  };
  const faced = () => {
    const at = me();
    const step = at === undefined ? undefined : STEP[at.facing];
    return at === undefined || step === undefined ? undefined : { x: at.x + step.dx, y: at.y + step.dy, floor: at.floor };
  };
  ctx.bind('KeyF', 'Use the tool on the tile you face', () => {
    const tile = faced();
    if (tile !== undefined && !tools.click(tile) && tools.chosen() === null) tools.say('Press 1 to 5 for a tool first. F uses it on the tile you face.');
  });
  ctx.bind('KeyR', 'Turn on the spot', () => {
    const at = me();
    if (at !== undefined) void ctx.send(FaceIntent, { dir: STEP[at.facing]?.next ?? 'south' });
  });
  let marked = '';
  ctx.onFrame(() => {
    const tile = tools.chosen() === null ? undefined : faced();
    const key = tile === undefined ? '' : `${tile.x},${tile.y},${tile.floor}`;
    if (key === marked) return;
    marked = key;
    ctx.markTiles('ground:faced', tile === undefined ? [] : [tile], FRAME);
  });
}
