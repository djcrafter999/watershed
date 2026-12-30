# Watershed

A Flagstone game (top-down, tile-based, multiplayer, in the browser).

## Read first

1. `docs/design.md`: what the game is. Keep it current.
2. `AUTHORING.md`: the folder, the content formats, scripts and tests.
   `npx flagstone docs` has the full reference.
3. The open issues of this repository that the task touches: they are
   the backlog.

## How to work

- Change the game in small steps. After each: `npx flagstone validate`,
  then `npx flagstone test`. Both must pass before you move on.
- Look at your maps (`npx flagstone map ascii <map>`) and, for art and UI,
  take a screenshot (`npx flagstone screenshot --out shot.png`) and look at it.
- Start new content from existing objects (`npx flagstone content new
  <type> <name> --from <id>`); add art with `npx flagstone art`.
- Write a scenario test in `tests/` for every rule a script implements.
- Use `--json` when you parse a command's output.
- When a rule, map or system changes, update `docs/design.md` in the same
  commit. Ideas and bugs for later become issues, not notes.
- Commits are small, one change each, with an imperative subject
  (`maps: add the mill`). Work on a branch and open a pull request;
  CI (`.github/workflows/ci.yml`) runs validate, test and build, and
  looks for private information.
- Commit `package-lock.json`: CI installs from it with `npm ci`.

## Team rules

- Merging and approvals follow the project instructions.
- Every pull request that changes what players see or hear shows it in the description: screenshots taken after the work is done, or a capture where motion matters.
- End each milestone with a visual HTML report: what was built, screenshots and captures, test results, and what is next. Don't wait for it to be viewed.
- Keep every @flagstone-engine package at the same exact version, with no ^ range.
- Write each known engine problem and any stand-in for it in docs/engine-notes.md, and open an issue here labelled "engine" to remove the stand-in later.

## Private information

Treat everything here as public, even while the repository is private:
files, pictures, commits and their authors, branches, pull requests,
issues, comments and logs. Never put these in any of them:

- keys, tokens or passwords
- the owner's name, work, home, money or health: write "the owner"
- links to private Claude pages, or text from chats
- names, links, issue numbers or code from private repositories, except
  the plugin setting in `.claude/settings.json`
- security problems that aren't meant to be public

Commit with a GitHub no-reply address as author and committer.

`.github/privacy-check.mjs` checks this on every pull request, and every file
after each push to `main`. It says where a match is, and never prints it.
The Flagstone repositories share it: don't change it here.

- Before every push, commit, then run `node .github/privacy-check.mjs`.
  Before posting a pull request, issue or comment, run it with
  `--text <file>`. A match is fixed, not skipped. Loosening the check needs
  the owner's yes.
- The private words are kept out of the repository: in the Actions secret
  `PRIVATE_WORDS`, and on a machine in `~/.flagstone-private-words`. Never
  write one here or in a log.
- `publicRepos` in `.github/privacy-check.json` lists the owner's public
  repositories. Every other one is a match.
- No check can read a picture or judge what a sentence gives away. Look at
  each picture, and read each text, yourself. GitHub doesn't run the check
  on issues and comments.

## Rules

- Content is JSON in `content/`; logic is TypeScript in `scripts/`.
- Scripts are deterministic: use `ctx.rng` and ticks, never `Math.random`
  or `Date`.
- IDs are `watershed:<name>`.
- `data/` holds the database and generated files: never commit it.
- Art packs as bought go in `art-source/`, which git ignores. Only what
  `npx flagstone art` imports into `content/` is committed. List every
  art, sound and music source with its license in `CREDITS.md`. A
  repository holding paid art stays private.

## The engine

- Do not edit `node_modules/` or the engine, and do not work around an
  engine bug in the game. Stop and report it instead.
- Send engine problems to the flagstone-engine project as a message, with
  the plugin's engine-bug-report skill. Don't file them on its repository.
  Search its open and closed issues first: a closed one may name the
  release that fixes it. Include the engine version (from
  `package-lock.json`), the command and its full output with the problem
  code, and a failing scenario test that shows the problem as the
  smallest repro. Never push to that repository.
- A module only this game needs lives here (`npx flagstone module new
  <id>`). One that any game could use is proposed to
  flagstone-engine as a message, not as an issue on its repository.
- Upgrade the engine only in a round the director starts, to that round's
  version: read the
  [CHANGELOG](https://github.com/djcrafter999/flagstone-engine/blob/main/CHANGELOG.md),
  run `npm install --save-exact @flagstone-engine/cli@<version>` and the
  same for each `@flagstone-engine/*` package in `package.json` (all at
  one version), then validate and test.
