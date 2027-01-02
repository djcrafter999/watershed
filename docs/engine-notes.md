# Watershed: engine notes

- **Targets:** Flagstone v1.6.0, the exact version every engine package
  is pinned to. Written on v1.2.2; the saving facts
  were brought up to v1.3.0 on 2026-12-24, and every gap and known
  problem was checked on v1.6.0 on 2027-01-02

- **Packet made:** 2026-12-24

The engine facts here were read from the v1.2.2 docs, module READMEs
and source (head `15fd60b`), not run. The flagstone-engine project
answered the round's list of gaps on 2026-12-24 with save times it
measured and tests it ran; those answers are worked in below. Checked
again on 2026-12-25: no engine module's code changed in v1.3.0, and the
engine issues named below are still open. Where the
game leans on something unmeasured, a milestone proves it.

## Modules

| Module | On? | Config that matters (in words) | Why |
|--------|-----|--------------------------------|-----|
| flags | on | defaults | Lessons, seeds learned, wind, counts |
| inventory | on | 20 bag slots; currency as a counter named coin; ground items decay at the default 2 minutes | Tools, earth, seed, harvest, kits |
| npc | on | no factions hostile; three standing NPCs, duck spawner, herons spawned by the works module | Miller, seedwife, carter, wildlife |
| chat | on | global channel off, "valley" channel of module `board`; default flood limits | Talk, warnings |
| dialogue | on | defaults | Lessons and opinions |
| quests | on | defaults | The five lessons |
| shops | on | buy-back on for the seedwife and carter; no limited stock (it would reset on restart) | Seed, tools, kits |
| trade | on | defaults (3 tiles) | Harvest, earth, kits, coin |
| building | on | plots required; range 4; full refund; one plot per character; guild plots unused | Tenancies and the 24 buildables |
| weather | on | fade 3 seconds; both maps' weather property set to always clear, and the valley clock sets the kind each watch | Rain feeds the springs |
| particles | on | defaults | Spill, splash, clods |
| audio | on | defaults | Water loops, tools, music |
| stats, combat, skills, pvp, parties, guilds, instances | off | | No fighting, no levels, one shared map |
| lighting | off | | Water must be readable at all hours; the game keeps its own clock |

List modules one by one; do not start from `kit-rpg`, which would bring
in seven modules this game turns off.

## Game-local modules

| Id | What it does | Depends on | Milestone |
|----|--------------|------------|-----------|
| `ground` | Height per tile as original plus saved differences by chunk; spade, barrow, turf, stone; worked tiles; last hand; client height shading and the tool bar | inventory, valleyclock | M1 |
| `survey` | The survey staff's reading; the overlay of heights and whose worked ground it is | inventory, ground, water, valleyclock | M2 |
| `water` | Pails and flow per tile; the flow step; springs, outfall, seepage, wear; saving by chunk; sending chunks to players; client water drawing | ground, valleyclock | M1 |
| `crops` | Crops as data by chunk; growth by wetness; harvest; client crop drawing | ground, water, inventory, flags | M1 (two crops), M3 |
| `valleyclock` | The saved calendar; weather by season; the weather glass | weather, chat | M2 |
| `places` | The named places as map markers; tells each player which one they are at; the place's name on the HUD | none | M2 |
| `tenancy` | Visits, fallow countdown, build caps, wind, who may dig where | building, flags, ground | M3 |
| `mill` | First coin, the seedwife's stall by what is learned | flags, inventory, dialogue, shops, ground | M3 |
| `lessons` | The miller's lessons and the Lesson Ground's reset | quests, dialogue, ground, water, crops, tenancy | M3 |
| `hud` | Day, watch, weather and wind on the screen | valleyclock, tenancy | M3 |
| `works` | Sluices, weirs, wheels and mills, ponds, eel traps, gauges, herons | ground, water, crops, inventory, flags, npc, building, valleyclock, tenancy, places, away | M4 |
| `away` | Each character's "While you were away" list | ground, valleyclock | M4 |
| `board` | Notices, writs, agreements, ledger, valley map | flags, npc, dialogue, quests, and the game's own up to `works` | M5 |

## Hooks and scripts

- **No tile changes.** No game-local module changes a map tile. Heights,
  worked ground, water and crops are the game's own data, drawn on the
  client. The only changed tiles on a map are the building module's.
- **Map properties claimed.** One map property naming the original
  heightmap file. River bed, springs and the outfall are marked in that
  file's data, not by tile properties.
- **Content types.** Crops, works, mill gear and season tables are
  game-local content types. The original heightmap is a server-side file
  beside the map; clients get heights by chunk from the ground module.
- **Intent guard.** The tenancy module refuses the building module's
  place intent past 48 built tiles and 24 built objects per tenancy, with
  `ctx.guard(PlaceIntent, check)`. A guard that names its intent gets the
  data already checked. The ground and works modules do the same for what
  they refuse. No guard may throw: the engine would refuse the
  intent with `guard_failed`. A guard covers what players
  send, not a module's own calls.
- **Saved entities.** Works are entities with a saved component of the
  works module, on a map that saves entities. A saved component is
  written together with characters and tiles in one save, so the mill
  hopper lives there: after a crash the bag and the hopper both go back
  to the same save, and nothing is doubled. No module asks the engine
  for a save of its own, because none is needed. The works module changes saved components
  seldom and together: mills settle their progress once a valley hour
  and on a normal stop, sluices change at the watch, ponds and traps at
  the hour or the day.
- **Weather.** Both maps' weather is the fixed kind clear, so a kind
  set by the valley clock holds until the server restarts. The clock
  keeps the current kind and the forecast in the store and sets the
  weather again on its first run after a restart.
- **Chunk entities.** Height differences, worked ground looks, last
  hands and crops are kept in saved components (saved, not sent to
  clients) on one entity per 32 by 32 chunk, 192 on the valley. Each
  entity has a position and no sprite, and stands on the valley's north
  edge row, outside every plot, where nobody builds. The engine team's
  crash test showed why: a record in the module store is written at
  once, so after a crash the ground stayed dug while the bag went back
  to the last save, and what the dig gave was lost (and a tip would
  have doubled its earth). A saved component is written in the same
  save as the bags, so they always agree. The whole value is replaced
  on each change, and is packed text with only worked and planted tiles
  listed, to keep it small. The entities are restored after module
  setup, so the modules read them in their systems' first run.
- **Store.** Water is kept in store records of one chunk each, because
  it touches no bag and may be a minute old after a crash. The valley
  clock, the forecast, notices, agreements, the ledger and away lists
  are in the store too; none of them gives or takes an item. The
  records of visits and fallow plots are in `ctx.savedStore`, because they
  must agree with the building module's claims, which v1.4.0 saves there. Read from the engine source: each store write is one
  database statement run at once, outside the map save, with the whole
  record turned to text each time; a read parses the record again, and
  nothing is cached. So the modules hold their data in memory, read the
  store only at boot, and write a chunk's water at most once a minute.
  Store writes do not make a map count as changed.
- **Timers.** Nothing uses a bare scheduled callback for longer than a
  flow step. Every hour-or-longer process stores a valley clock reading
  or a time left, and is set going again at boot.
- **Players coming and going.** On enter: record the visit, show the
  away list, send chunks. On arrive: send the chunks round the player.
- **Client.** One effect layer in the world slot per drawing job (height
  shade, water, crops, survey digits), HUD widgets, panels, key
  bindings, tile click handling for the tool bar.
- **Admin commands relied on.** The game's own (clock, water totals,
  fallow list).
- **No formula hooks** are replaced; there is no damage or XP.

## What v1.3.0 changed about saving

This packet was written on v1.2.2. Engine v1.3.0 (2026-12-24) changed
what a save costs. Taken from its release notes, its source and its
`docs/performance.md`:

- **A save writes only the tiles and saved entities that changed since
  the last one,** not everything the map holds. The same goes for the
  saves at a logout, after a finished trade and on request.
- What counts is how much changes within one save interval (10 seconds
  by default), over all maps together: about 1.5 ms per 1,000 tiles.

  | Already saved | Changed since the last save | v1.2.2 | v1.3.0 |
  |---------------|-----------------------------|--------|--------|
  | 10,000 tiles | 1 tile | 23.6 ms | under 0.1 ms |
  | 5,000 entities | 1 entity | 15.7 ms | under 0.1 ms |
  | 20 maps of 10,000 tiles | 1 tile on every map | 521 ms | 0.2 ms |
  | Nothing | 1,000 tiles | 1.5 ms | 1.3 ms |
  | Nothing | 10,000 tiles | 16.6 ms | 14.5 ms |

- So the old advice, to keep all changed tiles and saved entities under
  10,000 in total, belongs to v1.2.2 and earlier. **The engine team's
  advice for v1.3.0 is: between two saves, change at most 10,000 tiles
  or 2,000 saved entities,** or a mix in proportion, over all maps
  together. They measured 15 ms (27 at worst) for 10,000 tiles, 5 to 8
  ms (13) for 1,000 entities and 36 to 41 ms (47) for 5,000. Something
  that changes many times between two saves counts once.
- Spread a larger change out: at most 1,000 tiles a tick and 10,000 a
  save interval. Changing 30,000 tiles in one tick stalls the game for
  about 0.15 seconds.
- Other things now set the size of a world. Everything stored: tested up
  to 30,000 built pieces and 100,000 tiles, each 1,000 pieces adding
  about 20 ms to a start. Pieces in view: with 30 players seeing the
  same ones, a tick took 2 ms with 500 and 5 ms with 1,000. How fast a
  browser draws them has not been measured.
- An item on the ground counts down once a second, so it is written in
  every save until it is gone.
- **Not changed:** the engine modules' own code; the building module
  still places only on maps that save tiles; saved entities are still
  restored after a module's setup; `instance reset` still clears a map
  without telling the game; the module store still writes at once.
- The engine team's figures are from the published v1.3.0 on one cloud
  machine, on 200 by 200 maps with one tile layer. Other servers will
  differ, so the measurement in the first milestone stays.
- v1.3.0 also fixes long walks that stopped for good at the first thing
  in the way (v1.2.2 only) and changes lost on a private map entered
  again before its last save was written. **Start on v1.3.0 or later.**

**For this game.** The caps of 48 built tiles and 24 built objects a tenancy
were set by the cost of a save on v1.2.2. **They stay as the starting
values.** On v1.3.0 the server could safely take double, 96 tiles and 48
objects. With 30 players watching the same pieces a tick took 2 ms with
500 in view and 5 ms with 1,000, so keep it to about 500. Raise the caps
only after testing how fast a browser draws that many, which nobody has
measured. Water here changes no map tile, so it adds nothing to the
limit. Worked ground stays off the map tiles too: the plan is kept as it
is.

## Performance budget


| Thing | Budget | Against |
|-------|--------|---------|
| Players | 60 | 100 measured |
| NPCs | 3 standing, 6 ducks, up to 20 herons | 1,000 measured |
| Flow step | Up to 196,608 tiles per 2 seconds, about 4,900 per tick at worst; target under 3 ms a tick at the 99th percentile on 2 cores | 50 ms tick, of which 10 to 12 ms is used at 100 players |
| Changed tiles, all maps together | At most 2,880, all built tiles on the valley (60 tenancies of 48). Digging changes none. The valley is the only map that changes; the proving slope is for tests and has no players | Engine team's measure: on v1.2.2, 2.6 ms a save at 1,000, 29 ms at 10,000, 97 ms at 30,000; on v1.3.0 only tiles changed since the last save count, about 1.5 ms per 1,000 |
| Saved entities, all maps together | At most 2,232: 600 works, 1,440 built objects (60 tenancies of 24) and 192 chunk entities, plus ground items | Engine team's measure: 19 ms a save at 5,000 small entities; 6 ms, 12 at most, for 184,000 tiles held on about 180 chunk entities; about 4 ms per 1,000 other entities. On v1.3.0 only for those that changed |
| Changed tiles plus saved entities | At most 5,112 | Engine team's advice for v1.2.2: well under 10,000 over all maps that can change in one save interval. It no longer applies on v1.3.0 |
| One save | Under 30 ms at the caps, if everything had to be written, as on v1.2.2; v1.3.0 writes only the changes, so expect much less. By the figures above about 8 ms for built tiles, 8 ms for works and built objects, and 6 to 12 ms for the chunk entities. It can fall on any tick: every 10 seconds while the valley has changed, which with anyone digging is always, and at each logout and finished trade. So the worst tick is the engine's 12 ms, the flow step's 3 ms and a 30 ms save together, 45 ms | 50 ms tick |
| Game's own traffic | Under 4 KB a second per player on average, on top of the engine's 11.5 | 1.4 KB measured by the river |
| Drawn items a frame | About 1,700 (a 40 by 24 view: shade, worked ground, water, flow marks, crops) | See below |
| Store writes | About 200 water records a minute and a few a second from the board and the clock | A throwaway timing outside the engine, in the same database mode, gave 15 to 40 microseconds for a 4 to 7 KB record and a rare pause of up to 8 ms; the engine team measured 0.02 ms a change with a key per chunk |

### Measured in milestone 1

On 2026-12-25, engine v1.3.0, Node 24.24, two cores of a 2.3 GHz cloud
Xeon, with `taskset -c 0,1 node tools/load.ts`. The map is a crude 512 by
384 valley with 19,851 wet tiles, the river running, and 60 players on
the bank who dig or tip every 2 seconds. "Full" is 2,880 built tiles,
1,440 built objects, 600 stand-in works and all 192 chunk entities.

| What | Target | Every tile worked and planted | A quarter of them |
|------|--------|------|------|
| Flow step, added to the 99th percentile tick | under 3 ms | 0.14 ms (1.31 against 1.17), on the valley with nothing built | |
| Save after one change | under 30 ms | under 0.2 ms | under 0.2 ms |
| Save after 300 digs over the whole valley | under 30 ms | 11 ms typical, 43 at worst of 40 | 3 ms, 10 at worst |
| Save with all 192 chunk entities changed | under 30 ms | 8 ms typical, 59 at worst of 40 | 3 ms, 10 at worst |
| Slowest tick with a save, a flow step and 60 players | under 45 ms | 14 to 22 ms over four runs | 7 ms |
| Boot, with the first tick | | 140 to 190 ms | about 100 ms |
| Game's own traffic to a player by the river | under 4 KB a second | 1.4 KB | 1.5 KB |

- **The build caps stay.** The saves over 30 ms came only when every one
  of the 196,608 tiles was worked and planted, which no number of players
  reaches, and in a run of saves back to back. They come from the chunk
  text, so fewer built things would not help.
- **Traffic grows with moving water.** Each changed tile is 5 bytes. In
  the first 40 seconds after the river was filled about 660 tiles a step
  changed near one player, 1.6 KB a second. 4 KB a second is about 1,600
  tiles a step. If a flood reaches that, send only the changes that alter
  what is drawn.
- **Frame time is only half proven.** With the screen full of river, 1280
  by 768 in Chromium on the same machine without a graphics card, scripts
  took 2.4 ms a frame, and 3.0 with a flow mark on every tile. Painting in
  software took the rest: 33 ms a frame, against 17 on the dry slope. The
  drawing lists of a 40 by 24 view (about 3,000 items) take under 0.2 ms.
  60 frames a second on a laptop still needs a laptop (issue #9).
  With the final water of M6 (sprites for marks, foam and edges) the
  game's own part is 0.2 ms a frame for a full view, and 1.3 ms more once
  every flow step.

### Measured in milestone 7

On 2026-12-25, engine v1.3.0, Node 24.24, the finished valley, 60 scripted
tenants (`tools/tenants.ts`) over real WebSockets for 10 minutes with `node
tools/sixty.ts`. The server had two cores of a 2.3 GHz cloud Xeon to
itself, the players the other two. They came all at once with a full bank
of wind, walked, dug ditches, sowed, traded at the mill and spoiled each
other's ditches: 2,295 visits, nobody dropped, no unexpected refusal.

| What | Target | Measured |
|------|--------|----------|
| 99th percentile tick | under 40 ms | 17.7 ms (middle 2.8, 95th 13.7) |
| Slowest of 12,000 ticks | 50 ms | 33.4 ms, a tick with a save |
| A tick with a save | under 45 ms | 17.8 ms typical, 33.0 at worst of 63 |
| All traffic to a player | 15.5 KB a second (engine 11.5, game 4) | 4.1 KB typical, 5.2 at most |
| Memory | | 359 MB |

**184 valley days**, a month of real time, with `node --expose-gc
tools/soak.ts`: 14 scripted tenants who came every valley day, a new guest
each day, a restart every 30 days.

| What | Target | Measured |
|------|--------|----------|
| Built tiles | under 2,880 | 0: these tenants lay none |
| Saved entities | under 2,300 | 212 |
| Worked tiles | | 819 |
| A save | under 30 ms | 0.4 ms at the 99th percentile, 5.0 at worst |
| Boot, with the first tick | under 60 s | 58 to 143 ms |
| Memory after a restart | steady | heap 41 MB on day 30, 44 from day 120 on |
| Database | written down | 0.9 MB on day 184 |
| Water, least and most | | summer 7,204 to 49,118 pails; the other seasons 15,320 to 65,382 |
| Pails lost or made by rounding | none | none |
| Records of the module store | steady | 141 to 143 at every restart, and one more for each guest there ever was |

- **14 tenants do not fill the valley.** `tools/load.ts` does. Run again on
  the finished modules with everything built and a quarter of all tiles
  worked: a save after 300 digs 4.0 ms typical, 10.9 at worst of 40; the
  slowest tick with a save 14.7 ms; boot about 0.2 s. With every tile worked,
  which nobody reaches, a save took 80 ms at worst.
- **One record for each character stays:** its name, by which work on the
  ground finds its owner. The lists of what happened while away do go.
- **The tenancy left on day 0** was fallow on day 180, and somebody else
  took it up on day 181.
- **Three walkers stood still** for a whole visit on day 57 (an earlier issue, fixed in engine 1.4.0).
- **No grinding in it.** No mill house could stand near enough to a beck at
  the time. A shorter run after that changed, 12 valley days from the first
  of spring with three scripted millers and three farmers who all began with
  430 coin and play every valley day: the mills on Alder Beck and Stony Beck ran at
  a flow of 3 to 8, ground up to 40 barley a day, the most a hopper holds,
  and stood still for a day of a dry summer. Grain was short more often than
  water. The third, on Lady Beck, stopped for days at a time at a flow under
  2, and ground 30 in all. Wheel, stones and house cost 288 coin and a load
  earns 3 more than the barley would, so 96 loads pay for them: the best
  miller had ground 101 on day 12.
- **Sixty players on the valley of day 184**, 10 minutes as above, with the
  crofts by the becks and `viewRadius` 24: 99th percentile tick 23.0 ms,
  slowest 32.8, a tick with a save 21.9 typical and 29.2 at worst of 60;
  3.6 KB a second to a player, 4.2 at most; 339 MB; nobody dropped. They dug
  3,865 tiles and sowed 1,922. About a dozen of them only walked, because
  their plots belonged to the 14 tenants of the long run.

### A river needs a slope

Water moves only when a neighbour's surface is at least 2 pails lower, so
a stream settles at a fall of about 1 pail a tile. The planned bed of the
Wend falls 36 spits, 288 pails, over 512 tiles: too little. Tried on the
crude valley with a bed 3 wide, all springs running, from dry:

| After | Wet tiles | In a step | Out a step |
|-------|-----------|-----------|------------|
| 10 minutes | 1,110 | 44 | 0 |
| 50 minutes | 4,108 | 44 | 10 |
| 8 hours | 18,694 | 44 | 24 |

The river backs up and spreads over the valley floor. So the Wend and its
becks have a current (design.md, Water) and the bed is 5 tiles wide. On the
generated valley (`tools/wend.ts`), from dry in clear weather:

| After | Wet tiles | In a step | Out a step |
|-------|-----------|-----------|------------|
| 7.7 minutes | | 44 | first water at the Outfall |
| 45 minutes | 3,222 | 44 | 44 |

That was before seepage. With it a beck three tiles wide drank all of its 4
pails, so the becks are one tile wide and 84 long. In clear weather the
river then reaches the Outfall after 7 minutes, and 30 of the 44 pails a
step leave there while 14 seep away. A downpour of a whole watch puts
about 2,000 tiles of bank under water and no plot; in a dry wind the becks
run nearly dry.

## Engine gaps

Engine bugs and missing features are reported with the plugin's
engine-bug-report skill, which sends them as a message to the
flagstone-engine project. An engine bug is written down here and not worked
around. A stand-in for a missing feature is marked `ENGINE-GAP` in the code
and has an open issue here. Nothing here is a patch to the engine, and the
game does not wait on any of them. The round's list went to
flagstone-engine on 2026-12-24 and its answers are recorded under each
gap. Nothing the engine team might build is planned or dated, so the
game counts on none of it.

### One change rewrote all of a map's saved tiles and entities (closed in v1.3.0)

- **Needed for:** a valley that is dug for months (M1, M7).
- **Engine's answer:** missing on v1.2.2. **v1.3.0 writes only what
  changed** ("What v1.3.0 changed about saving"). On v1.2.2, measured
  for one save after one change: 1,000 changed tiles 2.6 ms, 10,000 29 ms, 30,000 97 ms,
  5,000 entities 19 ms, on one cloud machine. There every
  map changed since the last save was written whole in one tick, so the
  advice was to keep changed tiles plus saved entities, over all maps
  together, well under 10,000.
- **Workaround in the game:** digging changes no map tile. Heights,
  worked ground and crops are the game's own data on 192 chunk
  entities, water is in the module store, and all are drawn on the
  client. Saved with the map are the building module's tiles and
  objects, the works and the chunk entities: at most 2,880 tiles and
  2,232 entities, 5,112 in all, on the one map that changes. The
  pattern is public but not documented or tested by the engine, so the
  engine version is pinned and a restart test guards it. No module asks for a save of its own. M1 measures
  the save at those caps.
- **Message draft:** none to send; already answered.

### No module data that travels with map chunks

- **Needed for:** height, worked ground, water and crops per tile
  reaching each player (M1).
- **Engine's answer:** missing, and probably won't be built. Suggested:
  a synced component on an entity at the tile, or tiles whose tileset
  gives them a property. Neither fits data on all 196,608 tiles that
  changes every flow step, and the second would put digging back on the
  map's save.
- **Workaround in the game:** the ground, water and crops modules work
  out which chunks are near each player once a second and send them
  with the module event call. M1 measures the traffic.
- **Message draft:** none to send; already answered.

### Effect draw lists have no text, and no figures for large lists

- **Needed for:** the survey overlay's height numbers; about 1,700 drawn
  items a frame with worked ground looks (M1, M2).
- **Engine's answer:** text is missing; there is floating text and an
  entity's name label, which do not suit a number on every tile.
- **Workaround in the game:** digits come from a small sprite sheet; M1
  measures frame time and falls back to merging runs of tiles into
  larger rectangles.
- **Message draft:** none to send; already answered.

### A module cannot free a building plot (closed in v1.4.0)

- **Needed for:** fallow tenancies (M5).
- **Engine's answer:** confirmed. A module can ask who owns a plot. Only
  the admin unclaim command frees an offline owner's plot, and a module
  cannot call it. Handing a plot over does not exist.
- **v1.4.0** has `freePlot` and `givePlot`, which work while the holder is
  away. The tenancy module frees a plot that goes fallow and gives it to
  who takes it up, and the stand-in is gone.

### Nothing saved keeps time

- **Needed for:** crops, schedules, notices, fallow countdown (M2 on).
- **Engine's answer:** confirmed missing. The scheduler is not saved and
  the tick count restarts at 0. Save the time left in the store and
  start again from it. Time while the server is down does not count.
- **Workaround in the game:** the valley clock module, saved every 10
  seconds; every long process stores a reading or time left.
- **Message draft:** none to send; already answered.

### No feed for a returning player, and no chat history

- **Needed for:** the away list (M5).
- **Engine's answer:** confirmed missing. Keep lines in the store and
  send them when the player enters.
- **Workaround in the game:** the board module's queue per character,
  shown in its own panel at login.
- **Message draft:** none to send; already answered.

### World effects are drawn over people

- **Needed for:** worked ground, water and crops, which are effects
  because they change no map tile (M1).
- **Engine's answer:** not asked yet, and the same on v1.6.0. Read in the v1.3.0 renderer: the
  `world` slot is drawn after a floor's sprites, and no slot lies between
  its ground tiles and its sprites.
- **Stand-in in the game:** the ground module's browser part finds the
  tiles people stand on, and ground and water are drawn thinner there
  (`ENGINE-GAP` in `modules/ground/client.ts`, issue #7).
- **Message draft:** "client: an effect slot under sprites". A world
  effect layer that draws between a floor's ground tiles and its sprites.

### Modules are not told that the server stops

- **Needed for:** saving the last minute of water on a normal stop (M1).
- **Engine's answer:** not asked yet, and the same on v1.6.0. Read in the v1.3.0 server: `close`
  saves, then drops the players; the only module hook that runs is
  `onPlayerLeave`.
- **Stand-in in the game:** the water module writes everything unsaved
  when the last player leaves, which a stop with players online causes.
  With nobody online a stop can lose up to a minute of flow
  (`ENGINE-GAP` in `modules/water/server.ts`, issue #8).
- **Message draft:** "server: a module hook before the server stops". One
  that runs before the last save would let modules write what they hold.

### No sound loop that follows an entity

- **Needed for:** the turning wheel's sound (M6).
- **Engine's answer:** unconfirmed: not asked yet, and the same on v1.6.0. Read in the v1.3.0
  audio source: named loops exist in the browser, but they have no
  position. One-shot sounds do.
- **Stand-in in the game:** the sound module's browser part plays a
  short positional sound again and again at the two nearest turning
  wheels (`ENGINE-GAP` in `modules/sound/client.ts`, issue 12). The water and rain loops need no position.
- **Message draft:** "audio: a positional loop attached to an entity". A
  loop that follows an entity, with a range, would cover mill wheels,
  rivers and vehicles. Night Mail wants it too.

### Built objects hold nothing (closed in v1.4.0)

- **Needed for:** mill hoppers (M4); seed bins and granaries are for
  show.
- **Engine's answer:** confirmed missing. A game module keeps items in
  its own saved component on the entity and writes the item moves and
  the panel itself.
- **In the game:** the hopper is data on the wheel's saved
  component with its own panel, written by the engine's ordinary save
  together with the bags. v1.4.0 has containers, and the hopper stays as it
  is: it counts loads and turns them into products, which is no bag of items.

### No placeholders in dialogue text

- **Needed for:** the miller quoting the river or the glass.
- **Engine's answer:** confirmed; only the player's and the speaker's
  names are filled in.
- **Workaround in the game:** live figures are on the board panel and
  the valley channel; the miller's opinions are fixed nodes chosen by
  flags.
- **Message draft:** none; the engine team knows of it.

### `flagstone capture` cannot press a panel button

- **Needed for:** recorded play of sluice schedules and the board (M6).
- **Engine's answer:** confirmed. A capture can read a panel's text. A
  bot in the capture can send the same intents, as another player and
  without the panel.
- **Workaround in the game:** a bot in the capture owns the sluice and
  sends its schedule intent, or the schedule opens it.
- **Message draft:** none; the engine team knows of it.

### No figures for large maps or thousands of objects

- **Needed for:** launch (M7).
- **Engine's answer:** a one-hour soak test exists (30 players on a
  small map, no memory growth), and a scenario test can advance the
  world by any length of game time. Figures for large changed maps and
  thousands of objects are missing, apart from the save times above.
- **Workaround in the game:** M7 runs a 30-day soak by advancing the
  world in scenario time and records save time, boot time, database
  size and memory.
- **Message draft:** none to send; already answered.

## Engine changes since the packet

The packet was brought up to v1.3.0, on which the game started. The one gap
v1.3.0 closed, the cost of a save, is marked closed above.

### v1.4.0 (upgraded 2026-12-27)

All 214 tests pass before and after. A save made on 1.3.0 loads with nothing
lost, and the database needs no migration.

What matters here:

- **Walkers in a crowd no longer wait for each other for good** (an earlier issue).
  `tests/engine.test.ts` fails on 1.3.0 and passes on 1.4.0.
- **A module can free a plot, hand it over and ask who may build**
  (`freePlot`, `givePlot`, `mayBuild` of the building module). The stand-ins of
  earlier issues are gone.
- **`ctx.guard(PlaceIntent, check)` gets the intent's checked data.** The guards of
  `tenancy`, `ground` and `works` are of that kind now.
  A guard that throws now refuses its intent with `guard_failed`.
- **A double click no longer answers the next question of a dialogue.** The
  engine's own dialogue window sends the `turn` it got. The game has no
  dialogue window of its own; one would have to send it too.
- **`ctx.savedStore`** is written in one transaction with bags and maps. The
  game's records of fallow plots are in it, to agree with the claims. Its
  other store records touch no bag and stay in `ctx.store`.
- **The records of built tiles are written with the tiles,** so a crash
  no longer leaves a built tile that nobody can remove.
- **`MALLOC_MMAP_THRESHOLD_`** is set in `Dockerfile` and
  `deploy/watershed.service`, as the release asks of existing games.

Looked at, and it changes nothing here: containers (the mill hopper counts
loads and turns them into products, so it stays on the wheel's own saved
component), `inventory.slots` and `replace`, `ctx.character`, the npc module's
`respawn`, `corpseMs` and level, combat's `respawn.resources`, command aliases,
`instance` for a sound at a point (there is one shared valley), and `saveNow`
in `setup`.

The code of the chat, client, particles, ui, weather and renderer packages
is the same as in 1.3.0, so the problems in them below are still open.

### v1.6.0 (upgraded 2027-01-02, from 1.4.0)

1.5.0 was tried first and never merged: its windows covered our tool bar,
because the engine passed over a HUD element with a class of its own. 1.6.0
fixes that.

223 tests pass on 1.4.0. The two in `tests/window-keys.test.ts` tested
stand-ins that are gone, so 221 are left. A save made on 1.4.0 loads with nothing
lost. **The server changes the database at its first start** (character IDs are
never used again), and 1.4.0 then refuses it: back up first, as "Update" in
`docs/operations.md` says.

What matters here:

- **Windows know the keyboard** (issues 17 and 18). One that opens takes the
  focus and keeps it when it is drawn again, Escape closes the one opened last, and Enter presses the
  button with the focus. `modules/ground/keys.ts` is gone.
- **The number keys answer in a dialogue** and choose no tool meanwhile. The mill
  module's own code for that is gone, and so is `keysFirst` of the tool bar.
- **Windows end above the tool bar and scroll** (issue 14), so most of our stand-in
  `FIT` is gone. What is left of it keeps the bag in sight (issue 23).
- **Effect layers draw by `order`** (issue 11). The tints of the survey overlay
  had order 50 and lay under the crops only because of the old bug. They have a
  layer of their own now, under the crops, so the signs of ailing crops stay in
  sight. Worked ground is drawn from its sheet of looks since then.
- **Less motion holds everything still** (issue 21): rain, spray and turning
  wheels too. None of our particles is `essential`, because the ground, the water and
  the gate show what happened.
- **A phone shows the page at its real width,** with a row of window buttons. At
  390 pixels the board ran off both sides and the tool bar off one. Rows of buttons
  wrap there now (`modules/ground/paper.ts`). The map (M), the news (N) and the
  heights (H) are not in that row: a button there opens one whole window and is
  named by its title, while the map is a tab, the heights are no window and the news is
  titled "While you were away". Their buttons are on the tool bar
  (`button` in `modules/ground/tools.ts`). The map and the news end above them
  (`modules/ground/paper.ts`), as a window in the middle of a short page would cover them.
- **The engine writes its text sizes another way,** `calc(10px * ...)`. The
  rules of `paper.ts` that make small text larger look for that now. Without it the
  counts in the bag were 10 pixels high again.
- **The page and the login say "Watershed"** (issue 15), and the dead "Global"
  chat tab is gone (issue 10).
- **A positional sound out of view is silent.** The longest range here is 14
  tiles and the view reaches 24, so nothing that should be heard is lost.

Looked at, and it changes nothing here: health, mana and levels (no stats module),
TW1080 (nothing is warned about), NPCs on narrow bridges (none patrol), `minTiles`, `uiTextScale`,
parties and guilds, `teleport` that can fail now, the restore steps (`docs/operations.md`
already moves the `-wal` and `-shm` files away), private map copies, and
`--tw-ui-accent` and `--tw-ui-danger` (not used).

## Where the plan does not fit the engine

Found at the kickoff by reading the installed 1.3.0 packages, not by
running them. Each is for the issue named to settle; the other docs still
say what the packet said.

- **Command names (M2, M5).** A module's commands must start with its own
  id, or the server refuses to start. `watershed:clock`,
  `watershed:water`, `watershed:fallow` and the player command "glass"
  cannot have those names. Names such as `valleyclock:clock`,
  `water:totals`, `tenancy:fallow` and `board:glass` can.
- **The L key (M2).** Settled: the quests module opens its quest log with L
  and its key cannot be set, so the survey overlay has H (heights). The engine also takes C, G, I, K,
  O, P and U, some only with modules this game turns off.
- **A module's `log` (M2).** In the browser it writes to the console, which
  no player sees. The game's own messages go over the tool bar instead
  (`tools.say` of the ground module).
- **Seeds shown only when learned (M3).** Settled: a shop's stock has no
  condition, and every player sees the same list, so there are nine seed
  shops, one for each way the seeds can be learned. The seedwife's
  dialogue runs `mill:seeds`, which opens the right one.
- **The "valley" channel (M5).** The chat module's config turns the
  global channel on or off but does not rename it. A game module can turn
  it off and add its own "valley" channel with the chat module's
  `channel` call, on the server and in the browser. Settled: module
  `board` does so.
- **The building package (M1).** Settled: `@flagstone-engine/building` is
  in `package.json` at the same version, and `kit-rpg` and the packages of
  the modules that are off are gone from it. `stats` stays in
  `node_modules` because engine packages depend on it, but it is not on.

## Known engine problems

The kickoff started on engine 1.3.0. Read this list before an engine
upgrade, and check each entry against the new version. An entry gives the
problem, the stand-in and where it is in the code, when to remove it, and
its issue here (label `engine`).

All of these were checked on 1.6.0 on 2027-01-02 and are still there.

- **A long window hides the bag below it (issue 23).** A window at the top right
  ends above the HUD, but not above an open window at the bottom right.
  Stand-in: `ABOVE_BAG` in `modules/ground/paper.ts`. Remove it when the engine
  keeps the two apart.
- **The bag needs a mouse (issue 19).** Moving, dropping, using and offering
  an item take dragging or a double click. No stand-in.
- **The build window's ghost is only green or red (issue 20).** No stand-in.
  The other half of that issue, small names and speech on the map, is settled
  with `mapText` in `flagstone.config.ts`.
- **A speech line lies over its speaker's own name (issue 26).** Both start just above the
  head. No stand-in.
- **The status line and the chat line name keys on touch screens (issue 31).**
  "WASD or arrows to walk" and "Press Enter to chat" are fixed texts of the
  engine. No stand-in; our own texts say what to tap (`modules/ground/touch.ts`).
- **A click on somebody's head misses them (issue 16).** People are half a
  tile taller than their tile, and only a click on that tile counts. No
  workaround; nothing waits on it.
