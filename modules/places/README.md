# places

The named places of a map. A placed entity of type `place` has a `name`
and a `radius` in tiles; a player inside it sees the name on screen. Where
two reach a tile the smaller one counts.

```ts
import { places } from '#places';

modules: [[places, {}]]
```

## Events

`places:at {name}` goes to a player who comes to a place or leaves it
(`null`).

## API (`ctx.use('places')`)

`on(instance)` lists a map's places; `at(instance, x, y)` is the one a
tile belongs to.
