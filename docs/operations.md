# Running Watershed

For whoever runs the server. The game is one process and one database file,
`data/watershed.db`. Nothing here releases or deploys anything by itself:
the owner decides when the valley opens.

There are two ways to run it, both with files in `deploy/`:

| | Docker | systemd |
|---|---|---|
| Files | `compose.yaml`, `Caddyfile`, `Dockerfile` | `watershed.service`, `watershed-backup.service`, `watershed-backup.timer` |
| Game folder | in the image, data in the volume `game_data` | `/srv/watershed` |
| Run a `flagstone` command | `docker compose -f deploy/compose.yaml exec game node node_modules/@flagstone-engine/cli/dist/bin.js <command>` | `sudo -u flagstone npx flagstone <command>` in `/srv/watershed` |

Below, `flagstone <command>` stands for that last line. The machine needs 2
cores and 1 GB of memory: with 60 players the
server took 360 MB, and 3 of the 50 ms it has for a tick, 18 at busy
moments (`docs/engine-notes.md`).

## Start

- **Docker:** put `DOMAIN=<the domain>` in `deploy/.env`, then `docker
  compose -f deploy/compose.yaml up -d --build`. Backups start with it.
- **systemd:** in `/srv/watershed` run `npm ci` and `npx flagstone build`.
  Copy the three unit files to `/etc/systemd/system/`, then `sudo systemctl
  daemon-reload` and `sudo systemctl enable --now watershed
  watershed-backup.timer`. Put Caddy or another proxy with TLS in front of
  port 3000.
- **Check:** `/health` on port 3000 answers `ok`, and `flagstone admin
  water:totals` shows about 20,000 pails or more in the valley.
- **Make yourself admin:** register in the browser, then `flagstone admin
  setrole <account> admin`.

## Stop

1. Tell the players: `flagstone admin chat:announce The server stops in five
   minutes.`
2. `docker compose -f deploy/compose.yaml stop game`, or `sudo systemctl stop
   watershed`. The server saves first and ends within a few seconds.

After a crash or a power cut the ground, crops, mills and bags are as in
the last save, at most 10 seconds old, and the water is at most a minute
old. Nothing has to be repaired.

## Update

1. Back up: `flagstone db backup`.
2. Stop the server.
3. Fetch the new version. With systemd: `npm ci`, then `npx flagstone build`.
4. `flagstone validate` must show 0 errors. `flagstone db migrate
   --dry-run` lists changes to the database, which the next start makes.
   With Docker, run both in the new image with `run --rm` in place of `exec`.
5. Start. If the new version does wrong, stop it, go back to the old
   version **and** restore the backup from step 1: an old version may not
   read a newer database.

## Backup

- Every day a copy goes to `data/backups/`, while the game runs, and
  copies older than 14 days are deleted. Docker does it with the `backup`
  service, systemd with the timer: `systemctl list-timers watershed-backup`.
- By hand: `flagstone db backup`. `--out <file>` puts it elsewhere.
- The copies lie on the same disk as the game. Copy the newest to another
  machine every day too, or a broken disk takes both.

## Restore

1. Stop the server.
2. In `data/`, move `watershed.db`, `watershed.db-wal` and
   `watershed.db-shm` away. Leave none of the three. After a crash the
   `-wal` file still holds the latest saves. Left beside the backup, it
   brings the old valley back, and no message says that the backup was not
   used.
3. Copy the backup to `data/watershed.db`, owned by the user the game runs
   as. The game cannot write to a file that belongs to root, and then
   logins fail.
4. Start, and look: `flagstone admin valleyclock:clock` shows the day of the
   backup, `flagstone admin building:plots` its tenants.

With Docker, this does steps 2 and 3 as the game's own user, while `game` is
stopped and `caddy` still runs. The old files go to `data/old/`:

```bash
docker compose -f deploy/compose.yaml run --rm game sh -c \
  'cd data && mkdir -p old && mv watershed.db* old/ && cp backups/<file> watershed.db'
```

Do not copy the backup over the database with `docker compose cp`: the file
would then belong to root. A backup from another machine may come in that way
to `/game/data/backups/`, and the command above makes the game's own copy.

What players did after the backup is gone. Say so in the valley.

Try this on another machine or another file now and then: `flagstone start
--db <copy> --port 3100` runs a backup beside the real game.

## After a long stop

The valley's time stands still while the server is stopped: crops, tenancies
and notices wait. Usually that is what players want. To let time pass,
`flagstone admin valleyclock:clock <hours>` moves the clock on by valley
hours, 24 to a valley day and 144 to a real day. **It never goes back,** so
back up first. All that time brings happens at once: crops grow and may
wilt or be eaten, notices become writs, and holders who have not come for
180 days lose their tenancies. The water does not run through the hours that were skipped.

## Fallow plots

A tenancy goes fallow by itself after 180 valley days (30 real days) without
a visit, and anybody without one may take it up and build there at once.
Nothing is left to do by hand. `flagstone admin tenancy:fallow` lists the
fallow plots nobody took up. What the old holder built stays.

## Players

| To | Command |
|----|---------|
| Send somebody out, or for good | `flagstone admin kick <player> <reason>`, `flagstone admin ban <account> 7d <reason>` (`perm` for good) |
| Stop somebody's chat | `flagstone admin chat:mute <player> <minutes> <reason>` |
| Move a stuck player to the mill | `flagstone admin teleport <player> 260 198` |
| See a bag, or give back what was lost | `flagstone admin inventory:show <player>`, `flagstone admin inventory:give <player> <item> <count>` |
| See everything | `flagstone admin help` |

## Closing registration

Add `server: { registration: 'closed' }` to `flagstone.config.ts` and
restart. Those who have an account play on, and nobody new can make one.
Remove it to open the door again.

## When something is wrong

| What | Look at |
|------|---------|
| The server is slow | `flagstone admin water:totals`: a flow step takes about 10 ms over 40 ticks. Saved entities should be under 2,300 and changed map tiles under 2,880 |
| It does not start | The log (`docker compose logs game`, `journalctl -u watershed`), then `flagstone validate` |
| The river is dry or floods | `flagstone admin board:glass` for the weather. A dry wind empties the becks, a downpour lifts the river over its banks. Both pass |
| The disk fills up | `data/backups/` |
