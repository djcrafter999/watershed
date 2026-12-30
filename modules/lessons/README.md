# lessons

The miller's five lessons (`docs/story.md`, Quests), and the daily reset of
the Lesson Ground.

```ts
import { lessons } from '#lessons';

modules: [/* flags, inventory, quests, dialogue, ground, water, crops, valleyclock, tenancy, shops, survey, works */ [lessons, {}]]
```

## What it does

- Puts the heightmap's `lesson` areas back to their first heights and water
  once each valley day, as soon as no player stands on them.
- Counts the quests' custom objectives: `lesson_hollow`, `lesson_pond`,
  `lesson_crops`, `lesson_sluice`, `lesson_schedule`, `lesson_gauge` and
  `lesson_survey`.
- Gives 8 barley and 8 turnip seed, once, when a character has talked to
  the seedwife in lesson three (flag `watershed:lesson_seed_given`).
- Gives 40 coin back on the first wheel kit bought after lesson five (flag
  `watershed:wheel_discount`).
- Dialogue actions: `lessons:sluice` and `lessons:gauge` give the kit to a
  character who has none of its kind, at most once a valley day,
  `lessons:open` opens `watershed:miller_lessons`,
  `lessons:spade` and `lessons:barrow` give the tool to a character without
  one, `lessons:fresh` resets the ground when nobody stands on it.

- Shows a new player what to do (`guide.ts`): hints, each until it is
  followed (`stays` in `HINTS`) and kept in the browser's storage; frames and arrows on the Lesson Ground; an arrow
  that points there, and back to the miller after the first two lessons. The server tells the marked tiles and the heights
  that finish them and where the miller stands in `lessons:guide` when a player enters.

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `map` | `watershed:wend_valley` | The map with the Lesson Ground. |
| `hollow`, `hollowPails` | 266,217 and 6 | The hollow of lesson one and the water it must hold. |
| `pond`, `pondPails` | 270,212 and 12 | The tile of lesson two and the water it must hold. |
| `ditch`, `dam` | 3 and 5 tiles | The tiles to work in lessons one and two, from the hollow and the pond tile: `dx`, `dy`, and `by` spits. |
| `leat` | 246,182 to 272,191 | The box round the miller's leat, whose water counts as another's work in lesson five. |
| `discount` | 40 | Coin given back on the first wheel kit. |
| `crops`, `kinds` | 4, 2 | Crops and kinds growing in range for lesson three. |

## API (`ctx.use('lessons')`)

`reset(instance)`: puts the ground back now; false while a player stands on it.
