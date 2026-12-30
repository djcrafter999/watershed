# Watershed: milestones

| # | Name | Goal | Size |
|---|------|------|------|
| M1 | Proving slope | Dig, tip and watch water run on a test slope, and prove the flow step, the drawing and the save at full valley size | L |
| M2 | The Wend valley | The real valley with its river, becks, clock, weather, wear and saved water | L |
| M3 | Tenancies and crops | Take a tenancy, grow all 8 crops, buy and sell, build, and learn from the miller's first three lessons | L |
| M4 | Works | Sluices, weirs, mills, ponds, eel traps and gauges, and the last two lessons | L |
| M5 | Neighbours | The board: notices, writs, agreements, the away list, fallow tenancies, the valley map and ledger | M |
| M6 | Art, audio and polish | Final art and sound, readable water, smooth first ten minutes | M |
| M7 | Soak, balance and launch | Sixty players, thirty simulated days, tuned numbers, a running public server | M |

## M1: Proving slope

**Goal.** A player on a bare slope can dig a ditch from a spring,
watch water follow it, raise a bank to hold a pond, and grow barley on
the dry side and rice in the wet. The numbers that decide whether the
game can exist are measured.

**Includes.** The `ground`, `water` and `crops` modules in their first
form (design.md: Ground rules, Water rules 1 to 7 without weather, crop
rules for `watershed:crop_barley` and `watershed:crop_rice`); the map
`watershed:proving_slope`; the items `watershed:spade`,
`watershed:hand_barrow`, `watershed:earth`, `watershed:barley_seed`,
`watershed:rice_seed`, `watershed:barley`, `watershed:rice`; the worked
ground looks `watershed:tile_dug` and `watershed:tile_made`; the tool bar; the
drawn water and height layers on placeholder shapes; a first crude
valley generator used only for the full-size proofs.

**Done when.**

- [x] `npx flagstone validate` passes.
- [x] Scenario test: a bot digs six tiles down the slope from the
      spring, and within 30 seconds of simulated time the sixth tile
      holds water.
- [x] Scenario test: water never moves to an equal or higher surface,
      and a flow step alone conserves the total, over 1,000 steps on a
      randomly dug slope.
- [x] Scenario test: barley planted at wetness 1 ripens and rice planted
      at wetness 1 dies parched; rice in 4 pails ripens.
- [x] Scenario test: digging and tipping leave the map's list of changed
      tiles empty.
- [x] Scenario test: worked ground, heights, water and crops are the same
      after a server restart.
- [x] Load scenario on a generated 512 by 384 valley with the river
      running and 20,000 wet tiles: the flow step adds under 3 ms to the
      99th percentile tick on 2 cores. The figure is written to
      `docs/engine-notes.md`.
- [x] Load scenario: with a full valley's built things on the map
      (2,880 built tiles, 1,440 built objects, 600 works), one save takes
      under 30 ms with all 192 chunk entities full; the save and boot
      times are written to
      `docs/engine-notes.md`. (Typical saves are 8 to 11 ms; with every
      tile of the valley worked, a few single saves took up to 59 ms.)
- [x] Measured: the game's own traffic for a bot standing by the river
      (target under 4 KB a second) and the client's frame time with a
      full view of water (target 60 frames a second on a mid-range
      laptop; measured without a graphics card, laptop check in issue #9).
- [x] A `flagstone capture` GIF shows water arriving down a freshly dug
      ditch.

**Playtest.** Two tabs on the proving slope. One player digs a ditch
across the slope, the other cuts it lower down and steals the water.
Both should see every change within one flow step.

**Risks.** The flow step is too slow at full size: process only active
tiles, lengthen the step to 3 seconds, or halve the valley. The drawing
is too slow: merge runs of equal tiles into one rectangle, or draw
water into a small texture as sprites. The save is too slow at the full
valley's built things: lower the build caps and say so in design.md. Any fallback is decided here,
before M2 builds on it.

## M2: The Wend valley

**Goal.** The whole valley exists. The Wend rises at Wendhead and
leaves at the Outfall, five becks join it, the days and seasons turn,
rain swells the river, a bare dam wears through, and all of it survives
a restart.

**Includes.** The valley generator and `watershed:wend_valley` with its
named places; springs and outfall; the `valleyclock` module with the
season tables and the six weather kinds; seepage; wear on made ground,
`watershed:turf`, `watershed:stone`, the looks `watershed:tile_turfed`
and `watershed:tile_faced`, and the Quarry Face; `watershed:survey_staff`
and the survey overlay; the last hand record; rolling water saves; the
admin commands for the clock and water totals; the limits on depth of
dig, river bed and worked tiles.

**Done when.**

- [x] `npx flagstone validate` passes and a map render of the valley
      shows the river reaching the Outfall after 10 simulated minutes
      from dry.
- [x] Scenario test: the valley's water settles (total changes under 1%
      a minute) within one simulated valley day in clear weather.
- [x] Scenario test: in a downpour the spring gives three times its
      clear amount and the becks four times; in a dry wind seepage
      doubles.
- [x] Scenario test: a bare made-earth dam across a beck is lowered by
      wear once overtopped at flow 6 for 30 steps; a turfed one holds at
      flow 6 and wears at 12; a stone-faced one holds.
- [x] Scenario test: the river bed refuses the spade and the barrow.
- [x] Scenario test: after a restart mid-season the valley clock, the
      weather forecast and the water are as they were, give or take one
      save interval.
- [x] Scenario test: the survey staff reports height, pails, flow and
      the last hand with its valley day.
- [x] Scenario test: the cap of 400 worked tiles per character on
      common land refuses new tiles and allows already-worked ones.

**Playtest.** Two tabs. Walk the river from Wendhead to the Outfall.
Dam Nan's Beck with bare earth, set the weather to downpour by admin
command, and watch the dam go. Rebuild it turfed.

**Risks.** A generated valley that drains badly or looks dull: the
generator's output is hand-finished in the editor and frozen. Settling
takes too long from dry: ship the map with a saved settled water state.

## M3: Tenancies and crops

**Goal.** A new player is taught by the miller, takes one of sixty
tenancies, grows any of eight crops according to how wet each tile is,
sells the harvest, and fences and furnishes the plot.

**Includes.** The `tenancy` module (claiming, wind, build caps, who
digs where); the 60 plots; all eight crops and their seeds and harvest
items; rooks and `watershed:build_scarecrow`; hop poles; the "knows"
flags; `watershed:miller_quern`, `watershed:seedwife_marle`,
`watershed:carter_pellow` and their dialogues `watershed:miller_main`,
`watershed:miller_lessons`, `watershed:seedwife_main`,
`watershed:carter_main`; the shops `watershed:seedwife_seed` and
`watershed:carter_yard`; the 22 buildables marked M3; the quests
`watershed:lesson_level`, `watershed:lesson_bank` and
`watershed:lesson_wet_dry`; the Lesson Ground and its daily reset; the
HUD.

**Done when.**

- [x] Scenario test: a bot completes the three lessons from a new
      character in order and ends holding a tenancy with four crops
      planted in range.
- [x] Scenario test per crop: each of the 8 grows inside its range,
      stalls 1 outside and wilts to death in 12 valley hours 2 outside.
- [x] Scenario test: watercress without flow and hops without poles do
      not grow.
- [x] Scenario test: wind falls by 1 per dig or tip, returns at 1 per 4
      minutes, stops at 180, and digging is refused at 0.
- [x] Scenario test: a player cannot dig or plant on another's tenancy,
      nor on common land before lesson two.
- [x] Scenario test: the 49th built tile and the 25th built object on a
      tenancy are refused.
- [x] Scenario test: rain raises wetness 0 to 2 by one for its length
      and 2 valley hours more.
- [x] Scenario test: a ripe crop goes to seed after 12 valley days.
- [x] `npx flagstone validate` passes with all M3 content.

**Playtest.** Two tabs, two new characters. Race through the lessons,
take neighbouring tenancies on Nan's Beck, and have the upstream one
ditch the beck onto their rice. The downstream turnips should stall and
then recover when the ditch is shared.

**Risks.** Wetness by distance is hard to read: the survey overlay
shows each tile's wetness and each crop's wanted range. The Lesson
Ground is crowded at launch: two more can be added in the editor live.

## M4: Works

**Goal.** Players control water with gates and use it: a sluice that
keeps its schedule overnight, a weir that cannot stop the river, a mill
that grinds while its owner sleeps, a carp pond, an eel trap, and a
gauge that reports.

**Includes.** The `works` module and the six works; the kits and gear
items; `watershed:miller_works`; mill hoppers and the three gears;
`watershed:build_mill_house` and `watershed:build_granary`; ponds, carp,
`watershed:carp_fry`, `watershed:fish_net`, `watershed:heron`; eel traps;
gauges writing to a first plain away list; the count of works in the
admin command `water:totals`; the quests
`watershed:lesson_gate` and `watershed:lesson_neighbour`; the wheel
discount.

**Done when.**

- [x] Scenario test: a closed sluice holds water up to 6 spits and an
      open one passes it; the sluice follows its four-watch schedule
      through a simulated valley day with nobody online and after a
      restart.
- [x] Scenario test: a weir is refused off the river bed and within 24
      tiles of another, and passes at least 2 pails per flow step.
- [x] Scenario test: a wheel at flow 8 with a 2-spit drop has power 16
      and turns one load into one product every 300 seconds; with flow 1
      it stands still; without a mill house it takes no gear.
- [x] Scenario test: a hopper stops at 40 loads and 40 products, and
      milling continues across a restart without losing or doubling a
      load.
- [x] Scenario test: a pond of 12 deep tiles keeps carp, grows them by a
      tenth a valley day to its cap, loses them when it shrinks, and
      loses 1 a day to a heron when it has a shallow edge.
- [x] Scenario test: an eel trap catches 1 a valley day at flow 3 and
      none at flow 2, and stops at 6.
- [x] Scenario test: a gauge writes one entry per mark per valley day.
- [x] Scenario test: the 13th works for a character and the 601st in
      the valley are refused; only the owner takes a works up.
- [x] Scenario test: a bot completes lessons four and five and buys a
      wheel kit for 80.

**Playtest.** Two tabs. Put a sluice on a shared ditch and schedule it
half and half. Build a mill on the tail of a neighbour's ditch and see
it stop when they close their gate.

**Risks.** Sluices as "virtual height" confuse the flow step: prove it
in the first works issue. Pond measuring is costly: measure only at
stew stakes, once a valley hour, with a size limit of 2,000 tiles.

## M5: Neighbours

**Goal.** Tenants can settle a water quarrel with the game's own rules,
find out what happened while they were away, and the valley deals with
tenancies nobody visits.

**Includes.** The `board` module: notices and writs, sluice agreements,
the full away list and its login panel, the valley map, the weather
glass and the "glass" command, the Miller's Ledger and autumn tally;
`watershed:miller_opinions` and `watershed:miller_board`; fallow
tenancies and the fallow list command; trade and chat set up; flood and
drought warnings on the valley channel.

**Done when.**

- [x] Scenario test: a notice is delivered to an online maker at once
      and to an offline maker's away list at next login.
- [x] Scenario test: changing a worked tile within 6 tiles answers a
      notice; an unanswered one gives a writ after 6 valley days; the
      writ restores at most 24 tiles of the named character's work
      toward the original at no wind, and lapses after 6 valley days.
- [x] Scenario test: a fourth open notice against one character and a
      second open notice by one complainant are refused.
- [x] Scenario test: under a sluice agreement one party alone cannot
      change the schedule; both together can; it lapses after 28 valley
      days.
- [x] Scenario test: the away list keeps 40 entries, drops the oldest,
      and survives a restart.
- [x] Scenario test: a tenancy is posted at 120 valley days unvisited
      and fallow at 180; its crops clear, its works wait as kits for the
      old holder, a tenant-less character can take it up, and stopped
      server time does not count.
- [x] Scenario test: two bots trade earth for coin.
- [x] The valley map panel shows river, standing water and the
      player's tenancy.

**Playtest.** Three tabs. One drowns another's turnips from common
land; the victim finds the hand with the survey staff, pins a notice,
and (with the clock moved on by admin command) uses the writ. The third
signs a sluice agreement.

**Risks.** Notices used as a weapon: the limits of one per complainant
and three per subject, and the 12-day rest after a writ.

## M6: Art, audio and polish

**Goal.** The valley looks and sounds like a place, water can be read
at a glance, and a new player gets through the first ten minutes
without help.

**Includes.** The terrain tileset, the drawn water, flow marks and foam
in final form, crop sprites in stages, works and buildable sprites,
character sprites, icons, panels' look; all particles; all sounds and
both music tracks; `watershed:duck`; water loudness by nearby flow;
captures for the README; first-session hints.

**Done when.**

- [x] No placeholder art remains; `CREDITS.md` lists every source and
      license.
- [ ] A screenshot review: depth (four shades), flow direction and speed
      are told apart by three people who have not played.
- [x] Scenario test: the water loop chosen on the client follows the
      greatest flow within 6 tiles (trickle under 3, run to 8, roar
      above).
- [x] All 16 sounds and music tracks and all 5 particle effects are
      present and pass `npx flagstone validate`.
- [x] Captures of the first lesson, a sluice opening and a bank
      breaching are in the repository.
- [ ] A new player, unaided, finishes lesson two inside 10 minutes in a
      watched playtest.

**Playtest.** Two tabs with sound on. Walk from a trickle to the weir
and listen. Open a sluice and watch the rush. Check every panel.

**Risks.** Bought packs lack water-meadow tiles: the pixel-art skill
draws them. Sixteen voices are few: only the loudest water loop plays.

## M7: Soak, balance and launch

**Goal.** The valley runs for a month with sixty tenants and stays
fast, fair and backed up. The server is public.

**Includes.** A 60-bot load test; a soak of 30 real days in
simulated time (180 valley days, long enough to send a tenancy fallow); the measurements of M1 repeated on the aged world; the balance
pass on wind, prices, growing times and mill rates; pruning of the
board's old records; backups, deploy and an operator's page; closing
registration rules; launch.

**Done when.**

- [x] Load test: 60 bots digging, planting and trading keep the 99th
      percentile tick under 40 ms on 2 cores for 10 minutes.
- [x] Soak: 180 simulated valley days with scripted tenants end with
      under 2,880 changed tiles and 2,300 saved entities on the valley
      map, a save under 30 ms, a
      boot under 60 seconds, memory steady and a database size written
      down.
- [x] Soak: total water stays within bounds (no leak or flood from
      rounding) across all four seasons.
- [x] Balance: a scripted once-a-day tenant earns a wheel kit and
      millstones within 7 real days of simulated play; a scripted
      griefer spending all wind on one victim's ditch is undone by one
      writ.
- [x] A crash test (process killed mid-save) restarts with water, crops
      and hoppers consistent to within one save interval.
- [x] `docs/operations.md` covers start, stop, backup, restore, setting
      the valley clock and clearing fallow plots.
- [ ] The server is up on its public address with the daily backup
      running.

**Playtest.** A weekend open test with at least ten people on one
river. Read the board on Monday.

**Risks.** The aged world's save is too slow: lower the build caps or
accept a rarer pause with a longer save interval, which does not
shorten it. Since v1.3.0 the engine saves only what changed, so
this is much less likely than when the plan was written. Winter floods wipe out new players: raise the Flats' banks in
the original map.
