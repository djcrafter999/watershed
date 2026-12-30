import { fileURLToPath } from 'node:url';
import type { Bot } from '@flagstone-engine/bots';
import { type EntityId, formatProblem, type Project } from '@flagstone-engine/schema';
import { openProject } from '@flagstone-engine/server';
import type { MapInstance } from '@flagstone-engine/sim';
import type { TestWorld } from '@flagstone-engine/testkit';
import type {} from '../../modules/ground/shared.ts';

/** The game's folder, for `t.startGame`. */
export const game = fileURLToPath(new URL('../..', import.meta.url));

export const idOf = (bot: Bot): EntityId => bot.self().id as EntityId;

/** The proving slope, in a world that began there. */
export const slope = (world: TestWorld): MapInstance => startMap(world);

/** Gives items as the game would, all of them or the test fails. */
export function give(world: TestWorld, bot: Bot, items: Readonly<Record<string, number>>): void {
  for (const [item, count] of Object.entries(items)) {
    const left = world.server.modules.use('inventory').give(idOf(bot), `watershed:${item}`, count);
    if (left > 0) throw new Error(`${left} ${item} did not fit in the bag.`);
  }
}

/** The game as a project a test may change before it starts: `t.startGame(project)`. */
export async function openGame(): Promise<Project> {
  const { project, problems } = await openProject(game);
  const errors = problems.filter((p) => p.severity === 'error');
  if (project === null || errors.length > 0) throw new Error(errors.map(formatProblem).join('\n'));
  return project;
}

/** The game with clear weather in every watch, for tests whose numbers rain or a dry wind would change. */
export async function openFair(): Promise<Project> {
  const project = await openGame();
  for (const season of project.content.get('seasons')?.values() ?? []) Object.assign(season.value as object, { weather: [{ id: 'clear', weight: 1 }] });
  return project;
}

/** The game as if it began on the proving slope, which most tests are written for. */
export async function onSlope(): Promise<Project> {
  const project = await openGame();
  project.config = { ...project.config, startMap: 'watershed:proving_slope' as never, startPosition: { x: 60, y: 8, floor: 0 } };
  return project;
}
/** The start map's instance. */
export function startMap(world: TestWorld): MapInstance {
  const instance = world.instance();
  if (instance === undefined) throw new Error('The start map is not running.');
  return instance;
}

/** Counts the miller's first two lessons as done, so a bot may work common land and claim a tenancy. */
export function taught(world: TestWorld, bot: Bot): void {
  world.server.modules.use('flags').set(idOf(bot), 'watershed:lessons_done', 2);
}

/** Teaches a bot every crop. */
export function knowsAll(world: TestWorld, bot: Bot): void {
  for (const crop of ['flax', 'hops', 'cress', 'rice', 'osier']) world.server.modules.use('flags').set(idOf(bot), `watershed:knows_${crop}`);
}

/** What the server had this bot's browser play. */
export const sounds = (bot: Bot): string[] => bot.events().filter((e) => e.name === 'audio:play').map((e) => (e.data as { id: string }).id);
