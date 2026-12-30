# Watershed: content list

Every id is `watershed:<name>`. The Milestone column says which
milestone adds the row.

## Maps

| Id | Name | Size (tiles) | Floors | Contents | Milestone |
|----|------|--------------|--------|----------|-----------|
| `watershed:proving_slope` | Proving slope | 128 x 128 | 1 | One even slope from 24 spits (north) to 4 (south), one spring of 8 pails per flow step at the top, an outfall along the south edge, one 16 x 12 test plot. Saves tiles and entities. Used by tests; no portal leads to it | M1 |
| `watershed:wend_valley` | Wend valley | 512 x 384 | 1 | Made by the valley generator from a fixed seed, then hand-finished. River bed 5 tiles wide falling from 40 spits at Wendhead (west) to 4 at the Outfall (east); side hills to 48; five becks one tile wide and 84 long; Sallow Mill at the centre with the miller's leat and wheel, the seedwife's stall, the carter's yard, the board and the weather glass; the Lesson Ground (24 x 16, reset daily); the Quarry Face (north side, 12 tiles long); 60 building plots of 16 x 12 (40 on the Flats and by Wendhead, 20 Crofts, four beside each beck so that a ditch of 6 to 23 tiles brings water in); start point at the mill door. Saves tiles and entities. Weather driven by the valley clock | M2 |

Named places on the Wend valley map, as map markers: Wendhead, Cold
Beck, Alder Beck, Nan's Beck, Stony Beck, Lady Beck, Sallow Mill, the
Lesson Ground, the Flats, the Crofts, the Quarry Face, the Outfall. Each
is a placed entity of type `place` with its name and radius, from
`places()` in `tools/wend.ts`; where two overlap the smaller counts.

## NPCs and monsters

No NPC has stats or fights; the stats and combat modules are off.

| Id | Name | Faction | Behaviour | Stats sketch | Loot | Where | Milestone |
|----|------|---------|-----------|--------------|------|-------|-----------|
| `watershed:miller_quern` | Barnaby Quern | none | Stands; talks | none | none | Sallow Mill door | M3 |
| `watershed:seedwife_marle` | Idony Marle | none | Stands; talks | none | none | Stall by the mill | M3 |
| `watershed:carter_pellow` | Wat Pellow | none | Stands; talks | none | none | Carter's yard | M3 |
| `watershed:heron` | Heron | none | Stands by water, wanders within 3 tiles; spawned and removed by the works module beside stocked ponds with a shallow edge, at most 1 per pond and 20 in the valley | none | none | Stocked ponds | M4 |
| `watershed:duck` | Duck | none | Wanders within 6 tiles of its spawner | none | none | Mill pool, 6 of them | M6 |

## Items

Value is the shop price in coin; "sells" is what a shop pays.

| Id | Name | Kind | Slot / use | Effect or stats | Source | Value | Milestone |
|----|------|------|------------|-----------------|--------|-------|-----------|
| `watershed:coin` | Coin | currency | counter | The one currency | Selling | 1 | M3 |
| `watershed:spade` | Spade | tool | Tool bar 1 | Digs 1 spit in 1.5 s | Lesson one; carter | 10 | M1 |
| `watershed:ditching_spade` | Ditching spade | tool | Tool bar 1 | Digs 1 spit in 1.0 s | Carter | 60 | M3 |
| `watershed:hand_barrow` | Hand barrow | tool | Tool bar 2 | Carry up to 6 earth | Lesson two; carter | 15 | M1 |
| `watershed:wheelbarrow` | Wheelbarrow | tool | Tool bar 2 | Carry up to 10 earth | Carter | 75 | M3 |
| `watershed:survey_staff` | Survey staff | tool | Tool bar 4 | Reads height, water, flow and last hand of a tile | Carter | 8 | M2 |
| `watershed:fish_net` | Fish net | tool | Use at a stew stake | Takes carp from a pond, 1 per use | Carter | 12 | M4 |
| `watershed:earth` | Earth | material | Tip with the barrow | Raises a tile 1 spit | Digging | sells 0 | M1 |
| `watershed:stone` | Stone | material | Use on made ground | Stone-faces the tile | Quarry Face | sells 2 | M2 |
| `watershed:turf` | Turf | material | Use on made ground | Turfs the tile | Carter | 2 | M2 |
| `watershed:plank` | Plank | material | Building cost | none | Carter | 3 | M3 |
| `watershed:nails` | Nails | material | Building cost | none | Carter | 1 | M3 |
| `watershed:barley_seed` | Barley seed | seed | Tool bar 3 | Plants barley | Seedwife | 1 | M1 |
| `watershed:oat_seed` | Oat seed | seed | Tool bar 3 | Plants oats | Seedwife | 1 | M3 |
| `watershed:turnip_seed` | Turnip seed | seed | Tool bar 3 | Plants turnip | Seedwife | 1 | M3 |
| `watershed:flax_seed` | Flax seed | seed | Tool bar 3 | Plants flax | Seedwife, once learned | 3 | M3 |
| `watershed:hop_sets` | Hop sets | seed | Tool bar 3 | Plants hops | Seedwife, once learned | 5 | M3 |
| `watershed:cress_slips` | Cress slips | seed | Tool bar 3 | Plants watercress | Seedwife, once learned | 2 | M3 |
| `watershed:rice_seed` | Rice seed | seed | Tool bar 3 | Plants rice | Seedwife, once learned | 3 | M1 |
| `watershed:osier_setts` | Osier setts | seed | Tool bar 3 | Plants osier | Seedwife, once learned | 2 | M3 |
| `watershed:barley` | Barley | harvest | Mill load | Mills to flour | Crop | sells 2 | M1 |
| `watershed:oats` | Oats | harvest | Mill load | Mills to oatmeal | Crop | sells 2 | M3 |
| `watershed:turnip` | Turnip | harvest | none | none | Crop | sells 3 | M3 |
| `watershed:flax` | Flax | harvest | Mill load | Fulls to linen | Crop | sells 6 | M3 |
| `watershed:hops` | Hops | harvest | none | none | Crop | sells 12 | M3 |
| `watershed:watercress` | Watercress | harvest | none | none | Crop | sells 4 | M3 |
| `watershed:rice` | Rice | harvest | Mill load | Hulls to hulled rice | Crop | sells 6 | M1 |
| `watershed:withies` | Withies | harvest | Building cost | none | Crop | sells 2 | M3 |
| `watershed:flour` | Flour | milled | none | none | Millstones | sells 5 | M4 |
| `watershed:oatmeal` | Oatmeal | milled | none | none | Millstones | sells 5 | M4 |
| `watershed:linen` | Linen | milled | none | none | Fulling stocks | sells 14 | M4 |
| `watershed:hulled_rice` | Hulled rice | milled | none | none | Rice huller | sells 13 | M4 |
| `watershed:carp_fry` | Carp fry | stock | Use at a stew stake | Adds 1 carp to the pond | Carter | 3 | M4 |
| `watershed:carp` | Carp | fish | none | none | Fish net | sells 8 | M4 |
| `watershed:eel` | Eel | fish | none | none | Eel trap | sells 10 | M4 |
| `watershed:sluice_kit` | Sluice kit | works kit | Places a sluice | See works | Lesson four; miller | 40 | M4 |
| `watershed:weir_boards` | Weir boards | works kit | Places a weir | See works | Miller | 60 | M4 |
| `watershed:wheel_kit` | Wheel kit | works kit | Places a mill wheel | See works | Miller | 120 | M4 |
| `watershed:stew_stake` | Stew stake | works kit | Places a stew stake | See works | Miller | 15 | M4 |
| `watershed:eel_trap` | Eel trap | works kit | Places an eel trap | See works | Miller | 20 | M4 |
| `watershed:staff_gauge` | Staff gauge | works kit | Places a staff gauge | See works | Lesson five; miller | 12 | M4 |
| `watershed:millstones` | Millstones | mill gear | Fit to a wheel | Barley to flour, oats to oatmeal | Miller | 80 | M4 |
| `watershed:fulling_stocks` | Fulling stocks | mill gear | Fit to a wheel | Flax to linen | Miller | 110 | M4 |
| `watershed:rice_huller` | Rice huller | mill gear | Fit to a wheel | Rice to hulled rice | Miller | 110 | M4 |

## Loot tables

None. Nothing dies and nothing drops loot.

## Skills and status effects

None. The skills and stats modules are off.

## Quests

| Id | Name | Giver | Objectives | Rewards | Milestone |
|----|------|-------|------------|---------|-----------|
| `watershed:lesson_level` | Water Finds Its Level | `watershed:miller_quern` | Talk; reach the Lesson Ground; custom: the marked hollow holds 6 pails | Spade, 5 coin | M3 |
| `watershed:lesson_bank` | What Goes Up | `watershed:miller_quern` | Talk; custom: the marked pond tile holds 12 pails | Hand barrow, 6 osier setts | M3 |
| `watershed:lesson_wet_dry` | Wet End, Dry End | `watershed:miller_quern` | Custom: hold a tenancy; talk to the seedwife; custom: 4 crops of 2 kinds planted in range | 8 barley seed, 8 turnip seed, 10 coin | M3 |
| `watershed:lesson_gate` | A Gate Is a Promise | `watershed:miller_quern` | Talk; custom: own a sluice on a tile that has held water; custom: schedule with a closed watch and an open watch | Sluice kit, 6 cress slips, 6 rice seed | M4 |
| `watershed:lesson_neighbour` | Downstream of Somebody | `watershed:miller_quern` | Talk; custom: own a gauge with both marks set; custom: survey another hand's worked tile; read the board | Staff gauge, 15 coin, wheel kit discount | M4 |

## Dialogues

| Id | NPC | Purpose | Opens shop / starts quest | Milestone |
|----|-----|---------|---------------------------|-----------|
| `watershed:miller_main` | `watershed:miller_quern` | Greeting, the valley, the manor's rule; branches to the others | Opens `watershed:miller_works` after lesson five | M3 |
| `watershed:miller_lessons` | `watershed:miller_quern` | Offers and completes the five lessons | Starts all five quests | M3 |
| `watershed:miller_opinions` | `watershed:miller_quern` | One opinion chosen by flags (six nodes) | none | M5 |
| `watershed:miller_board` | `watershed:miller_quern` | Opens the board panel through an action script | none | M5 |
| `watershed:seedwife_main` | `watershed:seedwife_marle` | Explains wetness; a line per crop learned | Opens `watershed:seedwife_seed` | M3 |
| `watershed:carter_main` | `watershed:carter_pellow` | Tools, the road, the Quarry Face | Opens `watershed:carter_yard` | M3 |

## Shops

| Id | Keeper | Stock | Buy-back | Milestone |
|----|--------|-------|----------|-----------|
| `watershed:seedwife_seed` | `watershed:seedwife_marle` | The eight seeds, each shown only when its "knows" flag is set (barley, oat and turnip always). Unlimited. Buys barley, oats, turnip, flax, hops, watercress, rice and withies. The other eight, `watershed:seedwife_seed_<w><h>`, add what is learned: `w` 1 osier, 2 also cress and rice; `h` 1 flax, 2 also hops | On | M3 |
| `watershed:carter_yard` | `watershed:carter_pellow` | Spade, ditching spade, hand barrow, wheelbarrow, survey staff, fish net, turf, plank, nails, carp fry. Unlimited. Buys stone, flour, oatmeal, linen, hulled rice, carp and eel | On | M3 |
| `watershed:miller_works` | `watershed:miller_quern` | Sluice kit, weir boards, wheel kit, stew stake, eel trap, staff gauge, millstones, fulling stocks, rice huller. Unlimited. Buys nothing | Off | M4 |

The wheel kit discount is a script on purchase that returns 40 coin once
when `watershed:wheel_discount` is set, then clears it, because shop
prices are fixed.

## Other content types

### Crops (game-local content type of the `crops` module)

Wetness: 0 parched, 1 dry, 2 moist, 3 wet, 4 flooded, 5 drowned. Growing
time is in valley hours of growth (24 to a valley day).

| Id | Name | Seed | Wetness range | Growing time | Yield | Special | Learned | Milestone |
|----|------|------|---------------|--------------|-------|---------|---------|-----------|
| `watershed:crop_barley` | Barley | `watershed:barley_seed` | 1 to 2 | 72 | 3 `watershed:barley` | Rooks | Start | M1 |
| `watershed:crop_oats` | Oats | `watershed:oat_seed` | 1 to 3 | 72 | 3 `watershed:oats` | Rooks | Start | M3 |
| `watershed:crop_turnip` | Turnip | `watershed:turnip_seed` | 2 to 2 | 48 | 2 `watershed:turnip` | none | Start | M3 |
| `watershed:crop_flax` | Flax | `watershed:flax_seed` | 2 to 3 | 96 | 2 `watershed:flax` | none | `watershed:knows_flax` (10 harvests) | M3 |
| `watershed:crop_hops` | Hops | `watershed:hop_sets` | 2 to 2 | 120 | 2 `watershed:hops` | Needs hop poles adjoining | `watershed:knows_hops` (40 harvests) | M3 |
| `watershed:crop_cress` | Watercress | `watershed:cress_slips` | 4 to 4 | 48 | 3 `watershed:watercress` | Needs water that ran in the last 4 flow steps | `watershed:knows_cress` (lesson four) | M3 |
| `watershed:crop_rice` | Rice | `watershed:rice_seed` | 4 to 4 | 120 | 3 `watershed:rice` | Rooks | `watershed:knows_rice` (lesson four) | M1 |
| `watershed:crop_osier` | Osier | `watershed:osier_setts` | 3 to 4 | 144 | 4 `watershed:withies` | Regrows from half | `watershed:knows_osier` (lesson two) | M3 |

### Works (game-local content type of the `works` module)

| Id | Name | Kit | Where it stands | What it does | Milestone |
|----|------|-----|-----------------|--------------|-----------|
| `watershed:works_sluice` | Sluice | `watershed:sluice_kit` | Own tenancy or common land, not the river bed | Closed: the tile counts 6 spits higher. Four-watch schedule | M4 |
| `watershed:works_weir` | Weir | `watershed:weir_boards` | River bed only, 24 tiles from the next weir | Raises the bed tile 2 spits; notch passes 2 pails per flow step | M4 |
| `watershed:works_wheel` | Mill wheel | `watershed:wheel_kit` | Own tenancy or common land, not the river bed | Turns at flow 2 with a 1-spit drop; power is flow times drop, to 48; holds gear and a hopper with a mill house within 12 tiles | M4 |
| `watershed:works_stew_stake` | Stew stake | `watershed:stew_stake` | Any tile holding 16 pails or more | Marks a pond and holds its carp count | M4 |
| `watershed:works_eel_trap` | Eel trap | `watershed:eel_trap` | Own tenancy or common land | 1 eel per valley day at flow 3 or more; holds 6 | M4 |
| `watershed:works_gauge` | Staff gauge | `watershed:staff_gauge` | Own tenancy or common land | High and low marks; reports crossings to the owner's away list | M4 |

### Mill gear (game-local content type of the `works` module)

| Gear item | Load | Product |
|-----------|------|---------|
| `watershed:millstones` | `watershed:barley` | `watershed:flour` |
| `watershed:millstones` | `watershed:oats` | `watershed:oatmeal` |
| `watershed:fulling_stocks` | `watershed:flax` | `watershed:linen` |
| `watershed:rice_huller` | `watershed:rice` | `watershed:hulled_rice` |

### Worked ground looks (drawn by the `ground` module's client part)

These are drawn over the map's own ground from the module's data. They
are not map tiles and are never on the map's list of changed tiles.

| Id | Name | When it is drawn | Milestone |
|----|------|-------------------------------|-----------|
| `watershed:tile_dug` | Dug earth | Height below the original | M1 |
| `watershed:tile_made` | Made earth | Height above the original, bare | M1 |
| `watershed:tile_turfed` | Turfed bank | Made earth with turf used on it | M2 |
| `watershed:tile_faced` | Stone face | Made earth with stone used on it | M2 |

### Buildables (building module), 24

All go on the builder's own tenancy. Refund on removal is in full.

| Id | Name | Tile or object | Blocks walking | Cost | Milestone |
|----|------|----------------|----------------|------|-----------|
| `watershed:build_gravel_path` | Gravel path | tile | no | 1 stone | M3 |
| `watershed:build_plank_walk` | Plank walk | tile | no | 1 plank | M3 |
| `watershed:build_cobble_yard` | Cobbled yard | tile | no | 2 stone | M3 |
| `watershed:build_flag_floor` | Flag floor | tile | no | 2 stone | M3 |
| `watershed:build_wattle_fence` | Wattle fence | object | yes | 2 withies | M3 |
| `watershed:build_post_rail` | Post and rail | object | yes | 1 plank, 1 nails | M3 |
| `watershed:build_drystone_wall` | Drystone wall | tile | yes | 3 stone | M3 |
| `watershed:build_hedge` | Hedge | object | yes | 3 withies | M3 |
| `watershed:build_field_gate` | Field gate | object | no | 2 plank, 2 nails | M3 |
| `watershed:build_tool_shed` | Tool shed | object | yes | 8 plank, 6 nails | M3 |
| `watershed:build_seed_bin` | Seed bin | object | yes | 4 plank, 2 nails | M3 |
| `watershed:build_scarecrow` | Scarecrow | object | yes | 2 withies, 1 plank | M3 |
| `watershed:build_hop_poles` | Hop poles | object | yes | 3 withies | M3 |
| `watershed:build_bench` | Bench | object | yes | 2 plank, 1 nails | M3 |
| `watershed:build_table` | Table | object | yes | 3 plank, 2 nails | M3 |
| `watershed:build_well_head` | Well head | object | yes | 6 stone, 2 plank | M3 |
| `watershed:build_hay_rick` | Hay rick | object | yes | 4 withies | M3 |
| `watershed:build_bee_skep` | Bee skep | object | yes | 4 withies | M3 |
| `watershed:build_drying_rack` | Drying rack | object | yes | 3 plank, 2 withies | M3 |
| `watershed:build_hand_cart` | Hand cart | object | yes | 6 plank, 4 nails | M3 |
| `watershed:build_way_post` | Way post | object | yes | 1 plank | M3 |
| `watershed:build_boundary_stone` | Boundary stone | object | yes | 2 stone | M3 |
| `watershed:build_mill_house` | Mill house | object | yes | 12 plank, 8 nails, 6 stone | M4 |
| `watershed:build_granary` | Granary | object | yes | 10 plank, 6 nails, 4 stone | M4 |

The seed bin, granary and tool shed are for show; built objects hold
nothing. The scarecrow, hop poles and mill house are read by the crops
and works modules.

### Weather kinds (weather module)

| Id | Name | Look | Spring multiplier | Soil | Milestone |
|----|------|------|-------------------|------|-----------|
| `clear` | Clear | none (engine's built-in clear) | 1 | none | M2 |
| `watershed:mist` | Mist | fog | 1 | none | M2 |
| `watershed:drizzle` | Drizzle | light rain | 1.25 | wetter | M2 |
| `watershed:rain` | Rain | rain, cloud | 2 | wetter | M2 |
| `watershed:downpour` | Downpour | heavy rain, dark cloud | 3 (becks 4) | wetter | M2 |
| `watershed:dry_wind` | Dry wind | pale haze | 0.4 | drier, double seepage | M2 |

The multipliers and the soil are `content/climates/`, content of the
`valleyclock` module.

### Season tables (game-local content of the `valleyclock` module)

Weights for the roll made each watch.

| Season | Clear | Mist | Drizzle | Rain | Downpour | Dry wind |
|--------|-------|------|---------|------|----------|----------|
| Spring | 4 | 2 | 3 | 2 | 1 | 0 |
| Summer | 6 | 1 | 1 | 1 | 0 | 3 |
| Autumn | 3 | 2 | 3 | 3 | 1 | 0 |
| Winter | 3 | 2 | 2 | 3 | 2 | 0 |

### Particles (particles module)

| Id | Where | Milestone |
|----|-------|-----------|
| `watershed:fx_weir_spill` | Emitter on every weir while water passes | M6 |
| `watershed:fx_wheel_splash` | Emitter on a turning wheel | M6 |
| `watershed:fx_sluice_rush` | Burst when a sluice opens | M6 |
| `watershed:fx_spade_clods` | Burst on each dig and tip | M6 |
| `watershed:fx_bank_breach` | Burst when made ground wears away | M6 |

### Sounds and music (audio module)

| Id | Kind | Milestone |
|----|------|-----------|
| `watershed:snd_water_trickle` | Loop | M6 |
| `watershed:snd_water_run` | Loop | M6 |
| `watershed:snd_water_roar` | Loop | M6 |
| `watershed:snd_wheel_turn` | Short, positional, replayed while the wheel turns | M6 |
| `watershed:snd_spade_dig` | One-shot | M6 |
| `watershed:snd_barrow_tip` | One-shot | M6 |
| `watershed:snd_sluice_creak` | One-shot, positional | M6 |
| `watershed:snd_rain_loop` | Loop (weather) | M6 |
| `watershed:snd_downpour_loop` | Loop (weather) | M6 |
| `watershed:snd_heron_call` | One-shot, positional | M6 |
| `watershed:snd_harvest_cut` | One-shot | M6 |
| `watershed:snd_coin` | One-shot | M6 |
| `watershed:snd_notice_pin` | One-shot | M6 |
| `watershed:snd_flood_bell` | One-shot, valley-wide | M6 |
| `watershed:mus_valley_day` | Music, the valley in fair weather | M6 |
| `watershed:mus_valley_rain` | Music, the valley in rain | M6 |

### Flags (flags module)

| Id | Kind | Meaning | Milestone |
|----|------|---------|-----------|
| `watershed:lessons_done` | number 0 to 5 | Lessons finished | M3 |
| `watershed:tenancy_held` | switch | Holds a tenancy | M3 |
| `watershed:wind` | number 0 to 180 | Digging allowance at the last stamp | M3 |
| `watershed:wind_stamp` | number | Steps of 4 minutes the valley had run when wind was last worked out, plus 1; unset is full wind | M3 |
| `watershed:harvest_count` | number | Crops harvested, for learning flax and hops | M3 |
| `watershed:knows_flax` | switch | May buy flax seed | M3 |
| `watershed:knows_hops` | switch | May buy hop sets | M3 |
| `watershed:knows_cress` | switch | May buy cress slips | M3 |
| `watershed:knows_rice` | switch | May buy rice seed | M3 |
| `watershed:knows_osier` | switch | May buy osier setts | M3 |
| `watershed:wheel_discount` | switch | One wheel kit at 40 off | M4 |
| `watershed:mills_built` | number | Wheels with gear fitted, for the miller's opinion | M4 |
| `watershed:works_owned` | number 0 to 12 | Works standing | M4 |
| `watershed:notice_against` | number 0 to 3 | Open notices naming this character | M5 |
| `watershed:writ_held` | switch | Holds a live writ | M5 |

### Chat channels and commands

| Thing | What | Milestone |
|-------|------|-----------|
| Local, valley (global, renamed), whisper, system | Engine channels | M5 |
| Player command "glass" | Prints the weather now and the next watch's forecast | M5 |
| Admin command `valleyclock:clock` | Shows the valley clock, or moves it on by some valley hours; never back | M2 |
| Admin command "watershed:water" | Shows totals: wet tiles, pails, flow step time, worked tiles, works | M1 |
| Admin command `tenancy:fallow` | Lists the fallow plots nobody took up, and who left each | M5 |

## Scripts the game needs

| Script / module | Trigger | Does | Rule |
|-----------------|---------|------|------|
| `ground` module | Spade, barrow, turf and stone intents | Changes height within limits, moves earth to and from the bag, charges wind, records the last hand and the worked ground look | Ground rules |
| `water` module, flow | Every tick, a fortieth of the active tiles | Moves water to the lowest lower neighbour, records flow | Water rules 1 to 4 |
| `water` module, sources and sinks | Each flow step; once a real minute | Adds spring water by weather, removes water at the outfall and edges, seepage | Water rules 5 to 7 |
| `water` module, wear | Each flow step on made ground under flow | Counts steps over the threshold and lowers the tile | Wear rules |
| `ground` and `crops` modules, saving | On every change, in memory; written by the engine's own save | Keep each chunk's heights, looks, last hands and crops in saved components on that chunk's entity; restore at boot | Saved-together rule |
| `water` module, saving | Rolling, each chunk once a real minute; on stop | Writes water by chunk to the store; restores at boot | Saved water rule |
| `water` module, sync | A player arrives or moves chunk; after each flow step | Sends chunk pictures and changed tiles to players near them | UI |
| `valleyclock` module | Every 10 seconds; each watch | Saves the clock; rolls and sets weather one watch ahead; announces on the valley channel | Units; weather |
| `crops` module, hourly | Each valley hour | Growth, wilt, death, ripeness, going to seed | Crop rules |
| `crops` module, rooks | Each valley day | Lowers the yield of unguarded ripe grain | Rooks rule |
| `crops` module, plant and harvest | Seed and harvest intents | Checks tenancy, seed learned, free tile; gives yield; counts harvests and sets "knows" flags | Crop rules |
| `works` module, place and take up | Kit use; take-up intent | Checks place rules and caps; spawns or removes the saved entity | Works rules |
| `works` module, sluices | Each watch; schedule intent | Opens and closes by schedule; enforces agreements | Sluice rules |
| `works` module, mills | Each flow step, cheaply; hopper intents | Works out power; turns loads into products on a saved time-left counter | Mill rules |
| `works` module, ponds and traps | Each valley hour and day | Measures ponds, grows or kills carp, herons, eels | Pond and trap rules |
| `works` module, gauges | Each flow step for gauge tiles | Writes away-list entries on crossings | Gauge rule |
| `tenancy` module | Claim; build intents; player enters; each valley day | Records visits, runs the fallow countdown, caps built tiles and objects, works out wind | Tenancy rules, wind |
| `board` module, notices | Pin, sign-off and writ intents; each valley day | Notices, answers, writs, limits | Neighbour rules |
| `away` module | Any module's report; player enters | Queues entries per character, shows the panel at login, prunes to 40 | Away list rule |
| `board` module, ledger and map | Each valley day; on request | Works out records and the autumn tally; sends the quarter-scale valley map | Records |
| Lesson Ground reset | Each valley day, and when lesson one or two begins, when nobody stands on it | Puts the Lesson Ground's heights and water back to the original | First 10 minutes |
| Quest objective scripts | Water, crops, works and board events | Complete the custom objectives of the five lessons | Quests |
| Wheel discount script | Buying a wheel kit | Returns 40 coin once | Lesson five |
| Valley generator | Run by a developer before the server starts, not in play | Writes the Wend valley map and its original heightmap from a seed | Maps |
