# crops

What players plant, how it grows with the water near it, and the harvest.

```ts
import { crops } from '#crops';

modules: [[inventory, {}], [ground, {}], [water, {}], [valleyclock, {}], [crops, {}]]
```

Each object of `content/crops/` is a kind of crop: its `seed`, the
`wetness` it grows in, its growing time in valley `hours`, its `harvest`
and its `color`. It may need flow (`needsFlow`), something built `beside`
it, grow again after a cut (`regrowsTo`), or be robbed by `rooks` unless
the thing named there stands within 5 tiles.

## Rules

Wetness is 5 at 8 pails or more, 4 at 1 to 7, 3 with water on one of the
eight tiles round, 2 within 2 tiles, 1 within 4, else 0. Rain, and the 2
valley hours after it, add 1 to a wetness of 0 to 2; a dry wind takes 1
from a wetness of 1 to 3. Each valley hour
in range is 1 growth and clears the wilt; 1 outside does nothing; 2 or
more outside is 1 wilt, and 12 in a row kill. In range but without what it
needs, a crop gains nothing. A ripe crop stands for 288 hours and is then
lost; rooks take 1 of the yield every 24 hours, down to 1.

## Intents

`crops:plant {x, y, seed}` and `crops:harvest {x, y}`, on the player's own
tile or one of the eight round it. Rejections: `no_ground`, `too_far`,
`not_a_seed`, `planted`, `blocked`, `no_seed`; `no_crop`, `not_ripe`,
`bag_full` (then the crop stands and nothing is given).

## Saving

The crops of a chunk are the `crops:chunk` component on the ground
module's entity for it, and the valley hour they have grown to is `crops:hour`
on that of chunk 0, so all of it is in the same save as the bags. The
module compares that hour with the valley clock, so each crop gets each
hour once, also after a crash.

## Command

`crops:hours <hours>` (admin) lets hours pass for the crops at once, with
the water as it is: for tests and playtests.

## API (`ctx.use('crops')`)

`wetness`, `at`, `passHours`, and `rule(check)`: asked before a character
plants or cuts; a code refuses. `onHarvest(listener)`: who cut what.

## Browser

Draws plain marks that rise and colour as a crop grows. Tool 3 plants the
chosen seed on a click, or F, and cuts a ripe crop; the key again goes to the
next seed in the bag. A click on a growing crop says when it is ripe or why
it is not growing, and planting where it will not grow says so
(`words.ts`).

An ailing crop is drawn paler and with a sign from `watershed:marks`: a drop
when it is too wet, a sun when it is too dry.
