# people

Gives each player one of four looks, by the id of their character, so a
character always looks the same. The people of Sallow Mill have looks of
their own in `content/npcs/`.

```ts
import { people } from '#people';

modules: [[people, {}]]
```

The digging pose is set by the `ground` module while a piece of work lasts.
