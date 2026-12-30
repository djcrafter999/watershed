import { capture } from '@flagstone-engine/cli';

/**
 * A player raises a bank and lays turf and stone on it, another digs beside
 * it, and the survey overlay shows all heights and whose work it is:
 *   npx flagstone capture captures/survey.ts --out docs/media/m2
 * Writes bank.png and survey.png.
 */
export const survey = capture(async (c) => {
  await c.admin('teleport capture 60 8 0 watershed:proving_slope');
  for (const item of ['hand_barrow', 'earth 5', 'turf 2', 'stone 2', 'survey_staff'])
    await c.admin(`inventory:give capture watershed:${item}`);
  const bob = await c.bot('bob');
  await c.admin('inventory:give bob watershed:spade');
  await c.admin('teleport bob 64 11 0 watershed:proving_slope');
  await c.player.walkTo(61, 10);
  const load = async (times: number): Promise<void> => {
    for (let n = 0; n < times; n++) await c.player.press('2');
  };
  await load(1);
  for (const [x, y] of [[60, 9], [61, 9], [62, 9], [60, 11], [61, 11]] as const) {
    await c.player.click(x, y);
    await c.wait(1300);
  }
  // With the earth gone the next load is turf, then stone.
  await load(1);
  for (const x of [60, 61]) {
    await c.player.click(x, 9);
    await c.wait(1300);
  }
  await load(1);
  for (const x of [60, 61]) {
    await c.player.click(x, 11);
    await c.wait(1300);
  }
  await load(1);
  for (const [x, y] of [[64, 10], [65, 10]] as const) {
    await bob.intent('ground:dig', { x, y });
    await c.wait(1800);
  }
  await c.shot('bank', { clip: 'page' });
  await c.player.press('4');
  await c.player.click(62, 9);
  await c.wait(1500);
  await c.player.press('h');
  await c.wait(300);
  c.expect((await c.player.panel('ground:tools'))?.includes('Last worked by capture') === true, 'the staff names the last hand');
  await c.shot('survey', { clip: 'page' });
});
