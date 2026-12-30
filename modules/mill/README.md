# mill

What the people of Sallow Mill do that their dialogues and shops cannot
say on their own (`docs/design.md`, Economy).

```ts
import { mill } from '#mill';

modules: [[flags, {}], [inventory, {}], [dialogue, {}], [shops, {}], [mill, { startCoin: 30 }]]
```

- A new character gets `startCoin` coin, once (flag `watershed:arrived`).
- The dialogue action `mill:seeds` opens the seedwife's stall with the
  seeds the character has learned (`stallFor` in `shared.ts` picks the
  shop by the `watershed:knows_*` flags).

In the browser, keys 1 to 9 pick the numbered answers of an open dialogue;
the tool bar gets keys 1 to 5 back when it closes.

The harvests that teach flax and hops are counted by the crops module.
