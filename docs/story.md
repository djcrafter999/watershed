# Watershed: story

## Premise

The manor has cut the Wend valley into sixty tenancies and let them to
anyone who will work one: forty on the flats by the river and twenty
crofts on the hills. You arrive at Sallow Mill with thirty coin and no
idea how water behaves. The old miller, Barnaby Quern, has watched every
mistake a tenant can make with a spade and expects to watch you make
them again. There is no villain. There is one river, and everyone needs
it.

## World

- **Setting:** A green river valley in a gentle, slightly comic
  countryside of no particular century: spades, barrows, sluice gates
  and water mills. It is always daytime.
- **History:**
  - The valley was a single estate farm, drained by one long ditch that
    the old steward kept in order.
  - The steward died, the ditch silted, and the manor found it cheaper
    to let the land in small lots than to hire another steward.
  - Barnaby Quern has kept Sallow Mill for forty years and has outlasted
    three stewards and two floods he still talks about.
  - The manor's one rule survives from the estate: the bed of the Wend
    is the manor's water, and nobody stops it.
  - The tenancies are new. Nobody has yet worked the valley through a
    full year.
- **Factions:** None in the engine's sense; no NPC is hostile and the
  hostility table is empty. In the fiction there are the **tenants**
  (the players), the **mill** (Quern, who wants steady water at his own
  wheel and peace on the board) and the **manor** (never seen, spoken of
  as "the manor", the source of the river-bed rule and the fallow rule).
- **Places:**
  - **Wendhead** at the west end, where the river rises. The highest
    tenancies are here and get the water first.
  - **The five becks** (Cold Beck, Alder Beck, Nan's Beck, Stony Beck
    and Lady Beck) that come down the side hills.
  - **Sallow Mill** in the middle: the miller, the seedwife's stall, the
    carter's yard, the notice board, the weather glass and the Lesson
    Ground.
  - **The Flats** below the mill, the best soil and the first to flood.
  - **The Crofts**, the twenty hill lots, dry unless someone brings
    water round the hill.
  - **The Quarry Face** on the north side, where stone is cut.
  - **The Outfall** at the east end, where the Wend leaves the valley
    and the last tenant finds out what everyone upstream did.

## Tone and voice

Pastoral, dry and neighbourly. The humour is in the miller's opinions
and in the plain statement of whose fault a flood is. Nobody is cruel
and nothing is at stake but turnips. Names are English field and water
words: Sallow, Wend, Quern, Marle, Pellow. System lines read like a
parish notice.

- "Water finds its level. Tenants seldom do."
- "Notice: the low ditch by Nan's Beck is said to be drowning turnips.
  The digger has six days."
- "That's a fine dam. I'd move my shed before the rain, mind."

## Characters

| Character | Role | Where | Wants | Sample line |
|-----------|------|-------|-------|-------------|
| Barnaby Quern (`watershed:miller_quern`) | Miller, teacher, keeper of the board; sells works kits and mill gear | Sallow Mill door | Steady water at his wheel, and to be proved right | "I'll tell you where that'll flood. No, go on, dig it. You'll remember it better." |
| Idony Marle (`watershed:seedwife_marle`) | Seedwife; sells seed and buys harvest | Stall by the mill | To see something other than barley come back | "Rice, in this valley. Well, it's your knees that'll be wet." |
| Wat Pellow (`watershed:carter_pellow`) | Carter; sells tools and building stuff, buys milled goods and fish | The yard east of the mill | A dry road and a full cart | "I buy flour. I don't buy excuses about whose weir it was." |
| Herons (`watershed:heron`) | Wildlife; stand by shallow ponds and take carp | Any stocked pond | Your fish | (a croak) |
| Ducks (`watershed:duck`) | Wildlife; wander near the mill | Mill pool | Nothing | (quacking) |

## Plot

Watershed has a taught beginning and no plot after it. The "acts" below
are the shape of a tenant's time in the valley and what each milestone
makes possible.

### Act 1: The Lesson Ground (milestones M1 to M3)

The miller teaches three things in order: water runs to the lowest
neighbour, a bank holds it, and each crop wants its own wetness. The
tenant takes a tenancy and plants a wet end and a dry end. It ends when
the first crop is in the ground and the miller says he will stop
watching, which is not true.

### Act 2: Works (milestone M4)

The tenant learns the gate and the gauge: a sluice with a schedule, a
staff gauge that reports while they are away. The last two lessons end
with the miller's only gift of trust, a discount on a wheel kit, and his
last line of teaching: "That's all I know that can be told. The rest you
find out from whoever's upstream."

### Act 3: Downstream of somebody (milestones M5 to M7)

No more quests. The story is now what the tenants do to each other's
water and how they settle it: notices, writs, agreements, a first
summer when the becks run thin and a first winter when the river comes
over the Flats. The miller's opinions change with what the player has
done, and the ledger and the autumn tally record the valley's year.

## Quests

Five lessons, all main, all from the miller, each needing the one
before. After the fifth there are no quests.

### `watershed:lesson_level` - Water Finds Its Level (main, milestone M3)

- **Giver:** Barnaby Quern.
- **Stages:** (1) Talk to Quern and take the spade. (2) Reach the Lesson
  Ground. (3) Custom: dig until the marked hollow on the Lesson Ground
  holds 6 pails or more: three tiles of ditch, one spit deep.
- **Rewards:** `watershed:spade` at stage 1; 5 coin.
- **Flags set:** `watershed:lessons_done` to 1.

### `watershed:lesson_bank` - What Goes Up (main, milestone M3)

- **Giver:** Barnaby Quern. Needs `watershed:lesson_level`.
- **Stages:** (1) Talk to Quern and take the hand barrow. (2) Custom:
  raise ground on the Lesson Ground until the marked pond tile holds 12
  pails or more: six earth, two across the brook and four on its banks.
- **Rewards:** `watershed:hand_barrow` at stage 1; 6 `watershed:osier_setts`.
- **Flags set:** `watershed:lessons_done` to 2, `watershed:knows_osier`.
  From here the character may dig common land and take a tenancy.

### `watershed:lesson_wet_dry` - Wet End, Dry End (main, milestone M3)

- **Giver:** Barnaby Quern. Needs `watershed:lesson_bank`.
- **Stages:** (1) Custom: hold a tenancy. (2) Talk to Idony Marle.
  (3) Custom: have 4 crops planted on the tenancy on tiles whose wetness
  is inside their range, of at least 2 kinds.
- **Rewards:** 8 `watershed:barley_seed`, 8 `watershed:turnip_seed` at
  stage 2; 10 coin.
- **Flags set:** `watershed:tenancy_held`, `watershed:lessons_done` to 3.

### `watershed:lesson_gate` - A Gate Is a Promise (main, milestone M4)

- **Giver:** Barnaby Quern. Needs `watershed:lesson_wet_dry`.
- **Stages:** (1) Talk to Quern and take a sluice kit. (2) Custom: own a
  sluice standing on a tile that has held water. (3) Custom: set its
  schedule so that it is closed for at least one watch and open for at
  least one.
- **Rewards:** `watershed:sluice_kit` at stage 1; 6
  `watershed:cress_slips`, 6 `watershed:rice_seed`.
- **Flags set:** `watershed:lessons_done` to 4, `watershed:knows_cress`,
  `watershed:knows_rice`.

### `watershed:lesson_neighbour` - Downstream of Somebody (main, milestone M4)

- **Giver:** Barnaby Quern. Needs `watershed:lesson_gate`.
- **Stages:** (1) Talk to Quern and take a staff gauge. (2) Custom: own
  a staff gauge with both marks set. (3) Custom: use the survey staff on
  a worked tile last worked by another character (or on the miller's
  own leat, which counts). (4) Talk to Quern; from M5 on, read the board at
  Sallow Mill first.
- **Rewards:** `watershed:staff_gauge` at stage 1; 15 coin; the wheel
  kit at 40 coin off, once.
- **Flags set:** `watershed:lessons_done` to 5, `watershed:wheel_discount`.

## Dialogue beats

**Barnaby Quern** (`watershed:miller_main`, `watershed:miller_lessons`,
`watershed:miller_opinions`, `watershed:miller_board`)

- First meeting: sizes the player up, says he has seen forty years of
  tenants, offers the first lesson. Choices: take the spade, or ask
  about the valley (the manor's rule on the river bed, the five becks,
  the Flats flooding).
- Each lesson: one plain instruction and one prediction of how it will
  go wrong. On return he either says "told you" or "hm", never "well
  done".
- After lesson five: opens the works shop. The board and "an opinion" are
  there from the first.
- Opinions, chosen by flags (dialogue text is fixed, so each is its own
  node): no tenancy yet ("Land's going. I'd not dither."); no works yet
  ("A field without a gate is at the mercy of whoever's above it.");
  first mill built ("Competition. Hm. Mind your tail-race."); the player
  is the subject of an open notice ("Somebody's pinned your name to my
  board. I'd go and look at their turnips."); the player holds a writ
  ("You've leave to fill it in. Do it kindly."); forty harvests ("You've
  the knack. Hops, then, if you've the patience."). When more than one
  fits he gives the most pressing: the notice, the writ, no tenancy, forty
  harvests, the mill, no works. To anyone else: "Water finds its level.
  Tenants seldom do."
- He never reads out live figures; river level, weather and tallies are
  on the board panel and the valley channel.

**Idony Marle** (`watershed:seedwife_main`)

- Sells the seed the character has learned and buys harvest. A line for
  each crop newly learned. During lesson three she explains wetness in
  one breath: barley dry feet, turnip moist, rice standing in it.

**Wat Pellow** (`watershed:carter_main`)

- Sells tools, turf, planks and nails, buys milled goods, carp and eels.
  Complains about whichever part of the road is wet. Mentions the Quarry
  Face to anyone who asks about stone.

## Endings and endgame

There is no ending. The endgame is the valley: the Miller's Ledger, the
autumn tally, works worth showing a neighbour, and the standing quarrel
between Wendhead and the Outfall. A tenancy that is left for 180 valley
days goes fallow and passes to someone new, so the valley's cast changes
while its ditches remain.
