# away

Each character's "While you were away" list (`docs/design.md`, Away list).

```ts
import { away } from '#away';

modules: [/* ground, valleyclock */ [away, {}]]
```

## What it does

- Keeps the newest 40 entries of each character in the store, each with the
  valley hour it happened.
- Sends the list when the player arrives. The browser opens it when there is
  something new, and N opens it at any time.
- Tells a player who is there at once, on the tool bar's line.
- Drops the list of a character who has not been in the world for
  `forgetDays`, unless a rule keeps it (`keepFor`). The tenancy module keeps
  those of tenants, and of old holders whose fallow plot nobody took up. The
  name of every character stays, a few bytes each: notices find the maker of
  old work by it.
- An entry stays new until the player's browser has shown it (`away:seen`).

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `forgetDays` | 28 | Valley days after which the list of a character who has not come back is dropped. |
| `keep` | 40 | Entries kept for each character, the newest. |

## API (`ctx.use('away')`)

`report(characterId, text, key?)`: tells a character something, once in a
valley day for each `key`; with `{ replace: true }` it takes the place of
older entries with that key. `list(characterId)`: its entries, oldest first.
`keepFor(rule)`: keeps the lists of the characters the rule names.
`characterOf(name)`: the character of a name, away or not.
