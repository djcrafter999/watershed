import { expect, test } from 'vitest';
import { CropSchema } from '../modules/crops/shared.ts';
import { growthText, plantedText } from '../modules/crops/words.ts';
import crops from '../content/crops/crops.json' with { type: 'json' };

const kind = (id: string) => {
  const { id: _, ...crop } = crops.find((c) => c.id === `crop_${id}`) ?? { id };
  return CropSchema.parse(crop);
};
const at = (growth: number, wilt = 0) => ({ crop: 'watershed:any', growth, wilt });
const soil = (wetness: number, runs = false) => ({ wetness, runs });

test('a click on a growing crop says when it is ripe, or why it is not growing', () => {
  const barley = kind('barley');
  expect(growthText(barley, at(0), soil(1))).toBe('Barley: 0 of 72 valley hours grown. Ripe in about 12 real hours.');
  expect(growthText(barley, at(68), soil(2))).toBe('Barley: 68 of 72 valley hours grown. Ripe in about 40 minutes.');
  expect(growthText(barley, at(10, 3), soil(2))).toBe('Barley: 10 of 72 valley hours grown, and wilting. Ripe in about 10 real hours.');
  expect(growthText(barley, at(10), soil(0))).toBe('Barley: 10 of 72 valley hours grown, but it is too dry here: it waits.');
  expect(growthText(barley, at(10), soil(4))).toBe('Barley: 10 of 72 valley hours grown, but it is too wet here: it is dying.');
  expect(growthText(kind('cress'), at(0), soil(4))).toBe('Watercress: 0 of 48 valley hours grown, but no water runs here: it waits.');
  expect(growthText(kind('hops'), at(114), soil(2))).toBe('Hops: 114 of 120 valley hours grown. Ripe in about 1 real hour. It grows only beside hop poles.');
});

test('who plants where the crop does not grow is told at once', () => {
  expect(plantedText(kind('turnip'), soil(2))).toBeUndefined();
  expect(plantedText(kind('turnip'), soil(1))).toBe('Planted, but it is too dry here for turnip: it will not grow until that changes.');
  expect(plantedText(kind('turnip'), soil(4))).toBe('Planted, but it is too wet here for turnip: it will die unless that changes.');
  expect(plantedText(kind('cress'), soil(4, true))).toBeUndefined();
});
