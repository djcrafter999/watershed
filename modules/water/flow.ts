import { CHUNK, type GroundField, MADE, TURFED } from '../ground/shared.ts';
import {
  DIRECTIONS,
  MAX_FLOW,
  MAX_PAILS,
  NOTCH,
  packTile,
  PAILS_PER_SPIT,
  RUN_STEPS,
  type Sky,
  unpackTiles,
  WEAR_FLOW,
  WEAR_FLOW_TURFED,
  WEAR_MEAN,
  WEAR_STEPS,
  type WaterTotals,
} from './shared.ts';

/**
 * The water of one map and its flow step (docs/design.md, Water). Pure: no
 * engine, no clock. A step is run in parts, `part(k, n)` for k = 0 to
 * n - 1, over equal shares of the map's tiles.
 *
 * Tiles are worked through one after the other on the water as it stands,
 * so water never goes to a higher surface (but for what a weir's notch
 * lets by) and no pail is made or lost.
 * A pail that arrived in this step stays until the next one, so water
 * travels one tile a step whichever way it runs. Tiles of the river and
 * the becks have a current of their own (`moveStream`).
 */
export class Water {
  readonly field: GroundField;
  readonly pails: Uint8Array;
  /** Pails that left each tile in its last flow step. */
  readonly flow: Uint8Array;
  /** Which of DIRECTIONS they went. */
  readonly dir: Uint8Array;
  /** Tiles whose water, flow or direction changed since `takeChanged`. */
  private readonly changed: Uint8Array;
  private changedList: number[] = [];
  /** The step in which water last ran off each tile, plus 1; 0 is never. */
  private readonly lastRan: Uint32Array;
  /** Pails that came to each tile in the step going on. */
  private readonly arrived: Uint8Array;
  /** Spits a sluice or a weir stands above the ground of its tile. */
  private readonly raised: Uint8Array;
  /** Weirs: river tiles that let NOTCH pails by in each step, whatever stands in the way. */
  private readonly notches = new Set<number>();
  private readonly sinks: Uint8Array;
  private readonly sinkList: readonly number[];
  /** Steps in a row that water strong enough to wear it crossed a tile of made ground. */
  private readonly crossed: Uint8Array;
  /** The flow over it in the last WEAR_MEAN steps. */
  private readonly recent: Uint8Array;
  private wornList: number[] = [];
  /** Flow steps in a real minute: each wet tile seeps once in this many. */
  private readonly minute: number;
  /** The weather. Without any nothing seeps, and a step alone makes and loses no pail but at springs and sinks. */
  sky: Sky = { springs: 1, becks: 1, seepage: 0 };
  /** Hundredths of a pail the river's springs and the becks' still owe. */
  private readonly owed = { springs: 0, becks: 0 };
  private seeped = 0;
  private steps = 0;
  private given = 0;
  private taken = 0;

  constructor(field: GroundField, minute = 30) {
    const n = field.width * field.height;
    this.field = field;
    this.minute = minute;
    this.crossed = new Uint8Array(n);
    this.recent = new Uint8Array(n * WEAR_MEAN);
    this.pails = new Uint8Array(n);
    this.flow = new Uint8Array(n);
    this.dir = new Uint8Array(n);
    this.lastRan = new Uint32Array(n);
    this.raised = new Uint8Array(n);
    this.changed = new Uint8Array(n);
    this.arrived = new Uint8Array(n);
    this.sinks = new Uint8Array(n);
    for (const i of field.outfall) this.sinks[i] = 1;
    for (let x = 0; x < field.width; x++) this.sinks[x] = this.sinks[n - 1 - x] = 1;
    for (let y = 0; y < field.height; y++) this.sinks[y * field.width] = this.sinks[(y + 1) * field.width - 1] = 1;
    const sinks: number[] = [];
    this.sinks.forEach((s, i) => {
      if (s === 1) sinks.push(i);
    });
    this.sinkList = sinks;
  }

  /** Makes a tile stand this many spits higher for the water, with a notch or without. */
  raise(i: number, spits: number, notch: boolean): void {
    this.raised[i] = spits;
    if (notch) this.notches.add(i);
    else this.notches.delete(i);
  }

  /** The height of a tile's surface, in pails. */
  surface(i: number): number {
    return ((this.field.heights[i] ?? 0) + (this.raised[i] ?? 0)) * PAILS_PER_SPIT + (this.pails[i] ?? 0);
  }

  /** Did water run off this tile in the last RUN_STEPS flow steps? A stream comes in pulses, and is often empty for a step. */
  runs(i: number): boolean {
    const last = this.lastRan[i] ?? 0;
    return last > 0 && this.steps + 1 - last <= RUN_STEPS;
  }

  /** The tile the water of this one last ran to, or -1. */
  to(i: number): number {
    return (this.lastRan[i] ?? 0) === 0 ? -1 : this.beside(i, this.dir[i] ?? 0);
  }

  /** Puts a chunk back as `picture` gave it. */
  load(chunk: number, text: string): void {
    const { x0, y0 } = this.corner(chunk);
    unpackTiles(text, (place, t) => {
      const i = (y0 + Math.floor(place / CHUNK)) * this.field.width + x0 + (place % CHUNK);
      this.pails[i] = t.pails;
      this.flow[i] = t.flow;
      if (t.flow > 0) this.lastRan[i] = 1;
      this.dir[i] = t.dir;
    });
  }
  /** Puts the tiles of an area back to the water the map started with. */
  restore({ x, y, w, h }: { x: number; y: number; w: number; h: number }): void {
    const { width, chunksWide } = this.field;
    const start = new Map<number, number>();
    for (let cy = Math.floor(y / CHUNK); cy * CHUNK < y + h; cy++)
      for (let cx = Math.floor(x / CHUNK); cx * CHUNK < x + w; cx++) {
        const { x0, y0 } = this.corner(cy * chunksWide + cx);
        unpackTiles(this.field.water[cy * chunksWide + cx] ?? '', (place, t) =>
          start.set((y0 + Math.floor(place / CHUNK)) * width + x0 + (place % CHUNK), t.pails),
        );
      }
    for (let ty = y; ty < y + h; ty++) for (let tx = x; tx < x + w; tx++) this.set(ty * width + tx, start.get(ty * width + tx) ?? 0);
  }
  /** A chunk's wet and running tiles, packed. */
  picture(chunk: number): string {
    const { width, height } = this.field;
    const { x0, y0 } = this.corner(chunk);
    let out = '';
    for (let y = y0; y < Math.min(height, y0 + CHUNK); y++)
      for (let x = x0; x < Math.min(width, x0 + CHUNK); x++) {
        const i = y * width + x;
        if (this.pails[i] !== 0 || this.flow[i] !== 0) out += this.packed(i);
      }
    return out;
  }
  /** One tile, packed with its place in its chunk. */
  packed(i: number): string {
    const x = i % this.field.width;
    const y = (i - x) / this.field.width;
    return packTile((y % CHUNK) * CHUNK + (x % CHUNK), this.pails[i] ?? 0, this.flow[i] ?? 0, this.dir[i] ?? 0);
  }
  private corner(chunk: number): { x0: number; y0: number } {
    const { chunksWide } = this.field;
    return { x0: (chunk % chunksWide) * CHUNK, y0: Math.floor(chunk / chunksWide) * CHUNK };
  }

  private touch(i: number): void {
    if (this.changed[i] === 1) return;
    this.changed[i] = 1;
    this.changedList.push(i);
  }
  /** The tiles that changed since the last call. */
  takeChanged(): readonly number[] {
    const list = this.changedList;
    for (const i of list) this.changed[i] = 0;
    this.changedList = [];
    return list;
  }

  set(i: number, pails: number): void {
    const next = Math.max(0, Math.min(MAX_PAILS, Math.floor(pails)));
    if (this.pails[i] === next) return;
    this.pails[i] = next;
    this.touch(i);
  }

  /** Runs share `k` of `n` of a flow step: springs with the first, outfall and edges with the last. */
  part(k: number, n: number): void {
    if (k === 0) this.begin();
    const size = this.pails.length;
    this.move(Math.floor((size * k) / n), Math.floor((size * (k + 1)) / n));
    if (k === n - 1) this.end();
  }
  /** A whole flow step at once. */
  step(): void {
    this.part(0, 1);
  }

  private begin(): void {
    this.arrived.fill(0);
    for (const s of this.field.springs) {
      const i = s.y * this.field.width + s.x;
      const before = this.pails[i] ?? 0;
      // A spring at the head of a beck: on a stream, off the river bed.
      const group = this.field.bed[i] !== 1 && (this.field.downstream[i] ?? -1) >= 0 ? 'becks' : 'springs';
      // Whole pails only: what is left over is given in a later step.
      this.owed[group] += s.pails * Math.round(this.sky[group] * 100);
      const now = Math.floor(this.owed[group] / 100);
      this.owed[group] -= now * 100;
      this.set(i, before + now);
      this.given += (this.pails[i] ?? 0) - before;
    }
  }

  /** Lets the river by its weirs: what did not run over one this step goes through its notch, from the tiles before it to the one after. The current carries it, also against water that stands a little higher below. */
  private letBy(weir: number): void {
    const { pails, flow } = this;
    const down = this.field.downstream[weir] ?? -1;
    if (down < 0 || down === weir) return;
    for (let d = 0; d < 4 && (flow[weir] ?? 0) < NOTCH; d++) {
      const up = this.beside(weir, d);
      if (up < 0 || this.field.downstream[up] !== weir) continue;
      const n = Math.min(NOTCH - (flow[weir] ?? 0), pails[up] ?? 0, MAX_PAILS - (pails[down] ?? 0));
      if (n <= 0) continue;
      pails[up] = (pails[up] ?? 0) - n;
      pails[down] = (pails[down] ?? 0) + n;
      flow[weir] = (flow[weir] ?? 0) + n;
      this.lastRan[weir] = this.steps + 1;
      for (const i of [up, weir, down]) this.touch(i);
    }
  }

  private end(): void {
    for (const weir of this.notches) this.letBy(weir);
    for (const i of this.sinkList) {
      const p = this.pails[i] ?? 0;
      if (p === 0) continue;
      this.taken += p;
      this.set(i, 0);
    }
    this.steps++;
  }

  private move(from: number, to: number): void {
    const { pails, flow, dir, arrived, raised } = this;
    const { heights, width, downstream, bed, looks } = this.field;
    const size = pails.length;
    const { seepage } = this.sky;
    const seeps = this.steps % this.minute;
    const offsets = DIRECTIONS.map((d) => d.dy * width + d.dx);
    // Between equally low neighbours a different one goes first each step, so no side is favoured.
    const first = this.steps & 3;
    for (let i = from; i < to; i++) {
      // Most of the valley is dry ground, and nothing happens there.
      if (pails[i] === 0 && flow[i] === 0 && looks[i] !== MADE && looks[i] !== TURFED) continue;
      if (seepage > 0 && i % this.minute === seeps && pails[i] !== 0 && bed[i] === 0) {
        const lost = Math.min(seepage, pails[i] as number);
        pails[i] = (pails[i] as number) - lost;
        this.seeped += lost;
        this.touch(i);
      }
      const p = pails[i] as number;
      if (p === 0) {
        if (flow[i] !== 0) {
          flow[i] = 0;
          this.touch(i);
        }
        this.wear(i);
        continue;
      }
      const surface = ((heights[i] as number) + (raised[i] as number)) * PAILS_PER_SPIT + p;
      const x = i % width;
      if ((downstream[i] as number) >= 0) {
        this.moveStream(i, first);
        this.wear(i);
        continue;
      }
      let lowest = surface;
      let way = -1;
      for (let k = 0; k < 4; k++) {
        const d = (first + k) & 3;
        if ((d === 1 && x === width - 1) || (d === 3 && x === 0)) continue;
        const j = i + (offsets[d] as number);
        if (j < 0 || j >= size) continue;
        const s = ((heights[j] as number) + (raised[j] as number)) * PAILS_PER_SPIT + (pails[j] as number);
        if (s < lowest) {
          lowest = s;
          way = d;
        }
      }
      let sent = 0;
      if (way >= 0) {
        const j = i + (offsets[way] as number);
        sent = Math.min((surface - lowest) >> 1, MAX_FLOW, p - (arrived[i] as number), MAX_PAILS - (pails[j] as number));
        if (sent > 0) {
          pails[i] = p - sent;
          pails[j] = (pails[j] as number) + sent;
          arrived[j] = Math.min(MAX_PAILS, (arrived[j] as number) + sent);
          this.touch(i);
          this.touch(j);
          if (dir[i] !== way) dir[i] = way;
          this.lastRan[i] = this.steps + 1;
        } else sent = 0;
      }
      if (flow[i] !== sent) {
        flow[i] = sent;
        this.touch(i);
      }
      this.wear(i);
    }
  }

  /** Counts the steps of strong flow over made ground, once the tile had its turn. */
  private wear(i: number): void {
    const look = this.field.looks[i];
    if (look !== MADE && look !== TURFED) return;
    const from = i * WEAR_MEAN;
    this.recent[from + (this.steps % WEAR_MEAN)] = this.flow[i] as number;
    let sum = 0;
    for (let k = from; k < from + WEAR_MEAN; k++) sum += this.recent[k] as number;
    const strong = sum >= (look === MADE ? WEAR_FLOW : WEAR_FLOW_TURFED) * WEAR_MEAN;
    this.crossed[i] = strong ? (this.crossed[i] as number) + 1 : 0;
    if (this.crossed[i] !== WEAR_STEPS) return;
    this.crossed[i] = 0;
    this.wornList.push(i);
  }
  /** The tiles that lose a spit since the last call. */
  takeWorn(): readonly number[] {
    const list = this.wornList;
    if (list.length > 0) this.wornList = [];
    return list;
  }

  /**
   * A tile of the river or a beck has a current. It first
   * gives what runs off to lower water or ground beside the stream (a
   * ditch), then evens out with the stream beside it. The current then takes
   * up to 16 more downstream, not only half the difference, also where the
   * water is level. Held up, it backs up as any other water does.
   */
  private moveStream(i: number, first: number): void {
    const { pails, arrived } = this;
    const { heights, width, downstream } = this.field;
    const before = pails[i] as number;
    const next = downstream[i] as number;
    let can = Math.min(MAX_FLOW, before - (arrived[i] as number));
    let way = -1;
    let most = 0;
    const send = (d: number, j: number, wanted: number): void => {
      const n = Math.min(wanted, can, MAX_PAILS - (pails[j] as number));
      if (n <= 0) return;
      can -= n;
      pails[i] = (pails[i] as number) - n;
      pails[j] = (pails[j] as number) + n;
      arrived[j] = Math.min(MAX_PAILS, (arrived[j] as number) + n);
      this.touch(j);
      if (n > most) {
        most = n;
        way = d;
      }
    };
    /** Half the difference to the lowest neighbour in or outside the stream. */
    const even = (inStream: boolean): void => {
      let lowest = this.surface(i);
      const surface = lowest;
      let to = -1;
      let d = -1;
      for (let k = 0; k < 4; k++) {
        const at = (first + k) & 3;
        const j = this.beside(i, at);
        if (j < 0 || (downstream[j] as number) >= 0 !== inStream || j === next) continue;
        // Back up the stream only where it is held up.
        if (runs && downstream[j] === i) continue;
        const s = this.surface(j);
        if (s < lowest) {
          lowest = s;
          to = j;
          d = at;
        }
      }
      if (to >= 0) send(d, to, (surface - lowest) >> 1);
    };
    // Never uphill, and over higher ground only what stands above it: a dam holds until it is overtopped.
    const above = this.surface(i) - ((heights[next] as number) + (this.raised[next] as number)) * PAILS_PER_SPIT;
    const runs = next !== i && above > 0 && this.surface(next) <= this.surface(i);
    even(false);
    even(true);
    // The current has 16 of its own.
    can = Math.min(MAX_FLOW, before - (arrived[i] as number), pails[i] as number);
    if (runs) send(DIRECTIONS.findIndex((d) => d.dy * width + d.dx === next - i), next, above);
    const sent = Math.min(MAX_FLOW, before - (pails[i] as number));
    if (sent > 0) {
      this.touch(i);
      this.dir[i] = way;
      this.lastRan[i] = this.steps + 1;
    }
    if (this.flow[i] !== sent) {
      this.flow[i] = sent;
      this.touch(i);
    }
  }
  /** The neighbour in one of DIRECTIONS, or -1 past the edge. */
  private beside(i: number, d: number): number {
    const { width } = this.field;
    const x = i % width;
    if ((d === 1 && x === width - 1) || (d === 3 && x === 0)) return -1;
    const j = i + (DIRECTIONS[d as 0 | 1 | 2 | 3].dy * width + DIRECTIONS[d as 0 | 1 | 2 | 3].dx);
    return j < this.pails.length ? j : -1;
  }

  totals(): WaterTotals {
    let wetTiles = 0;
    let pails = 0;
    for (const p of this.pails) {
      if (p > 0) wetTiles++;
      pails += p;
    }
    return { wetTiles, pails, given: this.given, taken: this.taken, seeped: this.seeped, steps: this.steps };
  }
}
