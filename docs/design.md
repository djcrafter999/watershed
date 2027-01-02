# Watershed: design

What the game is. Read this before changing the game, and keep it
current: when a rule, map or system changes, change it here in the same
commit. Plans and bugs are issues in this repository, not notes here.

## Pitch

Water runs downhill one tile at a time in the Wend valley, so every
ditch, dam and pond a player digs changes what the neighbour downstream
can grow. Watershed is a terraforming and farming sandbox for 10 to 60
smallholders on one river, on a server that never stops. Every tile has
a height and may hold water. A spade lowers a tile, a barrow of earth
raises one, and the game moves the water every two seconds whether or
not anyone is online. It is for players who like to shape a place over
weeks in short visits, and who enjoy an argument that ends in a signed
sluice schedule. It is fun because the system is readable: nothing is
scripted, and a flood is always something somebody dug.

## Pillars

1. **The valley is one system.** Water is never faked. Every pail comes
   from a spring and leaves by the outfall, by seepage, or stays where
   somebody held it.
2. **Readable at a glance.** A player can see how deep water is, which
   way it runs and how fast, and can find out whose hand dug any tile.
3. **A short visit matters.** Ten minutes is enough to check the fields,
   read what happened while away and cut a useful length of ditch.
4. **Neighbours settle it.** Every remedy for a drowned or parched field
   is a rule players apply themselves. Nothing needs an admin.

## Players and sessions

- **Players per world:** 10 to 60. The valley has 60 tenancies: 40 on
  the river flats and 20 hill crofts.
- **How players relate:** Shared water, separate land. Nobody can dig on
  another player's tenancy, and nobody fights. Everything between the
  tenancies is common land that anyone may shape, and that is where
  co-operation and quarrels happen.
- **First 10 minutes:** A new character arrives at Sallow Mill in the
  middle of the valley. The miller, Barnaby Quern, hands over a spade
  and walks them to the Lesson Ground, a small slope with a beck. They
  cut three tiles of ditch, watch the water arrive tile by tile and fill a
  hollow. Then they are given a hand barrow, raise a bank and hold a
  pond behind it.
- **A typical session:** Log in and read the "While you were away" list
  (the gauge on the low field read flood in the night; the barley
  ripened). Walk the tenancy, harvest, replant. Follow a dry ditch
  upstream to find a new weir, look up whose it is with the survey
  staff, and talk it over or pin a notice at the mill. Spend the rest of
  the day's digging allowance on a ditch round the hill. Log out; the
  water keeps running.
- **Long-term goals:** Self-set. A rice terrace on a hillside, a carp
  pond that survives the summer, a mill on a ditch the player cut, a
  name in the Miller's Ledger (longest ditch, largest pond, most flour
  ground), a valley that gets through the winter floods because its
  tenants built for them.

## Core loop

**Minute to minute.** Look at the ground and the water, decide where the
water should go, dig or tip earth one tile at a time, and watch the
water respond within seconds.

**Session.** Read the away list, tend crops (harvest, replant by
wetness), spend the digging allowance on works, trade earth and harvest
with neighbours, settle or start a water quarrel.

**Long loop.** Over real days the seasons turn. Spring is wet, summer
brings dry spells, autumn rain, winter floods. Works that suit one
season fail in another, so the valley is reshaped all year, and the
tenants learn to share sluice time in summer and flood room in winter.

## Rules

Units used throughout. A **spit** is one spade's depth, the unit of
ground height. A **pail** is the unit of water; 8 pails standing on a
tile are 1 spit deep. A **flow step** is 2 seconds. A **valley hour** is
10 real minutes of server uptime, a **watch** is 6 valley hours (1 real
hour), a **valley day** is 24 valley hours (4 real hours), a **season**
is 7 valley days and a **valley year** is 28 valley days.

Ground

- Every tile has a ground height from 0 to 48 spits. The valley's heights
  as generated are the "original" heights.
- A spade lowers the tile the player stands on or an adjoining tile by 1
  spit and puts 1 earth in the bag. It takes 1.5 seconds (1.0 with the
  ditching spade).
- Tipping earth raises a tile by 1 spit and uses 1 earth. It takes 1.0
  second.
- "Adjoining" is any of the eight tiles round a tile. One piece of work
  goes on at a time, and a player who walks out of reach before it is
  done stops it at no cost.
- A tile cannot go more than 6 spits below or 6 spits above its original
  height, nor below 0 or above 48.
- A player carries at most 2 earth without a barrow, 6 with a hand
  barrow and 10 with a wheelbarrow. This holds in trades too: one that
  would leave either side with more is refused. A barrow with more earth in
  it than its owner could carry without it can be neither dropped nor
  traded away: the earth is tipped out first.
- Earth is never created. It comes only from digging, and stone only
  from the quarry face (2 allowance per stone).
- Each dig or tip costs 1 from the character's digging allowance, called
  **wind**. Wind returns at 1 every 4 real minutes of uptime (60 per
  valley day) and banks up to 180. With no wind, digging and tipping are
  refused.
- A player digs and tips freely on their own tenancy, never on another
  player's tenancy unless that holder has allowed them, and on common
  land only after finishing the miller's second lesson.
- A player allowed on another's tenancy digs and tips there, also from a
  tile beside it.
- On the Lesson Ground anyone may dig and tip, at no cost in wind. It
  is put back to its original heights and water each valley day, when
  nobody stands on it, and also when a character begins lesson one or two
  while nobody stands there.
- The river bed of the Wend (the tiles marked as bed in the original
  valley) cannot be dug or raised. The only things that stand in the bed
  are weirs.
- A character may have at most 400 worked tiles standing on common land
  (tiles whose height differs from the original and that they were the
  last to work). At 400, they can only work tiles that are already
  worked.
- A worked tile that is put back to its original height stops being a
  worked tile at once.
- The survey staff tells any player the height of a tile, its water in
  pails, its flow, and the name of the last character to work it with
  the valley day they did so. The miller's leat is named as such.
- Height never blocks walking, and neither does water.

Water

- Each flow step, every tile holding water compares its surface (height
  times 8, plus pails) with its four neighbours and sends water to the
  lowest one whose surface is lower: half the difference, rounded down,
  at least 1 pail when the difference is 2 or more, at most 16 pails,
  and never more than it holds. Tiles take their turn one after another
  on the water as it stands. A pail that arrived in a step waits for the
  next one, so water travels one tile a step.
- The Wend and its becks have a **current**. A tile of theirs shares
  water with lower neighbours as above, and then sends up to 16 pails more
  to the next tile downstream, also when the water there is just as high.
  Over higher ground it sends only what stands above that ground, so a dam
  across a beck holds the water up until it is overtopped. A beck tile
  that is dug or raised keeps its current.
- Water never moves to a neighbour whose surface is higher, and without a
  current never to one that is equal.
- A tile holds at most 255 pails.
- The total water in the valley changes only by springs, the outfall,
  seepage and drying. A flow step on its own neither creates nor
  destroys a pail.
- The Wend's spring gives 24 pails per flow step and each of the five
  becks gives 4, multiplied by the weather: clear 1, mist 1, drizzle
  1.25, rain 2, downpour 3 (becks 4), dry wind 0.4. Springs give whole
  pails; a fraction is carried to the next step.
- Water reaching the outfall tiles at the east edge, or any edge tile of
  the map, is removed.
- Once a real minute, every tile holding water outside the river bed
  loses 1 pail to seepage. In a dry wind it loses 2.
- A tile's **flow** is the pails that left it in the last flow step,
  from 0 to 16.
- Made ground (a tile raised above its original height) that is not
  turfed or stone-faced loses 1 spit when water has crossed it at a flow
  of 6 or more for 30 flow steps in a row. The earth is lost downstream.
  Water runs in pulses, so for wear the flow is the mean of the last 4
  steps.
- So a downpour takes a bare dam off the upper part of a beck in 3 to 19
  minutes. Near a beck's mouth the flow over a dam is weaker, and one 3
  spits high can stand.
- Turfed made ground wears away only at a flow of 12 or more. Stone-faced
  ground never wears. Original and dug ground never wear.
- A new world opens with the river running, as it stands after a valley
  day of clear weather.
- The state of every tile's water is saved at least once a real minute
  and on a normal stop, and a restart carries on from the saved state.
- Ground, crops and bags are saved together. After a crash of the
  server, up to 10 seconds of digging, tipping, planting and harvesting
  are undone together with the bags, so no earth, seed or harvest is
  lost or doubled.

Wetness and crops

- A tile's wetness is: 5 drowned (8 pails or more standing on it), 4
  flooded (1 to 7 pails), 3 wet (water on an adjoining tile), 2 moist
  (water within 2 tiles), 1 dry (water within 4 tiles), 0 parched.
- While it rains (drizzle, rain or downpour) and for 2 valley hours
  after, wetness 0, 1 and 2 count one higher. In a dry wind, wetness 1,
  2 and 3 count one lower.
- A character plants only seed they have learned: barley, oats and
  turnip from the start, the rest as Progression says.
- A crop is planted from 1 seed on a tile of the planter's own tenancy
  that holds no other crop, built thing or works.
- Each crop has a wetness range (see the content list). Every valley
  hour a crop in range gains 1 growth. A crop exactly 1 outside its
  range gains nothing. A crop 2 or more outside its range gains nothing
  and adds 1 to its wilt count; any hour in range sets the wilt count to
  0.
- A crop with a wilt count of 12 dies, as drowned or parched, and leaves
  nothing.
- A crop is ripe when its growth reaches its growing time. A ripe crop
  stands for 12 valley days and then goes to seed and is lost.
- Harvesting a ripe crop gives its yield and clears the tile, except
  osier, which gives its yield and returns to half growth.
- Watercress also needs running water: it gains growth only where water
  ran over its tile in the last 4 flow steps. A stream comes in pulses,
  and for watercress its tile counts as flooded between them too.
- Hops gain growth only with hop poles on an adjoining tile.
- Ripe barley, oats and rice lose 1 from their yield each valley day to
  rooks, down to a least yield of 1, unless a scarecrow stands within 5
  tiles.
- At launch there are exactly 8 crops.

Works

- Works are the six water structures: sluice, weir, mill wheel, stew
  stake, eel trap and staff gauge. A player places one from its kit on
  their own tenancy or on common land, and takes it up again for the
  kit. Only the owner takes it up.
- A character owns at most 12 works, and the valley holds at most 600.
- A sluice stands on one tile. Closed, it counts as ground 6 spits
  higher than the tile. Open, it does not change the tile. Its owner
  sets it open or closed for each of the four watches of the valley day,
  and it follows that schedule with nobody online.
- A weir stands only on a river bed tile, raises it by 2 spits, and
  always passes at least 2 pails per flow step through its notch when
  the tile upstream holds water. No weir stands within 24 tiles of
  another along the bed.
- A mill wheel turns when the flow through its tile, the mean of the last
  4 flow steps less what ran back again, is 2 or more and the tile it
  empties into is at least 1 spit lower. Its power is flow times the drop
  in spits, up to 48.
- A wheel with a mill house within 12 tiles holds one piece of gear:
  millstones, fulling stocks or a rice huller. It turns one load into
  one product every 4,800 seconds divided by its power, while it turns and
  has loads, with nobody online. Its hopper holds 40 loads and 40
  products, of one kind at a time. A crash of the server can cost a mill up to one valley hour
  of milling time, and never a load or a product.
- A stew stake marks a pond: the still water (flow of 1 or less)
  connected to its tile and at least 16 pails deep. A pond needs 12 such
  tiles to hold fish. Stocked with fry, its carp grow by a tenth each
  valley day, at least 1, up to one carp per deep tile, counting the fish
  of every stake in the same pond. Carp are born and stocked as fry; a
  third of the fry, at least 1, are grown each valley day, and a net
  takes grown carp only. If the pond
  falls below 12 deep tiles the carp die at 1 in 4 per valley hour.
- A heron takes 1 carp per valley day from any stocked pond with a wet
  tile shallower than 16 pails adjoining its deep water, and stands by
  it. The valley has at most 20 herons.
- An eel trap on a tile with a flow of 3 or more catches 1 eel per
  valley day and holds 6.
- A staff gauge has a high mark and a low mark set by its owner. When
  the water on its tile crosses either mark, the owner gets an entry in
  their away list, at most one per mark per valley day.

Tenancies

- A character holds at most one tenancy, taken by claiming an unheld
  plot while standing in it, after the miller's second lesson.
- Buildings from the build window go only on a tenancy its holder may
  build on. A tenancy holds at most 48 built tiles and 24 built
  objects.
- A tenancy whose holder has not entered the world for 120 valley days
  is posted on the board as going fallow, and the holder is told on
  their next login.
- At 180 valley days the tenancy is fallow: its crops are cleared, its
  works on the plot return to kits held for the old holder, and any
  character without a tenancy may take it up. Until someone does, the
  old holder gets it back by standing on it.
- A tenant who takes up a fallow plot digs, plants, places works and
  builds there at once. What is built on it stays, and its builder may
  still remove it.
- Kits that come back bring the gear, loads, products and fish that were
  in the works. What does not fit in the bag waits.
- Time the server is stopped does not count toward any of these.

Neighbours

- A tenant may pin one notice at a time against one worked tile on
  common land. The last character to work that tile is told at once if
  online, and in their away list if not.
- A notice is answered when its maker changes the height of the named
  tile or of any worked tile of theirs within 6 tiles of it, or when
  both players sign it off at the board.
- A notice unanswered after 6 valley days gives the complainant a writ:
  they may restore up to 24 worked tiles within 6 tiles of the named
  tile, last worked by the same character, toward their original
  height, at no cost in wind. The writ lasts 6 valley days. It is for
  common land only, and the earth is real: a bank gives earth, a hole
  takes it.
- A character can be the subject of at most 3 open notices; a fourth is
  refused. A complainant cannot pin a new notice against the same
  character for 12 valley days after a writ ran out.
- A notice is pinned from the survey staff's reading, beside the tile.
  Notices are signed off within 4 tiles of the miller.
- A sluice owner and one other player, standing within 3 tiles of the
  sluice, can sign a sluice agreement. While it stands, the schedule
  changes only when both are within 3 tiles and both confirm. It lapses
  after 28 valley days, or when either party's tenancy goes fallow. A
  sluice under an agreement cannot be taken up.
- There is no combat and no way for one player to harm another's
  character.

Away list

- Every character has a "While you were away" list of at most 40
  entries, oldest dropped first, shown at login and from the N key. It
  records gauge readings, crops ripened or dead, notices and writs,
  agreements signed or lapsed, hopper full or empty, ponds lost, and
  the tenancy going fallow.
- The list of a character who has not been in the world for a valley
  year is dropped, unless they hold a tenancy or left a fallow one nobody
  took up. Closed notices, spent writs and lapsed agreements are dropped
  at once, and the ledger keeps this season's counts and the last
  autumn's tally only.

## Systems

### Ground (game-local module `ground`)

Keeps the height of every tile as the original heightmap plus saved
differences, one 32 by 32 chunk to a record. Each chunk's record is a
saved component on one unseen entity for that chunk, so the engine
saves the ground in the same save as the players' bags: after a crash
the ground and the earth in a barrow always agree. Handles the spade, the barrow, turf and stone facing, the limits
above, and the "last hand" record per worked tile. Worked ground is the
module's own data and never a changed map tile: a tile whose height has
left its original is drawn by the client as dug earth, made earth,
turfed bank or stone face over the map's own ground, and stops being
drawn so when the height returns. This keeps digging out of the map's
saved tiles (see `docs/engine-notes.md`). The client part draws height as shade
and edge lines and the worked ground looks (see UI).

### Water (game-local module `water`)

Keeps pails and flow per tile in memory, saved by chunk to the module's
store on a rolling minute. Runs the flow step over the map in forty equal
shares, one a tick, skipping dry tiles.
Applies springs, the outfall, seepage, wear on made ground, and the
effect of sluices and weirs on height. Reads the weather. Sends each
player the water of the chunks round them: a full picture on arrival and
the changed tiles after each flow step. The client part draws depth,
flow marks and foam.

### Valley clock (game-local module `valleyclock`)

The engine's lighting module is off, so the game keeps its own calendar:
a count of uptime in the store, saved every 10 seconds, giving valley
hour, watch, day, season and year. Everything timed in hours or days
(crops, wind, notices, fallow tenancies, sluice schedules, ponds) reads
this clock and stores its own time left or time stamp. The clock also
rolls the weather each watch from the season's table and sets it through
the weather module, one watch ahead, so the weather glass at the mill
can forecast.

### Crops (game-local module `crops`)

Crops are data by chunk, kept on the same chunk entities as the ground
in a saved component of this module, so a crop and the seed or harvest
in a bag are saved together. They are drawn on the client, and no crop
is an entity of its own. Handles planting, the hourly growth and wilt check,
ripeness, rooks, harvest and the seeds a character has learned.

### People (game-local module `people`)

A player is drawn with one of four looks, chosen by the id of their
character, so a character always looks the same. Whoever works a tile
turns to it and holds the spade until the work is done. Looks change
nothing else.

### Places (game-local module `places`)

The twelve named places are markers on the map with a radius. The HUD
shows a player the name of the place they are at, and other modules can
ask which place a tile belongs to.

### Works (game-local module `works`)

Sluices, weirs, wheels, stew stakes, eel traps and gauges are saved
entities with the module's own saved component, placed and taken up by
the module's own intents. It owns sluice schedules, mill hoppers and
gear, ponds and their carp, eel traps, gauges, and the herons it spawns
by stocked ponds.

### Tenancy (game-local module `tenancy`)

Sits on the building module's plots. Keeps the holder's last visit, the
fallow countdown, the caps on built tiles and objects, wind, and the
rule about who may dig where. Guards the build intents for the caps.

### Mill (game-local module `mill`)

What the people of Sallow Mill do that a dialogue or a shop cannot say on
its own: a new character's first coin, and the seedwife's stall with only
the seeds that character has learned.

### Lessons (game-local module `lessons`)

Puts the Lesson Ground back each day, hands out the spade, the barrow and
the seed, and tells the quests module when the hollow is filled, the pond
is held, and four crops of two kinds grow where they like it.

### Away (game-local module `away`)

Each character's away list: what other modules report about its land and
works, told at once to a player who is there and at the next login to one
who is not. It stands apart from the board because the works report to it
and the board reads the works.

### Board (game-local module `board`)

The notice board at Sallow Mill: notices, writs, sluice agreements, the
Miller's Ledger of records, the valley map and the weather glass, with
the panels that show them.

### Engine modules

Flags, inventory, npc, chat, dialogue, quests, shops, trade, building,
weather, particles and audio do what they do as shipped. Their settings
are in `docs/engine-notes.md`.

## Progression and economy

There are no levels and no experience. A character's progress is what
they own, what they have learned to grow, and what they have built.

- **Coin** is the one currency. Sources: selling harvest to the seedwife
  and flour, meal, linen, hulled rice, carp and eels to the carter.
  Sinks: seed, tools, works kits, mill gear and building materials.
- **Start:** 30 coin, a spade from lesson one, a hand barrow from lesson
  two.
- **Seeds learned:** barley, oats and turnip from the start; osier after
  lesson two; watercress and rice after lesson four; flax after 10
  harvests; hops after 40 harvests. A seed got by trade cannot be planted
  before it is learned.
- **Pacing targets:** a tenancy with a first crop in the ground inside
  the first session; a first sluice by the end of the second real day;
  a working mill in the first real week; a stocked pond that survives a
  summer in the first two weeks.
  Measured with somebody who plays once a real day (`node
  tools/balance.ts`): 200 coin for a wheel kit and millstones by the
  fourth to sixth day, and more than half the wind of the week spent on a
  ditch, its arms and a pond.
- **Value ladder:** raw grain sells low, milled goods sell about double,
  so a mill pays for itself in roughly three valley days of steady
  flow. That makes flow worth arguing over.
- **Records:** the Miller's Ledger lists the longest ditch, the largest
  pond, the most flour ground and the most crops cut this season, by
  character. They are worked out at the turn of each valley day. A ditch
  is dug tiles that touch and were last worked by one character; a pond
  counts its deep still tiles by a stew stake. On the first day of winter
  the board and the valley channel give the valley's harvest tally of the
  autumn.

## Multiplayer

- **Trade:** face to face with the trade module: harvest, seed, earth,
  stone, kits and coin.
- **Chat:** local, valley (in place of the global channel) and whispers.
  One watch ahead the weather glass calls rain, a downpour or a dry wind
  on the valley channel, and the mill's gauge calls a flood when the
  river has stood over its flood mark there for a minute. Chat has no
  history, so downpours, dry winds and floods also go to the away lists
  of tenants who are not there, the last of each kind only.
- **Parties, guilds, PvP, instances:** off. The valley is one shared map
  for everyone.
- **Griefing protections:** tenancies are closed to other diggers; wind
  limits how fast anyone moves earth; the river bed cannot be blocked
  and every weir has a notch; the last hand on every worked tile is
  public; a notice and its writ undo common-land works without an
  admin; new characters cannot dig common land until the second lesson;
  caps on worked tiles and works per character.
- **Logging out:** a character leaves the world. Their crops, works,
  sluice schedules and mills carry on. Things that happen to them are
  queued in the away list.

## Maps

| Map | Floors | What it is | Instance policy | Connects to |
|-----|--------|------------|-----------------|-------------|
| Wend valley | 1 | The whole game: 512 by 384, river from west to east, 60 tenancies, Sallow Mill in the middle | Shared, saves tiles and entities | Nothing |
| Proving slope | 1 | 128 by 128 test slope with one spring; used by scenario tests and the first milestone, not reachable in the launch game | Shared, saves tiles and entities | Nothing |

## Modules

Engine modules on: flags, inventory, npc, chat, dialogue, quests, shops,
trade, building, weather, particles, audio. Off: stats, combat, skills,
pvp, parties, guilds, instances, lighting. Game-local modules: `ground`,
`water`, `survey`, `valleyclock`, `crops`, `people`, `places`, `works`, `tenancy`,
`mill`, `lessons`, `hud`, `away`, `board`, `effects`, `sound`. See `docs/engine-notes.md` for settings.

## UI and controls

Panels are ink on parchment in a dark wooden frame (`modules/ground/paper.ts`).
The engine's own windows (bag, shop, talk) have the same frame and a dark page.

- **Tool bar:** keys 1 to 5 choose spade, barrow, seed, survey staff and
  works kits.
  With a tool chosen, clicking the player's own tile or an adjoining one
  uses it there. F does the same on the tile the player faces, which is
  shaded while a tool is chosen, and R turns the player on the spot. The
  barrow's key pressed again goes from earth to turf and stone, while
  there is some in the bag. A click on somebody to talk to talks,
  whatever tool is chosen. The keys of the windows stand under the tools.
  A touch screen shows three buttons there instead, News, Heights and Map,
  for what only a key opens; each opens and closes it as its key does. The
  seed clicked on a growing crop tells how far it is, and when it is ripe
  or why it is not growing. Planting where the crop does not grow is
  allowed, and the player is told.
- **Windows:** a window that opens takes the focus, Tab goes through its
  buttons, Space or Enter presses them, and Escape closes the window opened
  last.
- **Never by colour alone:** every tint of the survey overlay has a sign of
  its own shape, an ailing crop has a drop (too wet) or a sun (too dry), and
  the map draws free, held and fallow plots differently. Text in windows is
  13 pixels or more, but for the slot names of the equipment window. Names
  and speech on the map are 14 pixels, and rain and water are drawn under
  them.
- **Less motion:** for a player whose system asks for reduced motion, the
  flow marks, the foam, the lesson marks, rain and turning wheels hold
  still, and there are no bursts of clods or spray.
- **Water drawing:** four depth shades (a film under 8 pails and where a
  stream has just run on, shallow to
  15, deep to 31, very deep beyond), moving flow marks that point the
  way the water runs and move faster with flow, and white foam where
  water drops 2 spits or more.
- **Height drawing:** five shades by height band, a dark line on the low
  side of every 1-spit step and a heavier one at steps of 3 or more.
- **Worked ground drawing:** dug ground shows spade cuts in dark earth, made
  ground loose light earth, turf its sods and facing its courses of stone.
  Each has three drawings, mixed over the ground.
- **Sound:** running water within 6 tiles is a trickle under a flow of 3,
  a run up to 8 and a roar above. The spade, the barrow, a sluice and a
  turning wheel are heard near them, rain while it falls. A heron calls
  when it has fished, and the flood bell at Sallow Mill rings for the
  whole valley. One tune plays in dry weather and a slower one in the wet.
- **First ten minutes:** a hint in the top left corner the first time a
  thing matters (the miller, the way to the Lesson Ground, spade, barrow,
  heights, a bank's earth, the way back to the miller, free land, the
  first seed, wetness), each until the character has done it, kept in the
  browser. On a touch screen the hints, the tool bar's line and the refusals
  say what to tap instead of the keys; lesson texts name both. Full hands,
  empty hands and a put-away spade are told each time.
  The hollow and the pond tile have a frame while their lesson
  runs, each tile to dig or tip on an arrow until it is done, and from
  further off a blue arrow by the player points there, and back to the
  miller when the lesson is done.
- **Dialogue:** the number keys pick the numbered answers while a dialogue
  is open.
- **Survey overlay (H):** height numbers on every tile in view, and
  worked tiles tinted by whether they are the player's, another
  character's or under a notice. With a seed chosen, the tiles of the
  player's tenancy are tinted by the crop's wetness instead: green in its
  range, yellow one outside, red further outside. A tick, a dash and a
  cross say the same, a diamond, a square and an exclamation mark say whose
  work it is and what is under a notice, and a key in the top left corner
  names them.
- **Build window (U):** the engine's, for the 24 buildables.
- **Valley map (M):** heights, water, becks, tenancies and places of the
  whole valley, drawn afresh every 10 seconds while it is open, with the
  player's own place in numbers, as news and notices give them. Free plots
  are empty squares, held ones filled, fallow ones crossed, and the player's
  own has a thick yellow edge.
- **Away list (N), board panel** at the mill, **works
  panels** (sluice schedule, mill hopper, pond, gauge marks) by clicking
  a works.
- **HUD:** wind, the valley day and watch, the weather (top left), earth
  carried (on the tool bar), and the glass's forecast.
- Missing from the default UI and built by the game: all of the above
  except the build window, bag, chat, shop, trade, dialogue and quest
  panels.

## Out of scope

- Combat, health, hunger, levels and experience.
- Day and night. The valley is always in daylight so that water stays
  readable.
- Height that blocks walking, swimming, boats and bridges.
- More than 8 crops, livestock, crafting recipes and item wear.
- Guilds or shared tenancies.
- Rain falling tile by tile; rain feeds the springs and wets the soil.
- A second valley or a larger map.
- Touch or gamepad play.

## Open questions

- Are 48 built tiles and 24 built objects enough to make a tenancy feel
  owned? The caps come from what a save cost on v1.2.2 (2,880 built
  tiles and 2,232 saved entities in a full valley). They are the starting values. On v1.3.0 the server
  could take double (96 and 48), with about 500 pieces in view. Raise
  them only after testing how fast a browser draws that many.
- Is a flow step of 2 seconds lively enough to watch and slow enough to
  send? M1 measures both and may move it between 1 and 3 seconds.
- Should a writ cost the works' maker anything beyond the works? At
  launch it does not.
- Should winter slow crop growth? At launch seasons change the weather
  only.
