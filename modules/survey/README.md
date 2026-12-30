# survey

The survey staff and the survey overlay: what a tile's height, water and
flow are, and who last worked it.

```ts
import { survey } from '#survey';

modules: [[ground, {}], [valleyclock, {}], [water, {}], [survey, {}]]
```

## Intents

`survey:read {x, y}`, on the player's own tile or one of the eight round
it, with a survey staff in the bag. The answer is the `survey:reading`
event, to that player alone. Rejections: `no_ground`, `too_far`,
`no_staff`.

## API (`ctx.use('survey')`)

`onRead(listener)`: who read what. `name(known)`: words for tiles made
before any character came, such as the miller's leat, which the staff
tells where nobody has worked since.

## Browser

Tool 4 reads a tile. H shows the height of every tile in view as a number
and tints worked ground: blue is the player's own, purple another
character's. With a seed chosen (tool 3), the player's own tenancy is tinted by how well
each tile suits it instead: green in the crop's range, yellow one step
outside, red further. The numbers are frames of `watershed:survey_digits`, one for
each height, drawn by `tools/survey-digits.ts`. Every tint has a sign from
`watershed:marks` as well (`modules/ground/marks.ts`), and a key names them.
