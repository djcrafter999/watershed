# Watershed: art and audio

## Style

- **Look:** A soft, bright water-meadow in pixel art: greens from pale
  lime on the hills to deep meadow green on the Flats, warm browns for
  worked earth, and water in clear blues that are the strongest colour
  on screen. Always daylight. The ground is kept quiet and low in
  contrast so that water, flow marks and crops stand out. Think of a
  hand-coloured estate map that moves.
- **Tile size and scale:** 32 x 32 tiles. Characters stand on one tile
  in frames of 32 x 48.
- **Character style:** Small, round-headed smallholders in smocks and
  boots, four looks, four directions, a walk and a dig pose. No weapons
  or armour.
- **UI feel:** Parchment panels with ink lines, like the miller's
  ledger and a parish notice board. The away list reads as a list of
  pinned slips. Numbers that matter (wind, pails, flow) are large and
  plain.

**Reading water at a glance** is the first job of the art:

- Depth is told by four blues, each clearly darker than the last, with
  a pale film for water under 1 spit.
- Direction and speed are told by flow marks: small pale chevrons that
  drift the way the water runs, slow at flow 1 to 3, quicker to 8, fast
  and doubled above.
- Water runs in pulses from tile to tile. What is drawn is the mean of
  the last few steps and of the tiles beside it at the same height, so a
  river reads as one body running one way. The survey staff and the
  gauges tell the true pails.
- Drops of 2 spits or more show white foam on the low side.
- Height is told by five ground shades and by step lines on the low
  side of every drop, heavier at 3 spits or more.
- Worked ground is always a different colour from original ground, so
  a player can see at once where somebody has been digging.
- The colours for depth must be told apart by players with the common
  kinds of colour blindness; check with a simulator and lean on
  lightness, not hue.

## Sourcing plan

Placeholder art from the scaffold and plain drawn rectangles carry M1
to M5. M6 swaps everything.

- **Draw in the project** with the plugin's pixel-art skill: the terrain
  tileset, worked ground looks, crops, works, flow marks, foam and digits.
  These are specific to the game and small.
- **Free packs to look for** (CC0, or CC-BY with credit; nothing
  share-alike or non-commercial): farm buildings, fences, furniture,
  villagers, herons and ducks, parchment UI.
- **Paid packs** only if a farm or village pack saves the buildables and
  characters; then the repository stays private and the pack goes in
  `art-source/`.
- **Sound:** synthesize with the plugin's sound skill (water loops,
  tools, bell), and take music from a CC0 or CC-BY source or synthesize
  it.
- Every source and license goes in `CREDITS.md`.

## Asset list

| Asset | Kind (tileset / sprite / icon / effect) | Frames or tiles | Used by | Milestone | Placeholder ok until |
|-------|-----------------------------------------|-----------------|---------|-----------|----------------------|
| Terrain: grass, meadow, hill, rock, river bed, with edges | tileset | about 48 tiles | Both maps | M6 | M6 |
| Worked ground looks: dug, made, turfed, stone-faced | effect sprite | 4 looks x 3 frames; the step lines are their edges | `ground` client | M6 | M6 |
| Mill, stall, yard, board, weather glass | tileset | about 40 tiles | Sallow Mill | M6 | M6 |
| Quarry Face | tileset | 6 tiles | Wend valley | M6 | M6 |
| Buildable tiles: gravel path, plank walk, cobbled yard, flag floor, drystone wall | tileset | 5 tiles, plus wall ends | Building | M6 | M6 |
| Water depth colours and soft edge | effect (drawn) | 4 colours, 1 edge sprite of 4 frames | `water` client | M6 | M6 |
| Flow marks | effect sprite | 4 directions x 3 speeds | `water` client | M6 | M6 |
| Foam | effect sprite | 4 frames | `water` client | M6 | M6 |
| Height shade and step lines | effect (drawn) | 5 shades, 2 line weights | `ground` client | M1 | final in M6 |
| Survey digits and tints | effect sprite | 10 digits, 3 tints | Survey overlay | M2 | M6 |
| Crops | effect sprite | 8 crops x 5 stages, 2 dead looks, tilled soil | `crops` client | M6 | M6 |
| Works: sluice (open, closed), weir, wheel (still, 4 turning), stew stake, eel trap, staff gauge | sprite | 11 frames | `works` module | M6 | M6 |
| Buildable objects (19) | sprite | 19 frames | Building | M6 | M6 |
| Player characters, four looks | sprite | 4 x (4 directions x 4 walk frames, 2 dig frames) | Players | M6 | M6 |
| Miller, seedwife, carter | sprite | 3 x 4 directions | NPCs | M6 | M6 |
| Heron, duck | sprite | 2 x (stand, 4 walk frames) | Wildlife | M6 | M6 |
| Item icons | icon | 44 | Bag, shops, tool bar | M6 | M6 |
| Tool bar, HUD and panel art | icon / UI | about 20 pieces | UI | M6 | M6 |
| Valley map colours | UI (drawn) | 7 colours | Board | M5 | M6 |

## Lighting, particles and weather

- **Lighting:** off. There is no night.
- **Particles:** `watershed:fx_weir_spill` (white spray along a weir's
  low side), `watershed:fx_wheel_splash` (drops thrown from a turning
  wheel), `watershed:fx_sluice_rush` (a burst of white water when a
  gate opens), `watershed:fx_spade_clods` (brown clods on each dig and
  tip), `watershed:fx_bank_breach` (earth and spray when made ground
  wears away).
- **Weather on the Wend valley**, set by the valley clock each watch:
  clear; `watershed:mist` (pale fog, light enough to read water
  through); `watershed:drizzle` (thin rain, slight cloud);
  `watershed:rain` (steady rain, grey cloud); `watershed:downpour`
  (dense slanting rain, dark cloud, never so dark that depth shades
  merge); `watershed:dry_wind` (a faint warm haze, no rain). The
  proving slope is always clear.

## Audio

| Sound / music | Use | Map or event | Milestone |
|---------------|-----|--------------|-----------|
| `watershed:snd_water_trickle` | Loop when the greatest flow within 6 tiles is 1 or 2 | Wend valley | M6 |
| `watershed:snd_water_run` | Loop at flow 3 to 8 | Wend valley | M6 |
| `watershed:snd_water_roar` | Loop above flow 8 | Wend valley | M6 |
| `watershed:snd_wheel_turn` | Short positional sound, replayed while it turns | A turning wheel | M6 |
| `watershed:snd_spade_dig` | One-shot | Each dig | M6 |
| `watershed:snd_barrow_tip` | One-shot | Each tip | M6 |
| `watershed:snd_sluice_creak` | Positional one-shot | A sluice opens or closes | M6 |
| `watershed:snd_rain_loop` | Weather loop | Drizzle and rain | M6 |
| `watershed:snd_downpour_loop` | Weather loop | Downpour | M6 |
| `watershed:snd_heron_call` | Positional one-shot | A heron takes a carp | M6 |
| `watershed:snd_harvest_cut` | One-shot | Each harvest | M6 |
| `watershed:snd_coin` | One-shot | Buying and selling | M6 |
| `watershed:snd_notice_pin` | One-shot | A notice is pinned or answered | M6 |
| `watershed:snd_flood_bell` | One-shot for everyone | The mill gauge passes its flood mark | M6 |
| `watershed:mus_valley_day` | Music: unhurried, plucked and reedy | Fair weather | M6 |
| `watershed:mus_valley_rain` | Music: the same tune, slower and lower | Drizzle, rain, downpour | M6 |

The engine plays 16 voices at once and has one file per pitch, so only
one water loop plays at a time and tool sounds have two or three
variants each as separate files if variety is wanted.
