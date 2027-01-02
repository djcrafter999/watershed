# ground

The height of every tile: the map's original heights plus what players
dug and tipped. Digging never changes a map tile.

```ts
import { ground } from '#ground';

modules: [[inventory, {}], [ground, {}]]
```

A map takes part when its `heightmap` property names an object of
`content/heightmaps/` (written by `node tools/heightmaps.ts`). That file
also marks the map's springs and outfall, which the water module reads.
It stays on the server; players get heights by chunk.

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `digMs` | 1500 | How long one dig takes. |
| `ditchingMs` | 1000 | The same with the ditching spade. |
| `tipMs` | 1000 | How long tipping one earth takes. |
| `carryBare` | 2 | Most earth carried without a barrow. |
| `carryHandBarrow` | 6 | Most earth carried with the hand barrow. |
| `carryWheelbarrow` | 10 | Most earth carried with the wheelbarrow. |
| `maxWorked` | 400 | Most worked tiles on common land with the same last hand. |

## Intents

`ground:dig {x, y}` and `ground:tip {x, y}`, on the player's own tile or
one of the eight round it. The answer comes when the work begins; the
rules are checked again when it is done, and `ground:worked` says how it
ended. Rejections: `no_ground`, `too_far`, `busy`, `river_bed`, `no_spade`,
`too_much_earth`, `too_deep`, `no_earth`, `too_high`, `quarry`,
`too_many_worked`, and `bag_full` at the end of a dig. Digging on the
Quarry Face gives a stone and changes no height.

`ground:refused` tells a player why a trade or a drop was refused: earth over
the carrying limit on either side (`trade_earth`, `trade_earth_theirs`), or
a barrow with too much earth in it to put down (`barrow_full`).

`ground:cover {x, y, with}` lays `turf` or `stone` from the bag on bare
made ground. Rejections besides: `no_turf`, `no_stone`, `not_made`,
`covered`. Digging or tipping there makes it bare again.

A character may be the last hand on at most `maxWorked` (400) worked tiles
outside the building plots; then only ground that is worked already can be
worked.

## Saving

Each 32 by 32 chunk has one unseen entity on the map's north edge row
with a `ground:chunk` component (four characters per worked tile) and a
`ground:hands` one (who last worked it, and the valley day). The
engine writes it in the same save as the bags. Entities are restored
after modules are set up, so the module reads them in the first tick.

## API (`ctx.use('ground')`)

`field(instance)` (live heights, looks, springs, outfall), `height`,
`look`, `setHeight` (within the limits; moves no earth), `setLook`, `hand`
and `workedBy` (the last hand, and a character's count), `chunkEntity`
(where other modules keep their own component for a chunk),
`carryLimit`, `watchers(instance, chunk)` and `onNear(listener)` (chunks
that came near a player: send what they need to draw them).

## Rules from other modules

`ctx.use('ground').rule(check)` is asked before any work and again when it
is done, and refuses with a code. `onWorked` runs after finished work. The
tenancy module uses both.

## Browser

Draws height shades, step lines and worked ground, and holds the tool
bar: keys 1 to 5 choose a tool, and a click on the player's tile or one
beside it uses it there. F clicks the tile the player faces and R turns the
player (`face.ts`). API: `height`, `look`, `covered`, `version`,
`coveredKey`, `hand` (who last worked a tile), and `tools` (`add` puts another module's
tool on the bar, `say` tells the player something over it, `button`
puts a button there for touch screens, `onClick`
takes a click beside the player that no tool took).
