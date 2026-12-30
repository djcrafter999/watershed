# Watershed: development packet

A complete plan for building **Watershed** with the Flagstone engine.
It targets Flagstone **v1.4.0**. (It was written on v1.2.2; what it says
about saving was brought up to v1.3.0 on 2026-12-24.)

> Water runs downhill one tile at a time in this valley, so every ditch,
> dam and pond you dig changes what your neighbour downstream can grow.

## How to use this packet

1. Create a GitHub repository for the game (private if it will hold paid
   art) and a new Claude Code project with that repository attached. Use
   an environment whose network allows `registry.npmjs.org`. The project
   needs the new-game skill.
2. Drag this packet into the project: the `watershed.zip`, or the single
   file `watershed-packet.md` if zips are awkward. Both hold the same
   thing.
3. Send the first message: **"Start from KICKOFF.md in the packet."** It
   runs the new-game skill, which sets the game up and has the
   text for the project's instructions. This packet carries none.

## What's inside

| File | What it is | Where it ends up in the game repo |
|------|------------|-----------------------------------|
| `README.md` | This page | `docs/packet/README.md` |
| `KICKOFF.md` | Runs the new-game skill, and says what is special to this game | `docs/packet/KICKOFF.md` |
| `design.md` | What the game is: pitch, rules, systems, maps, modules | `docs/design.md` (replaces the scaffold's) |
| `story.md` | World, characters, plot, quests, dialogue beats | `docs/story.md` |
| `content.md` | Every map, NPC, item, quest and shop, with ids | `docs/content.md` |
| `milestones.md` | Milestones from first playable to launch | `docs/milestones.md` |
| `backlog.md` | Issues to open, grouped by milestone | GitHub issues |
| `art-and-audio.md` | Style guide and asset list with licensing | `docs/art-and-audio.md` |
| `engine-notes.md` | Engine version, modules, config, gaps | `docs/engine-notes.md` |

## At a glance

- **Genre and tone:** Terraforming and farming sandbox with a live water
  system; pastoral, argumentative, satisfying.
- **Players per world:** 10 to 60, on one always-running valley that
  people drop in and out of.
- **Modules:** flags, inventory, npc, chat, dialogue, quests, shops,
  trade, building, weather, particles, audio (12), plus seven game-local
  modules: ground, water, valleyclock, crops, tenancy, works, board.
- **Milestones:** 7, from first playable to launch, with 95 issues.
- **Scope:** medium, with one large risk (the water simulation and its
  drawing) that milestone 1 proves or resizes.
