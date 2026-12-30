# effects

What work and water look like for a moment: clods from the spade, earth and
spray where a bank wears away, a rush through an opening sluice, spray below
a weir and drops from a turning wheel. The particles are in
`content/particles/`. It changes no rule.

```ts
import { effects } from '#effects';

modules: [[effects, {}]]
```

The bursts are made in the browser from `ground:changed` and `works:gate`,
which go only to the players near them, and not at all for a player whose
system asks for less motion (`../ground/still.ts`). The spray of weirs and wheels is an
emitter on the works itself.
