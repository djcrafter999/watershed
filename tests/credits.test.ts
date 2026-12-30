import { readdirSync, readFileSync } from 'node:fs';
import { matchesGlob } from 'node:path';
import { expect, test } from 'vitest';

test('CREDITS.md names the source of every picture and sound in content/', () => {
  const credits = [...readFileSync('CREDITS.md', 'utf8').matchAll(/`([\w*/]+\.(?:png|ogg))`/g)].map((m) => m[1] ?? '');
  const files = readdirSync('content', { recursive: true, encoding: 'utf8' }).filter((f) => /\.(?:png|jpe?g|webp|ogg|mp3|wav|ttf|woff2?)$/.test(f));
  expect(files.length).toBeGreaterThan(30);
  expect(files.filter((f) => !credits.some((c) => matchesGlob(f, c)))).toEqual([]);
});
