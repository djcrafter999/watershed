# Kickoff: start Watershed from this packet

**Run the new-game skill** with this packet. It sets up the repository,
the project's instructions, the backlog and the first pull request. If
this session doesn't have the skill, stop and ask the owner to add it.

## What the skill needs from this packet

| | |
|---|---|
| **Title** | Watershed |
| **Game id** (for `flagstone new`) | `watershed`; content ids are `watershed:<name>` |
| **Written for engine** | v1.4.0 or later (first written on v1.2.2). The skill picks the version to install. |
| **Backlog** | Open it: 7 milestones from `milestones.md` and 95 issues from `backlog.md` |

## Check early

- **The flow step at full size (M1).** The whole game rests on moving
  water across a 512 by 384 valley every 2 seconds inside the server's
  tick. M1 measures it before anything else is built on it. If it does
  not fit, use the fallbacks in `milestones.md` (active tiles only, a
  longer step, a smaller valley) and change `design.md` first.
- **Drawing water for every tile in view (M1).** The client draws
  height, water, flow marks and crops from effect draw lists, about
  1,700 items a frame, which nobody has measured. M1 measures frame
  time; the fallback is merging runs of tiles or drawing into sprites.
- **The cost of a save (M1, M7).** Up to v1.2.2 one change on a map
  made the engine rewrite all of that map's saved tiles and entities (29
  ms for 10,000 changed tiles and 19 ms for 5,000 entities, against a 50
  ms tick), and this plan was sized for that. v1.3.0 writes only what
  changed since the last save, so expect far less (`engine-notes.md`,
  "What v1.3.0 changed about saving"). The plan and its caps are kept.
  Digging never changes a map tile here: heights, worked
  ground, water and crops are the game's own data, drawn on the client.
  Ground and crops sit in saved components on one entity per chunk (192
  of them), so they are saved with the bags and a crash cannot lose or
  double earth, seed or harvest; water, which touches no bag, is in the
  module store. Saved with the map are built tiles and objects, works
  and those chunk entities: at most 2,880 tiles and 2,232 entities,
  5,112 in all, and the valley is the only map that changes. No module asks for a save of its own. M1
  times a save at that size on the game's own machine, with a target
  of under 30 ms. Do not move worked ground
  onto map tiles, and raise the build caps in `design.md` only on
  M1's own measurement and as a decision of its own.
- **The game keeps its own clock (M2).** Lighting is off, so nothing in
  the engine keeps the time of day. Every timer longer than a flow step
  must be stored as a valley clock reading or time left; a bare
  scheduled callback is lost on restart.
- **Freeing a fallow tenancy (M5).** Since v1.4.0 a module can free a plot
  or give it away while its holder is not there. The tenancy module does
  both, and no admin step is needed (`engine-notes.md`).
- **Little of the engine was run for this packet.** The engine facts
  were read from the v1.2.2 docs and source (saving also from v1.3.0),
  and the engine team's
  answers of 2026-12-24 added the save times and confirmed the gaps. No
  engine module's code changed in v1.3.0. Where a test disagrees
  with `engine-notes.md`, the test is right.
