# hud

The valley day and watch, the weather and the player's wind, top left. The
earth it carries is on the ground module's tool bar.

```ts
import { hud } from '#hud';

modules: [[valleyclock, {}], [tenancy, {}], [hud, {}]]
```

All of it is in the browser: it reads `now()` of the valleyclock module and
`wind()` of the tenancy module, which their servers send twice a second when
they change. On a map without tenancies there is no wind to show.
