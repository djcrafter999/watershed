import { CHUNK } from './shared.ts';

/** What a client knows of the map's tiles, one record per chunk near the player. */
export class ChunkTiles<T> {
  private readonly chunks = new Map<number, T>();
  private wide = 1;
  /** Goes up with every change: drawing is worked out again when it moves. */
  version = 0;

  /** A new map: everything known is about the old one. */
  reset(mapWidth: number): void {
    this.chunks.clear();
    this.wide = Math.ceil(mapWidth / CHUNK);
    this.version++;
  }
  keepOnly(chunks: readonly number[]): void {
    for (const c of [...this.chunks.keys()]) if (!chunks.includes(c)) this.chunks.delete(c);
    this.version++;
  }
  put(chunk: number, value: T): void {
    this.chunks.set(chunk, value);
    this.version++;
  }
  chunk(chunk: number): T | undefined {
    return this.chunks.get(chunk);
  }
  /** The record of the chunk a tile is in. */
  at(x: number, y: number): T | undefined {
    if (x < 0 || y < 0 || x >= this.wide * CHUNK) return undefined;
    return this.chunks.get(Math.floor(y / CHUNK) * this.wide + Math.floor(x / CHUNK));
  }
}
/** A tile's place in its chunk. */
export const placeOf = (x: number, y: number): number => (y % CHUNK) * CHUNK + (x % CHUNK);
