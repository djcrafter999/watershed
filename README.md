# Watershed

Water runs downhill one tile at a time in this valley, so every ditch, dam
and pond you dig changes what your neighbour downstream can grow.

Watershed is a multiplayer terraforming and farming sandbox for 10 to 60
smallholders on one river, on a server that never stops. It is made with
[Flagstone](https://github.com/djcrafter999/flagstone-engine).

The features of all seven milestones are built: the Wend valley with its river
and five becks, digging and banking, weather, crops, tenancies, sluices and
mills, and the notice board where neighbours settle their quarrels. The game
is still being tuned, and there is no public server yet.

![The river, the mill and its leat](docs/media/new-player/miller-leat.png)

- [Design](docs/design.md): what the game is.
- [Story](docs/story.md), [content list](docs/content.md), and
  [art and audio](docs/art-and-audio.md).
- [Milestones](docs/milestones.md): from first playable to launch. The
  backlog is this repository's issues.
- [Engine notes](docs/engine-notes.md): how the game sits on the engine.
- [Operations](docs/operations.md): running the server, backups, restore.
- [Packet](docs/packet/README.md): where the plan came from.

You need the Node version in `.nvmrc` (at least 24.11). Run `npm ci` once, then,
in this folder:

```
npx flagstone validate         check everything
npx flagstone test             run the scenario tests
npx flagstone dev              play it: open the printed URL
npx flagstone docs             reference for config, content and modules
npx flagstone map ascii proving_slope   look at a map as text
```

## Licence

All rights reserved: you are welcome to read the code, but not to reuse it or
the art, sound and story. See [LICENSE](LICENSE). Where each piece of art and
sound came from is in [CREDITS.md](CREDITS.md).
