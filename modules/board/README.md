# board

The notice board at Sallow Mill (`docs/design.md`, Neighbours).

```ts
import { board } from '#board';

modules: [/* chat, trade, flags, npc, dialogue, quests, ground, water, crops, valleyclock, places, away, tenancy, survey, works */ [board, {}]]
```

## What it does

- Opens the board's panel for the dialogue action `board:open`, which also
  completes lesson five's stage of reading it. `board:read` opens the
  miller's dialogue that runs it.
- Keeps notices and writs (`notices.ts`) in one store record. Neither gives
  nor takes an item, so they need no save together with the bags.
- Keeps sluice agreements (`agreements.ts`): the owner offers the schedule
  to a player near the sluice, who signs it. After that either party offers
  a change and the other agrees. Offers are kept in memory only.
- Finds the character behind a worked tile by the name the ground keeps and
  the `away` module's list of names.
- Tells a tenant's away list of the first ripe and the first lost plant of
  each crop in a valley day.
- Draws the valley map (`map.ts`) for a player who asks: a character for
  each 4 by 4 tiles, plots and place names.
- `board:opinion` opens the miller's opinion of the player, chosen by flags.
- Runs the "Valley" chat channel and the weather glass (`valley.ts`), and
  calls a flood by the river's mean level at the mill.
- Keeps the Miller's Ledger (`ledger.ts`) in one store record: four
  records, worked out each valley day, and the autumn's tally.

In the browser, reading a tile with the survey staff opens a small window
when something can be done about it: pin a notice, or put the tile back a
spit under a writ. Its first button has the focus.

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `keeper` | `watershed:miller_quern` | The NPC the board hangs beside. |
| `range` | 4 | How near the keeper a player signs the board. |
| `noticeDays`, `writDays` | 6, 6 | Valley days a notice waits, and a writ lasts. |
| `writTiles` | 24 | Tiles a writ lets its holder put back. |
| `reach` | 6 | Tiles round the named one that count. |
| `maxAgainst` | 3 | Most open notices against one character. |
| `signRange` | 3 | How near a sluice both parties stand to sign or change an agreement. |
| `agreementDays` | 28 | Valley days an agreement stands. |
| `map` | `watershed:wend_valley` | The map with the mill, whose river and ditches are measured. |
| `mapMs` | 10000 | Least time between two maps for one player. |
| `gauge` | 262, 180, 10 by 26 | The box whose river tiles are the mill's gauge. |
| `floodMark`, `floodOver` | 14, 10 | Mean pails over a minute that begin a flood, and that end it. |
| `restDays` | 12 | Days after a writ ran out before the next complaint against the same character. |

## Intents and refusals

- `board:pin {x, y}`: `no_tenancy`, `too_far`, `not_common`, `not_worked`,
  `nobodys_work`, `your_own_work`, `one_notice`, `enough_notices`,
  `writ_rests`.
- `board:sign {notice}`: `no_notice`, `not_your_notice`, `not_at_board`,
  `signed_already`.
- `board:restore {x, y}`: `no_writ`, `not_common`, `not_worked`,
  `not_their_work`, `writ_spent`, `busy`, and what the ground refuses.
- `board:offer {x, y, to, open}`: `no_gate`, `nobody_there`,
  `not_your_sluice`, `not_both_here`.
- `board:agree {x, y, open}`: `no_offer`, `not_both_here`. The schedule is
  the one the player read.
- `board:map {}`: `too_soon`, `no_map`.

`board:glass` is a player command that reads the weather glass.

While an agreement stands `works:schedule` and `works:takeUp` answer
`agreed`.

Flags on the character: `watershed:notice_against`, `watershed:writ_held`.

## API (`ctx.use('board')`)

`notices()`, `writs()` and `agreements()`: those that stand. `ledger()`: the
records as last worked out, and the last tally.
