import type { EntityId } from '@flagstone-engine/schema';

/** Running water comes in pulses, so works go by the mean flow of this many steps. */
const MEAN = 4;

/** Water that ran off a tile: how much, and to the tile this far away. */
export interface Run {
  readonly flow: number;
  readonly dx: number;
  readonly dy: number;
}
const STILL: Run = { flow: 0, dx: 0, dy: 0 };

/** The way the water went over some steps, and the pails a step it carried there. What ran back again does not count. */
export function meanRun(steps: readonly Run[]): Run {
  const x = steps.reduce((sum, s) => sum + s.flow * s.dx, 0) / MEAN;
  const y = steps.reduce((sum, s) => sum + s.flow * s.dy, 0) / MEAN;
  const run = Math.abs(x) > Math.abs(y) ? { flow: Math.abs(x), dx: Math.sign(x), dy: 0 } : { flow: Math.abs(y), dx: 0, dy: Math.sign(y) };
  return run.flow === 0 ? STILL : run;
}

/** The mean run of the last steps at each works that asks. */
export class MeanFlow {
  private readonly recent = new Map<EntityId, readonly Run[]>();
  /** Adds the step that ended: the flow, and the tile it went to. */
  add(id: EntityId, at: { readonly x: number; readonly y: number }, flow: number, to: { readonly x: number; readonly y: number } | undefined): Run {
    const run = to === undefined ? STILL : { flow, dx: to.x - at.x, dy: to.y - at.y };
    this.recent.set(id, [run, ...(this.recent.get(id) ?? [])].slice(0, MEAN));
    return this.get(id);
  }
  get(id: EntityId): Run {
    return meanRun(this.recent.get(id) ?? []);
  }
  /** Forgets the works that are gone. */
  prune(exists: (id: EntityId) => boolean): void {
    for (const id of this.recent.keys()) if (!exists(id)) this.recent.delete(id);
  }
}
