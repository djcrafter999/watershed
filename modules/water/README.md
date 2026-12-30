# water

Pails and flow per tile, and the flow step that moves them (`docs/design.md`,
Water). Needs the ground module (heights, springs and the outfall come
from its field) and the valley clock (what the weather does).

```ts
import { water } from '#water';

modules: [[ground, {}], [valleyclock, {}], [water, {}]]
```

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `stepMs` | 2000 | How long one flow step takes. |
| `saveMs` | 60000 | Every chunk whose water changed is saved once in this time. |

## The flow step

A step is spread over its ticks: each tick works through an equal share
of the map's tiles in turn, skipping dry ones. Springs give with the
first share; the outfall and the map's edges take with the last. Tiles
are worked through on the water as it stands, so water only goes to a
lower surface and none is made or lost. A pail that arrived in this step
waits for the next one, so water travels one tile a step.
`modules/water/flow.ts` is that rule alone, without the engine.

## Streams

The heightmap marks the river's `bed` and the `becks`. Their tiles have a
current: up to 16 pails a step go to the next tile downstream as long as
the surface there is not higher. The ground module works out which tile is
next (`field.downstream`) and refuses work on the bed (`river_bed`).

## Weather, seepage and wear

The valley clock says what the weather does (`effects`): it multiplies the
springs, those at the head of a beck apart, and gives whole pails only,
with the rest carried on. Each wet tile off the river bed loses 1 pail
once a minute, 2 in a dry wind; a thirtieth of the tiles has its turn each
step.

Bare made ground loses a spit once the mean flow over it of the last 4
steps has been 6 or more for 30 steps in a row; turfed ground at 12, and
the turf goes with it. Stone-faced, dug and original ground never wear.
The counts are not saved.

## Saving

A map may start with water: `water` in its heightmap, one packed string for
each chunk. A chunk without a saved record is as the map started. The Wend
valley's is a valley day of clear weather, worked out by
`tools/heightmaps.ts`; the proving slope starts dry.

Each chunk's water is one record of the module's store, written at most
once in `saveMs`, spread over the ticks, and read back in the first tick.
When the last player leaves, everything unsaved is written at once. That
also covers a normal stop with players online: the engine has no hook for
a stop, so with nobody online a stop can lose up to a minute of flow
(docs/engine-notes.md).

## Events

`water:picture` (chunks that came near a player) and `water:changes` (the
tiles near them that changed, after each step), as packed text: see
`packTile` in `shared.ts`.

## API (`ctx.use('water')`)

`pails`, `flow`, `to`, `runs`, `tiles`, `setPails`, `restore`, `raise`, `totals`.

## Admin command

`water:pour <player> <pails>` puts water on the tile a player stands on.

`water:totals`: wet tiles, pails, the real time of the last flow step, worked
tiles, changed map tiles and saved entities of every map that runs.

## Browser

Draws the water in four depths, foam at drops of 2 spits or more, and
marks that drift the way the water runs. Both hold still for a player whose
system asks for less motion. API: `water(x, y)`.
