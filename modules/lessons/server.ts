import { QuestStageDone } from '@flagstone-engine/quests/shared';
import { ItemBought } from '@flagstone-engine/shops/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import { type MapInstance, PlayerControlled, Name, Position } from '@flagstone-engine/sim';
import { CropSchema } from '../crops/shared.ts';
import { HAND_BARROW, SPADE } from '../ground/shared.ts';
import { HOURS_A_DAY } from '../valleyclock/calendar.ts';
import { Gauge, Schedule } from '../works/shared.ts';
import { BANK, GATE, GuideEvent, type LessonsApi, lessonsModule, LEVEL, NEIGHBOUR, SEED_GIVEN, WET_DRY, WHEEL_DISCOUNT } from './shared.ts';

const MILLER = 'watershed:miller_quern';
const WHEEL_KIT = 'watershed:wheel_kit';
/** The valley day, plus 1, the miller last handed a kit over again. */
const KIT_DAY = 'watershed:lesson_kit_day';

export const lessons = defineServer(lessonsModule, (ctx): LessonsApi => {
  const { config, world, store } = ctx;
  const flags = ctx.use('flags');
  const inventory = ctx.use('inventory');
  const quests = ctx.use('quests');
  const dialogue = ctx.use('dialogue');
  const ground = ctx.use('ground');
  const water = ctx.use('water');
  const crops = ctx.use('crops');
  const clock = ctx.use('valleyclock');
  const tenancy = ctx.use('tenancy');
  const works = ctx.use('works');

  /** The Lesson Ground's tiles and the box round them. */
  const areaOf = (instance: MapInstance) => {
    const f = ground.field(instance);
    const tiles: { x: number; y: number }[] = [];
    f?.lesson.forEach((on, i) => {
      if (on === 1) tiles.push({ x: i % f.width, y: Math.floor(i / f.width) });
    });
    const first = tiles[0];
    const last = tiles.at(-1);
    if (f === undefined || first === undefined || last === undefined) return undefined;
    return { f, tiles, box: { x: first.x, y: first.y, w: last.x - first.x + 1, h: last.y - first.y + 1 } };
  };
  const areas = new Map<string, ReturnType<typeof areaOf>>();
  const reset = (instance: MapInstance): boolean => {
    const known = areas.get(instance.key);
    const area = known !== undefined && known.f === ground.field(instance) ? known : areaOf(instance);
    if (area === undefined) return false;
    areas.set(instance.key, area);
    const { f, tiles, box } = area;
    const { entities } = instance;
    for (const id of entities.with(PlayerControlled)) {
      const at = entities.get(id, Position);
      if (at !== undefined && f.lesson[at.y * f.width + at.x] === 1) return false;
    }
    for (const { x, y } of tiles) ground.setHeight(instance, x, y, f.original[y * f.width + x] ?? 0);
    water.restore(instance, box);
    return true;
  };

  // On arrive, not on enter: a reloaded page starts empty while its character is still in the world.
  ctx.onPlayerArrive((instance, player) => {
    const f = instance.mapId === config.map ? ground.field(instance) : undefined;
    if (f === undefined) return;
    const { hollow, ditch, pond, dam } = config;
    const guides = ([[LEVEL, hollow, ditch], [BANK, pond, dam]] as const).map(([quest, at, marks]) => ({
      quest,
      at,
      marks: marks.map(({ dx, dy, by }) => {
        const [x, y] = [at.x + dx, at.y + dy];
        return { x, y, dig: by < 0, to: (f.original[y * f.width + x] ?? 0) + by };
      }),
    }));
    const stands = instance.map.entities.find((e) => e.type === 'npc_spawner' && e.props.npc === MILLER);
    ctx.notify(GuideEvent, { guides, miller: stands === undefined ? null : { x: stands.x, y: stands.y } }, [player]);
  });

  // Each valley day the ground is put back, as soon as nobody stands on it.
  const second = world.ticksFor(1000);
  ctx.system({
    id: 'lessons:day',
    after: ['valleyclock:tick', 'ground:load', 'water:flow'],
    run: (instance) => {
      if (instance.mapId !== config.map || world.tick % second !== 0) return;
      const today = Math.floor(clock.time().hours / HOURS_A_DAY);
      const key = `reset:${instance.key}`;
      const last = store.get(key);
      if (last === today) return;
      if (last === undefined || reset(instance)) store.set(key, today);
    },
  });

  // What the lessons ask for
  const kinds = world.project.content.get('crops');
  /** Whether a character's tenancy has enough crops growing where they like it. */
  const farmed = (instance: MapInstance, entity: EntityId): boolean => {
    const id = tenancy.heldBy(instance, entity);
    const plot = instance.map.entities.find((e) => e.type === 'building_plot' && e.id === id);
    if (plot === undefined) return false;
    let count = 0;
    const found = new Set<string>();
    for (let y = plot.y; y < plot.y + Number(plot.props.height); y++)
      for (let x = plot.x; x < plot.x + Number(plot.props.width); x++) {
        const planted = crops.at(instance, x, y);
        const crop = planted === undefined ? undefined : CropSchema.safeParse(kinds?.get(planted.crop)?.value).data;
        if (planted === undefined || crop === undefined) continue;
        const wet = crops.wetness(instance, x, y);
        if (wet < crop.wetness.min || wet > crop.wetness.max) continue;
        count++;
        found.add(planted.crop);
      }
    return count >= config.crops && found.size >= config.kinds;
  };
  ctx.system({
    id: 'lessons:check',
    after: ['lessons:day'],
    run: (instance) => {
      if (instance.mapId !== config.map || world.tick % second !== 0) return;
      const { hollow, pond } = config;
      const filled = water.pails(instance, hollow.x, hollow.y) >= config.hollowPails;
      const held = water.pails(instance, pond.x, pond.y) >= config.pondPails;
      for (const player of instance.entities.with(PlayerControlled)) {
        if (filled) quests.progress(player, 'custom', 'lesson_hollow');
        if (held) quests.progress(player, 'custom', 'lesson_pond');
        if (quests.state(player, WET_DRY) === 'active' && farmed(instance, player)) quests.progress(player, 'custom', 'lesson_crops');
        if (quests.state(player, GATE) === 'active')
          for (const id of works.owned(instance, player)) {
            const open = instance.entities.get(id, Schedule)?.open;
            const at = instance.entities.get(id, Position);
            if (open === undefined || at === undefined) continue;
            if (water.pails(instance, at.x, at.y) > 0) quests.progress(player, 'custom', 'lesson_sluice');
            if (open.includes(true) && open.includes(false)) quests.progress(player, 'custom', 'lesson_schedule');
          }
        if (quests.state(player, NEIGHBOUR) === 'active')
          for (const id of works.owned(instance, player)) {
            const marks = instance.entities.get(id, Gauge);
            if (marks !== undefined && marks.high !== null && marks.low !== null) quests.progress(player, 'custom', 'lesson_gauge');
          }
      }
    },
  });

  /** Into the bag, and what does not fit on the ground beside the player. */
  const give = (instance: MapInstance, entity: EntityId, item: string, count: number): void => {
    const left = inventory.give(entity, item, count);
    const at = instance.entities.get(entity, Position);
    if (left > 0 && at !== undefined) inventory.spawnGround(instance, at, item, left);
  };
  ctx.on(QuestStageDone, (instance, { entity: id, quest, stage }) => {
    const entity = id as EntityId;
    // Idony hands over the seed, once.
    if (quest !== WET_DRY || stage !== 1 || flags.is(entity, SEED_GIVEN)) return;
    flags.set(entity, SEED_GIVEN);
    give(instance, entity, 'watershed:barley_seed', 8);
    give(instance, entity, 'watershed:turnip_seed', 8);
  });
  dialogue.action('lessons:open', ({ player, speaker }) => void dialogue.open(player, 'watershed:miller_lessons', speaker));
  for (const [name, item] of [['spade', SPADE], ['barrow', HAND_BARROW]] as const)
    dialogue.action(`lessons:${name}`, ({ player, instance }) => {
      if (inventory.count(player, item) === 0) give(instance, player, item, 1);
    });
  // A kit that got lost is handed over again, once a valley day, to who has none of its kind.
  for (const [name, item, part] of [['sluice', 'watershed:sluice_kit', Schedule], ['gauge', 'watershed:staff_gauge', Gauge]] as const)
    dialogue.action(`lessons:${name}`, ({ player, instance }) => {
      const today = Math.floor(clock.time().hours / HOURS_A_DAY) + 1;
      const lost = flags.get(player, `${KIT_DAY}_${name}`) ?? 0;
      if (lost === today || inventory.count(player, item) > 0 || works.owned(instance, player).some((id) => instance.entities.has(id, part))) return;
      flags.set(player, `${KIT_DAY}_${name}`, today);
      give(instance, player, item, 1);
    });
  const survey = ctx.use('survey');
  /** Is this tile the water of the miller's leat? */
  const inLeat = (instance: MapInstance, x: number, y: number): boolean => {
    const f = ground.field(instance);
    const { from, to } = config.leat;
    const i = y * (f?.width ?? 0) + x;
    return instance.mapId === config.map && x >= from.x && x <= to.x && y >= from.y && y <= to.y && (f?.downstream[i] ?? -1) >= 0 && f?.bed[i] !== 1;
  };
  survey.name((instance, x, y) => (inLeat(instance, x, y) ? "The miller's leat, dug before your time." : undefined));
  survey.onRead((instance, player, x, y) => {
    const hand = ground.hand(instance, x, y)?.name;
    if (inLeat(instance, x, y) || (hand !== undefined && hand !== instance.entities.get(player, Name)?.name)) quests.progress(player, 'custom', 'lesson_survey');
  });
  ctx.on(ItemBought, (_instance, { player, item }) => {
    const entity = player as EntityId;
    if (item !== WHEEL_KIT || !flags.is(entity, WHEEL_DISCOUNT)) return;
    flags.set(entity, WHEEL_DISCOUNT, 0);
    inventory.addCurrency(entity, config.discount);
  });
  // A lesson begins on fresh ground, unless somebody is at work there.
  dialogue.action('lessons:fresh', ({ instance }) => void reset(instance));

  return { reset };
});
