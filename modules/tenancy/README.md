# tenancy

The rules on top of the building module's plots: who may claim one, who
may dig and plant where, wind, and how much a tenancy holds
(`docs/design.md`, Tenancies).

```ts
import { tenancy } from '#tenancy';

modules: [[building, { requirePlot: true }], [flags, {}], [ground, {}], [crops, {}], [valleyclock, {}], [tenancy, {}]]
```

The rules hold on maps with the property `tenancies: true`. The proving
slope has none of them.

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `lessons` | 2 | Lessons to finish before working common land and claiming. |
| `maxTiles`, `maxObjects` | 48, 24 | Most built tiles and objects on one tenancy. |
| `postDays`, `fallowDays` | 120, 180 | Valley days without a visit after which a tenancy is posted, and is fallow. |
| `maxWind` | 180 | Most wind a character has. |
| `windMs` | 240000 | Uptime in which 1 wind comes back. |

## Refusals

Digging, tipping, turf and stone: `not_yours`, `no_lessons`,
`no_wind`. Planting and cutting: `not_your_field`.
Claiming: `no_lessons`. Building: `too_many_tiles`, `too_many_objects`.

A dig or tip costs 1 wind and stone from the quarry 2. Turfing, facing
and the Lesson Ground cost none.

## Fallow plots (`fallow.ts`)

Who holds a plot is the building module's claim. When a plot goes fallow
this module frees it there and keeps a record of who left it. The record
goes when somebody holds the plot again: the old holder by standing on it,
or a new tenant with `tenancy:take`. Both get it with `givePlot`, which
checks no limit, so this module first checks that they hold no other plot.
What is built stays, and its builder may still remove it.

`tenancy:take` takes up the fallow plot under the player: `not_fallow`,
`no_lessons`, `one_tenancy`. Claiming one in the build window answers
`take_it_up`. A tenant gives it up like any other, in the build window.

## Commands

`tenancy:fallow` (admin) lists the fallow plots nobody took up, and who left
each.

`tenancy:lessons <player> <lessons>` (admin) sets how many lessons a player
has finished. `tenancy:claim <player>` (admin) claims the plot it stands on.

## Browser API

`wind()` and `mine(x, y)`, from the `tenancy:state` event, and `land()`, the
plots going fallow and fallow, from `tenancy:land`.

## Saved

Flags on the character: `watershed:tenancy_held`, `watershed:wind`,
`watershed:wind_stamp`. The valley day of each holder's last visit
and the records of fallow plots are in the module's saved store, written
together with the claims, crops and bags.

## API (`ctx.use('tenancy')`)

`plots(instance)`, `onFallow(listener)`, `leftBy`, `wind`, `land`, `ownerAt`, `heldBy`, `lastVisit`, and `free(check)`: work that
costs no wind.
