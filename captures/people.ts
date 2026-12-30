import { capture } from '@flagstone-engine/cli';

/**
 * The people of Sallow Mill, the seedwife's stall, and what a tenant can build:
 *   npx flagstone capture captures/people.ts --out docs/media/m3
 * Writes miller.png, seed-stall.png and buildables.png.
 */
export const people = capture(async (c) => {
  await c.wait(1500);
  await c.player.click(259, 198);
  await c.wait(1500);
  await c.shot('miller', { clip: 'page' });
  await c.player.press('3'); // good day
  await c.wait(500);
  await c.admin('teleport capture 255 198');
  await c.wait(1500);
  await c.player.click(254, 199);
  await c.wait(1500);
  await c.player.press('1');
  await c.wait(1000);
  await c.shot('seed-stall', { clip: 'page' });
  await c.player.press('Escape');

  const tenant = await c.bot('tenant');
  await c.admin('tenancy:lessons tenant 2');
  for (const [item, n] of [['withies', 30], ['plank', 60], ['nails', 60], ['stone', 40]] as const)
    await c.admin(`inventory:give tenant watershed:${item} ${n}`);
  await c.admin('teleport tenant 15 175');
  await c.wait(1500);
  c.expect((await tenant.intent('building:claim', {})).ok, 'the plot is claimed');
  const rows = [
    ['gravel_path', 'plank_walk', 'cobble_yard', 'flag_floor', 'drystone_wall'],
    ['wattle_fence', 'post_rail', 'hedge', 'field_gate', 'boundary_stone', 'way_post'],
    ['tool_shed', 'seed_bin', 'scarecrow', 'hop_poles', 'bench', 'table'],
    ['well_head', 'hay_rick', 'bee_skep', 'drying_rack', 'hand_cart'],
  ];
  for (const [r, row] of rows.entries()) {
    for (const [n, name] of row.entries()) {
      await c.admin(`teleport tenant ${11 + n * 2} ${172 + r * 2}`);
      await c.wait(250);
      const at = { x: 10 + n * 2, y: 171 + r * 2, floor: 0 };
      const placed = await tenant.intent('building:place', { buildable: `watershed:build_${name}`, ...at });
      c.expect(placed.ok, `${name} is built: ${JSON.stringify(placed)}`);
      await c.wait(250);
    }
  }
  await c.admin('teleport capture 15 179');
  await c.wait(2500);
  await c.shot('buildables', { clip: 'page' });
});
