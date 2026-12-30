import {
  CHUNK,
  DIGITS,
  digit,
  DUG,
  type Hand,
  type GroundField,
  type Heightmap,
  type Shape,
  LOOKS,
  MADE,
  MAX_DELTA,
  MAX_HEIGHT,
  pack2,
  pack3,
  unpack2,
  unpack3,
} from './shared.ts';

/** The heights of a map as original plus differences. Pure: no engine, no entities. */
export class Field implements GroundField {
  readonly width: number;
  readonly height: number;
  readonly chunksWide: number;
  readonly chunks: number;
  readonly original: Uint8Array;
  readonly heights: Uint8Array;
  readonly looks: Uint8Array;
  readonly common: Uint8Array;
  readonly quarry: Uint8Array;
  readonly lesson: Uint8Array;
  /** The last hand on each worked tile that a character worked. */
  private readonly hands = new Map<number, Hand>();
  /** Worked tiles on common land by their last hand. */
  private readonly counts = new Map<string, number>();
  readonly springs: Heightmap['springs'];
  readonly water: Heightmap['water'];
  readonly outfall: readonly number[];
  readonly bed: Uint8Array;
  readonly downstream: Int32Array;

  /** `plots` are the building plots; the rest is common land. */
  constructor(map: Shape, plots: Heightmap['outfall'] = []) {
    this.width = map.width;
    this.height = map.height;
    this.chunksWide = Math.ceil(map.width / CHUNK);
    this.chunks = this.chunksWide * Math.ceil(map.height / CHUNK);
    this.original = new Uint8Array(map.width * map.height);
    map.rows.forEach((row, y) => {
      for (let x = 0; x < map.width; x++) this.original[y * map.width + x] = digit(row, x);
    });
    this.heights = this.original.slice();
    this.looks = new Uint8Array(this.original.length);
    this.common = new Uint8Array(this.original.length).fill(1);
    for (const i of this.tilesOf(plots)) this.common[i] = 0;
    this.quarry = new Uint8Array(this.original.length);
    for (const i of this.tilesOf(map.quarry)) this.quarry[i] = 1;
    this.lesson = new Uint8Array(this.original.length);
    for (const i of this.tilesOf(map.lesson ?? [])) this.lesson[i] = 1;
    this.springs = map.springs;
    this.water = map.water ?? [];
    this.outfall = this.tilesOf(map.outfall);
    this.bed = new Uint8Array(this.original.length);
    for (const i of this.tilesOf(map.bed)) this.bed[i] = 1;
    this.downstream = this.course(this.tilesOf([...map.bed, ...map.becks]));
  }

  /** The tiles of some areas, by index, in order. */
  private tilesOf(areas: Heightmap['outfall']): number[] {
    const out = new Set<number>();
    for (const a of areas)
      for (let y = a.y; y < Math.min(this.height, a.y + a.h); y++)
        for (let x = a.x; x < Math.min(this.width, a.x + a.w); x++) out.add(y * this.width + x);
    return [...out].sort((a, b) => a - b);
  }

  /** For every tile of a stream, the next one on the shortest way along it to the outfall. */
  private course(stream: readonly number[]): Int32Array {
    const next = new Int32Array(this.original.length).fill(-1);
    const left = new Set(stream);
    const outfall = new Set(this.outfall);
    let ring = stream.filter((i) => outfall.has(i));
    for (const i of ring) {
      next[i] = i;
      left.delete(i);
    }
    while (ring.length > 0) {
      const further: number[] = [];
      // The tile to the west first: side by side the lanes of a river running east stay apart.
      for (const step of [-1, 1, -this.width, this.width])
        for (const i of ring) {
          const j = i + step;
          if (!left.has(j) || (Math.abs(step) === 1 && Math.floor(i / this.width) !== Math.floor(j / this.width))) continue;
          next[j] = i;
          left.delete(j);
          further.push(j);
        }
      ring = further;
    }
    return next;
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  allows(i: number, height: number): boolean {
    const original = this.original[i] ?? 0;
    return height >= 0 && height <= MAX_HEIGHT && Math.abs(height - original) <= MAX_DELTA;
  }

  set(i: number, height: number): void {
    const original = this.original[i] ?? 0;
    this.heights[i] = height;
    this.looks[i] = height === original ? 0 : height < original ? DUG : MADE;
    if (height === original) this.setHand(i, undefined);
  }

  hand(i: number): Hand | undefined {
    return this.hands.get(i);
  }
  setHand(i: number, hand: Hand | undefined): void {
    const old = this.hands.get(i);
    if (hand === undefined) this.hands.delete(i);
    else this.hands.set(i, hand);
    if (this.common[i] !== 1 || old?.name === hand?.name) return;
    if (old !== undefined) this.counts.set(old.name, this.workedBy(old.name) - 1);
    if (hand !== undefined) this.counts.set(hand.name, this.workedBy(hand.name) + 1);
  }
  workedBy(name: string): number {
    return this.counts.get(name) ?? 0;
  }

  /** Calls `fn` with each tile of a chunk: its place in the chunk and its index on the map. */
  eachTile(chunk: number, fn: (place: number, i: number) => void): void {
    const x0 = (chunk % this.chunksWide) * CHUNK;
    const y0 = Math.floor(chunk / this.chunksWide) * CHUNK;
    for (let y = y0; y < Math.min(this.height, y0 + CHUNK); y++)
      for (let x = x0; x < Math.min(this.width, x0 + CHUNK); x++)
        fn((y - y0) * CHUNK + (x - x0), y * this.width + x);
  }

  /** The chunk's worked tiles as saved text (GroundChunk). */
  pack(chunk: number): string {
    let out = '';
    this.eachTile(chunk, (place, i) => {
      const look = this.looks[i] ?? 0;
      if (look === 0) return;
      const delta = (this.heights[i] ?? 0) - (this.original[i] ?? 0) + MAX_DELTA;
      out += pack2(place) + DIGITS.charAt(delta) + DIGITS.charAt(look);
    });
    return out;
  }

  /** Puts a saved chunk's worked tiles back. Tiles that no longer fit the limits stay original. */
  unpack(chunk: number, worked: string): void {
    const at = new Map<number, number>();
    this.eachTile(chunk, (place, i) => at.set(place, i));
    for (let p = 0; p + 4 <= worked.length; p += 4) {
      const i = at.get(unpack2(worked, p));
      const height = i === undefined ? -1 : (this.original[i] ?? 0) + digit(worked, p + 2) - MAX_DELTA;
      const look = digit(worked, p + 3);
      if (i === undefined || !this.allows(i, height) || LOOKS[look] == null) continue;
      this.heights[i] = height;
      this.looks[i] = look;
    }
  }

  /** The chunk's last hands as saved (GroundHands). */
  packHands(chunk: number): { names: string[]; hands: string } {
    const names: string[] = [];
    let hands = '';
    this.eachTile(chunk, (place, i) => {
      const hand = this.hands.get(i);
      if (hand === undefined) return;
      if (!names.includes(hand.name)) names.push(hand.name);
      hands += pack2(place) + pack2(names.indexOf(hand.name)) + pack3(hand.day);
    });
    return { names, hands };
  }
  /** Puts saved hands back, on tiles that are still worked. */
  unpackHands(chunk: number, { names, hands }: { readonly names: readonly string[]; readonly hands: string }): void {
    const at = new Map<number, number>();
    this.eachTile(chunk, (place, i) => at.set(place, i));
    for (let p = 0; p + 7 <= hands.length; p += 7) {
      const i = at.get(unpack2(hands, p));
      const name = names[unpack2(hands, p + 2)];
      if (i !== undefined && name !== undefined && this.looks[i] !== 0) this.setHand(i, { name, day: unpack3(hands, p + 4) });
    }
  }

  /** The chunk as players get it (ChunkEvent). */
  picture(chunk: number): { chunk: number; heights: string; looks: string; names: string[] } {
    const heights = new Array<string>(CHUNK * CHUNK).fill('0');
    const names: string[] = [];
    let looks = '';
    this.eachTile(chunk, (place, i) => {
      heights[place] = DIGITS.charAt(this.heights[i] ?? 0);
      const look = this.looks[i] ?? 0;
      if (look === 0) return;
      const name = this.hands.get(i)?.name;
      if (name !== undefined && !names.includes(name)) names.push(name);
      looks += pack2(place) + DIGITS.charAt(look) + pack2(name === undefined ? 0 : names.indexOf(name) + 1);
    });
    return { chunk, heights: heights.join(''), looks, names };
  }
}
