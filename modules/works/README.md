# works

Water structures players place from kits: sluices, weirs, mill wheels,
stew stakes, eel traps and staff gauges (`docs/design.md`, Works).

```ts
import { works } from '#works';

modules: [/* inventory, flags, building, ground, water, crops, valleyclock, tenancy, npc, places, away */ [works, {}]]
```

## What it does

- Places a works from its kit on the character's own tenancy or on common
  land, and gives the kit back to the owner who takes it up. A works is a
  saved entity with a saved component, so it is there after a restart.
- Tells the water how high a works stands: a sluice only while closed, a
  weir always, with a notch that lets 2 pails a flow step by.
- Opens and closes gates by their four-watch schedule, at each valley
  hour, with nobody online.
- Turns mill wheels by the mean flow of the last 4 steps, less what ran
  back again, and the drop to the tile it runs to, and mills the loads of those with gear and a
  mill house (`mills.ts`). Work is kept in memory and settled into the
  wheel's saved `Hopper` each valley hour, when a player looks at or
  changes the hopper, and when the last player leaves.
- Measures the pond of each stew stake every valley hour, and grows,
  starves or loses its fish; keeps a heron by a pond with a shallow edge;
  fills eel traps at the day's turn (`ponds.ts`).
- Tells a gauge's owner when the water crosses a mark (`gauges.ts`), a
  mill's when it stops, and a pond's when its fish die, through the `away`
  module.
- Refuses digging, tipping, planting and building where a works stands.
- Counts a character's works in the flag `watershed:works_owned`, and the
  wheels with gear in `watershed:mills_built`.
- Takes up the works a character left on a tenancy that went fallow, with
  all that was in them, and keeps it on a saved entity until it is back
  (`kept.ts`).
- Lets another module hold a gate's schedule (`gateRule`), as the board does
  for one under an agreement.

In the browser it is tool 5: a click, or F, places the kit the tool shows, and 5
again picks the next kit. A click on a works beside the player opens its
window: a sluice's schedule, a wheel's power, gear and hopper, a pond's
fish, a trap's eels or a gauge's marks. Anyone may look, and only the
owner gets the buttons. The first button has the focus, so Tab and Space
or Enter are enough.

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `perCharacter` | 12 | Most works one character owns. |
| `perMap` | 600 | Most works on one map. |
| `wheelFlow` | 2 | Least mean flow over its tile that turns a wheel. |
| `herons` | 20 | Most herons at ponds. |
| `houseRange` | 12 | How many tiles from its wheel a mill house may stand. |

## Content: `content/works/<name>.json`

`name`, `kit`, `on` (`land`, `bed` or `any`), `raises` (spits), `apart`
(least tiles to the next of its kind), `pails` (least water where it is
placed), `animation`, and `closed`, the frame of a gate while closed. Only
a kind with `closed` has a schedule. A kind with `turns`, the frame of a
turning wheel, is a mill wheel. `keeps` is `pond` for a stew stake and
`eels` for an eel trap and `marks` for a staff gauge.

`content/mill_gear/<name>.json`: `gear`, `load` and `product`, item ids.

## Intents

| Intent | Data | Refusals |
|--------|------|----------|
| `works:place` | `x`, `y`, `kit` | `no_ground`, `too_far`, `no_kit`, `on_the_bed`, `off_the_bed`, `not_here`, `not_yours`, `no_lessons`, `planted`, `blocked`, `too_shallow`, `too_close`, `valley_full`, `too_many_works` |
| `works:takeUp` | `entity` | `no_works`, `too_far`, `not_your_works`, `bag_full`, `has_gear`, `has_fish`, `has_eels` |
| `works:look` | `entity` | `no_works`, `too_far`. Settles a mill and answers with the event `works:wheel` |
| `works:gear` | `entity`, `gear` (`null` takes it off) | those of `takeUp`, `no_wheel`, `no_gear`, `has_gear`, `no_mill_house`, `hopper_in_use` |
| `works:load` | `entity`, `load`, `count` | those of `takeUp`, `no_wheel`, `no_gear`, `wrong_load`, `hopper_in_use`, `hopper_full`, `no_load` |
| `works:unload` | `entity`, `what` (`loads` or `products`) | those of `takeUp`, `no_wheel`, `hopper_empty` |
| `works:stock` | `entity`, `count` | those of `takeUp`, `no_pond`, `pond_small`, `pond_full`, `no_fry` |
| `works:net` | `entity` | those of `takeUp`, `no_pond`, `no_net`, `only_fry`, `no_fish` |
| `works:takeEels` | `entity` | those of `takeUp`, `no_eels` |
| `works:marks` | `entity`, `high`, `low` (pails, or `null`) | those of `takeUp`, `no_gauge`, `marks_crossed` |
| `works:schedule` | `entity`, `open` (4 booleans, one a watch) | `no_works`, `too_far`, `not_your_works`, `no_gate` |

## API (`ctx.use('works')`)

`at(instance, x, y)`: the works on a tile. `isOpen(instance, works)`:
whether a gate is open now, and undefined for what is no gate.
`onMilled(listener)`: whose mill made what, as its work is counted.
`wheel(works)`: a wheel's `flow`, `drop` and `power`. `gateRule(check)` and
`setSchedule(instance, works, open)`: for what holds a gate's schedule. In
the browser, `extend(add)` adds lines and buttons to a works' window.
