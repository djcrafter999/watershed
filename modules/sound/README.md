# sound

What players hear: the spade, the barrow and the sluices near them, wheels
that turn, coin that changes hands, running water that gets louder as it gets
quicker, and the valley's tune, which slows down in the rain. The sounds are
in `content/sounds/`, made by `sound-scripts/`.

```ts
import { sound } from '#sound';

modules: [[sound, {}]]
```

| Config | Default | Meaning |
|---|---|---|
| `musicOn` | `watershed:wend_valley` | The map that has music. |
| `earshot` | 6 | Tiles within which running water is heard. |

Rain is a loop of the weather itself (`content/weather/`). The heron, the
notice pin and the flood bell are played by `works` and `board`.
