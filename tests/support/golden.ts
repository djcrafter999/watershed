import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { type EffectItem, rasterizeEffects } from '@flagstone-engine/client';
import { expect } from 'vitest';
import { encode, type Image } from '../../tools/png.ts';

/**
 * Golden images: small PNGs in tests/golden/ that a drawing must match
 * exactly. Set UPDATE_GOLDEN=1 to write them again, then look at them.
 */

/** One pixel's colour, as text to compare. */
export const pixel = (img: Image, x: number, y: number): string =>
  [...img.data.subarray((y * img.width + x) * 4, (y * img.width + x) * 4 + 3)].join(',');

/** Reads back what `encode` writes: 8-bit RGBA, no filters. */
export function decode(png: Buffer): Image {
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const raw = inflateSync(png.subarray(41, 41 + png.readUInt32BE(33)));
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const at = y * (width * 4 + 1);
    data.set(raw.subarray(at + 1, at + 1 + width * 4), y * width * 4);
  }
  return { width, height, data };
}

export function expectGolden(name: string, img: Image): void {
  const file = fileURLToPath(new URL(`../golden/${name}.png`, import.meta.url));
  if (process.env.UPDATE_GOLDEN === '1') {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, encode(img));
  }
  if (!existsSync(file)) throw new Error(`No golden image ${file}. Run the test with UPDATE_GOLDEN=1 and look at it.`);
  const golden = decode(readFileSync(file));
  expect([img.width, img.height]).toEqual([golden.width, golden.height]);
  let differ = 0;
  for (let i = 0; i < golden.data.length; i += 4)
    if ([0, 1, 2, 3].some((c) => golden.data[i + c] !== img.data[i + c])) differ++;
  expect(differ, `pixels that differ from tests/golden/${name}.png`).toBe(0);
}

const sheets = new Map<string, { image: Image; w: number; h: number }>();
/** Draws world items at 32 pixels a tile, with the game's own sprite sheets. In item order, which the browser does not keep (issue 11). */
export function drawWorld(img: Image, world: readonly EffectItem[]): void {
  const sheetOf = (sprite: string): { image: Image; w: number; h: number } => {
    const known = sheets.get(sprite);
    if (known !== undefined) return known;
    const at = (end: string): Buffer => readFileSync(new URL(`../../content/sprites/${sprite.replace('watershed:', '')}${end}`, import.meta.url));
    const { frameWidth: w, frameHeight: h } = JSON.parse(at('.sprite.json').toString()) as { frameWidth: number; frameHeight: number };
    const read = { image: decode(at('.png')), w, h };
    sheets.set(sprite, read);
    return read;
  };
  const view = { zoom: 1, originX: 0, originY: 0, width: img.width, height: img.height };
  rasterizeEffects(img, { floor: 0, world, light: null, screen: [] }, {
    view,
    tileSize: 32,
    frame: (sprite, n) => {
      const { image, w, h } = sheetOf(sprite);
      const across = image.width / w;
      return { image, sx: (n % across) * w, sy: Math.floor(n / across) * h, width: w, height: h };
    },
  });
}
