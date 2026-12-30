import type { Bot, EntityView } from '@flagstone-engine/bots';
import { Built } from '@flagstone-engine/building/shared';
import { OpenDialogue } from '@flagstone-engine/dialogue/shared';
import { Flags } from '@flagstone-engine/flags/shared';
import { Bag } from '@flagstone-engine/inventory/shared';
import { OpenShop } from '@flagstone-engine/shops/shared';
import { DIGITS, MAX_DELTA } from '../modules/ground/shared.ts';
import { Hopper, MILL_HOUSE, Pond, Trap, Works } from '../modules/works/shared.ts';
import { BECKS, beckColumn, BED, bedHeight, HEIGHT, PLOT, plots, QUARRY, riverRow, wendValley, WIDTH } from './wend.ts';

/**
 * Scripted tenants: bots that play the valley as people do, through the same
 * messages a browser sends. Each comes once a valley day (`visit`), does what
 * its kind does until the wind or the work runs out, and goes. Time only
 * passes through the bot's own clock, so they play a test world and a real
 * server alike. Load, soak and balance runs are made of them (an earlier issue).
 */

type At = { readonly x: number; readonly y: number };
/** What a tenant sees of the land. A test world answers from the server, a real client from what it was sent. */
export interface Eyes {
  height(x: number, y: number): number | undefined;
  pails(x: number, y: number): number;
  /** 0 parched to 5 drowned. */
  wetness(x: number, y: number): number;
  /** The seed of the crop on a tile, and whether it is ripe. */
  crop(x: number, y: number): { readonly seed: string; readonly ripe: boolean } | undefined;
}

const rows = wendValley().rows;
const first = (x: number, y: number): number => DIGITS.indexOf(rows[y]?.[x] ?? '0');
const id = (name: string): string => `watershed:${name}`;
const apart = (a: At, b: At): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/**
 * Seeds and the soil they are sown on. Oats stand rain on moist ground, and
 * barley waits on parched ground for rain without harm.
 */
const SEEDS = [
  { seed: 'oat_seed', min: 2, max: 3 },
  { seed: 'turnip_seed', min: 2, max: 2 },
  { seed: 'barley_seed', min: 0, max: 2 },
] as const;
type Sown = { readonly seed: string; readonly min: number; readonly max: number };
/** Seed a farmer likes to have in the bag. */
const SOWING = { barley_seed: 30, oat_seed: 30, turnip_seed: 10 } as const;
const GOODS = ['barley', 'oats', 'turnip', 'flax', 'hops', 'watercress', 'rice', 'withies', 'stone', 'flour', 'oatmeal', 'linen', 'hulled_rice', 'carp', 'eel'];

const SEEDWIFE = { name: 'Idony Marle', ask: /seed/i } as const;
const CARTER = { name: 'Wat Pellow', ask: /cart\?/ } as const;
const MILLER = { name: 'Barnaby Quern', ask: /hold water/ } as const;
/** Where the three stand, near enough to see them. */
const YARD: At = { x: 262, y: 201 };

/** What a visit came to, for the runs that balance the game. */
export interface Day {
  dug: number;
  tipped: number;
  planted: number;
  harvested: number;
  /** Products taken out of the hopper. */
  milled: number;
  earned: number;
  spent: number;
  /** Refusals by code: what the script did not expect shows up here. */
  refused: Record<string, number>;
}
const noDay = (): Day => ({ dug: 0, tipped: 0, planted: 0, harvested: 0, milled: 0, earned: 0, spent: 0, refused: {} });

/** Dig a tile down to a height, standing on it. */
type Job = At & { readonly to: number };

const onPlot = (plot: At, t: At): boolean => t.x >= plot.x && t.x < plot.x + PLOT.w && t.y >= plot.y && t.y < plot.y + PLOT.h;
/** The tile of a plot nearest to another tile. */
const nearestOn = (plot: At, t: At): At => ({ x: Math.max(plot.x, Math.min(plot.x + PLOT.w - 1, t.x)), y: Math.max(plot.y, Math.min(plot.y + PLOT.h - 1, t.y)) });
/** How far from its wheel a mill house may stand (`houseRange` of the works module). */
const HOUSE_NEAR = 12;
/** Where a tenant breaks stone. */
const FACE: At = { x: QUARRY.x + 6, y: QUARRY.y + QUARRY.h - 1 };
/** Pails of surface a ditch loses with each tile, or the water in it stands still and seeps away. */
const FALL = 1.6;
export interface Ditch {
  /** From the water to the far end in the plot. */
  readonly jobs: readonly Job[];
  /** How many of them are in the plot. */
  readonly inside: number;
  /** Two ditches along the plot from the far end, to either side, as far as they fall. */
  readonly arms: readonly Job[];
}
const isBeck = (x: number, y: number): boolean =>
  BECKS.some((b) => (y - riverRow(b.x)) * b.side > BED && Math.abs(y - riverRow(b.x)) <= 80 && beckColumn(b, Math.abs(y - riverRow(b.x))) === x);
/** The tiles of a way that can be dug low enough for water of this level, `k` tiles from its source. */
function falling(level: number, tiles: readonly At[], k: number): Job[] {
  const out: Job[] = [];
  for (const [n, w] of tiles.entries()) {
    const to = Math.floor((level - FALL * (k + n + 1) - 1) / 8);
    if (to < first(w.x, w.y) - MAX_DELTA) break;
    out.push({ ...w, to: Math.min(to, first(w.x, w.y)) });
  }
  return out;
}
const spitsOf = (jobs: readonly Job[]): number => jobs.reduce((n, j) => n + first(j.x, j.y) - j.to, 0);

/** Ditches along the plot, to both sides of the one that comes in, from the tile where they get longest. */
function armsOf(plot: At, level: number, jobs: readonly Job[], dx: number, dy: number): Job[] {
  let best: Job[] = [];
  for (const [k, from] of jobs.entries()) {
    if (!onPlot(plot, from)) continue;
    const arms = [-1, 1].flatMap((side) =>
      falling(level, Array.from({ length: PLOT.w }, (_, n) => ({ x: from.x + side * dy * (n + 1), y: from.y + side * dx * (n + 1) })).filter((w) => onPlot(plot, w)), k + 1),
    );
    if (arms.length >= best.length) best = arms;
  }
  return best;
}
/**
 * The straight ditch that brings water furthest into a plot, from the river
 * or a beck: it has to fall all the way, and no tile goes deeper than the
 * spade can take it. `inside` is 0 for a plot that no such ditch reaches.
 */
export function bestDitch(plot: At): Ditch {
  let best: Ditch & { spits: number } = { jobs: [], inside: 0, arms: [], spits: 0 };
  const tryFrom = (at: At, dx: number, dy: number): void => {
    // Out from the plot's edge to the nearest water, then back in.
    const way: At[] = [];
    let t = at;
    let level: number | undefined;
    for (let n = 0; n < 24 && level === undefined; n++) {
      t = { x: t.x + dx, y: t.y + dy };
      if (t.x < 2 || t.y < 2 || t.x >= WIDTH - 2 || t.y >= HEIGHT - 2) return;
      if (Math.abs(t.y - riverRow(t.x)) <= BED) level = bedHeight(t.x) * 8 + 8;
      else if (isBeck(t.x, t.y)) level = first(t.x, t.y) * 8 + 3;
      else way.unshift(t);
    }
    if (level === undefined) return;
    for (let n = 0; n < 10; n++) way.push({ x: at.x - dx * n, y: at.y - dy * n });
    const jobs = falling(level, way, 0);
    const spits = spitsOf(jobs);
    const inside = jobs.filter((j) => onPlot(plot, j)).length;
    if (inside > best.inside || (inside === best.inside && inside > 0 && spits < best.spits)) best = { jobs, inside, arms: armsOf(plot, level, jobs, dx, dy), spits };
  };
  for (let x = plot.x + 3; x < plot.x + PLOT.w - 3; x++) {
    tryFrom({ x, y: plot.y }, 0, -1);
    tryFrom({ x, y: plot.y + PLOT.h - 1 }, 0, 1);
  }
  for (let y = plot.y + 3; y < plot.y + PLOT.h - 3; y++) {
    tryFrom({ x: plot.x, y }, -1, 0);
    tryFrom({ x: plot.x + PLOT.w - 1, y }, 1, 0);
  }
  return best;
}

/** A pond 4 tiles high round the end of a ditch, as deep as the spade goes. */
function basin(plot: At, end: At = { x: plot.x + 8, y: plot.y + 6 }, wide = 4): Job[] {
  const x = Math.max(plot.x + 1, Math.min(plot.x + PLOT.w - wide - 1, end.x - 1));
  const y = Math.max(plot.y + 1, Math.min(plot.y + PLOT.h - 5, end.y - 1));
  return Array.from({ length: 4 * wide }, (_, k) => ({ x: x + Math.floor(k / 4), y: y + (k % 4) })).map((t) => ({ ...t, to: first(t.x, t.y) - MAX_DELTA }));
}

export abstract class Tenant {
  day: Day = noDay();
  /** Done for the day. */
  away = true;
  readonly plot: At;
  readonly bot: Bot;
  protected readonly eyes: Eyes;
  readonly home: number;
  constructor(bot: Bot, eyes: Eyes, home: number) {
    this.bot = bot;
    this.eyes = eyes;
    this.home = home;
    const p = plots()[home];
    if (p === undefined) throw new Error(`There is no plot ${home}.`);
    this.plot = p;
  }

  /** One coming to the valley. */
  async visit(): Promise<Day> {
    this.day = noDay();
    this.away = false;
    await this.settle();
    await this.work();
    this.away = true;
    return this.day;
  }
  protected abstract work(): Promise<void>;

  // Hands and feet

  protected async do(name: string, data: unknown): Promise<string | undefined> {
    const r = await this.bot.intent(name, data);
    if (r.ok) return undefined;
    this.day.refused[r.code] = (this.day.refused[r.code] ?? 0) + 1;
    return r.code;
  }
  protected async rest(ticks: number): Promise<void> {
    let left = ticks;
    await this.bot.waitFor(() => left-- <= 0, { timeoutTicks: ticks + 2 });
  }
  /** Walks to a tile, or as near as it gets within `near` tiles. Long ways are taken in stretches. */
  async go(to: At, near = 0): Promise<boolean> {
    for (let tries = 0; tries < 24; tries++) {
      const me = this.bot.self();
      const far = apart(me, to);
      if (far <= near) return true;
      const share = Math.min(1, 40 / far);
      const step = { x: Math.round(me.x + (to.x - me.x) * share), y: Math.round(me.y + (to.y - me.y) * share) };
      // Somebody or something may stand there: then a tile beside it, another one each time.
      const off = share === 1 && near === 0 ? { x: 0, y: 0 } : { x: (tries % 3) - 1, y: (Math.floor(tries / 3) % 3) - 1 };
      const r = await this.bot.moveTo(step.x + off.x, step.y + off.y);
      if (!r.ok && share === 1 && near === 0 && tries > 3) return false;
    }
    return apart(this.bot.self(), to) <= near;
  }
  count(item: string): number {
    return (this.bot.self().get(Bag)?.slots ?? []).reduce((n, s) => n + (s?.item === id(item) ? s.count : 0), 0);
  }
  get coin(): number {
    return this.bot.self().get(Bag)?.currency ?? 0;
  }
  protected get carries(): number {
    return this.count('wheelbarrow') > 0 ? 10 : this.count('hand_barrow') > 0 ? 6 : 2;
  }
  /** Works of this character within sight, of one kind. */
  protected own(kind: string): EntityView[] {
    const name = this.bot.self().name;
    return this.bot.entities().filter((e) => {
      const w = e.get(Works);
      return w?.kind === id(kind) && w.ownerName === name;
    });
  }

  // Land

  /** The home plot: claimed on the first visit. */
  private async settle(): Promise<void> {
    if ((this.bot.self().get(Flags)?.values[id('tenancy_held')] ?? 0) > 0) return;
    if (!(await this.go({ x: this.plot.x + 5, y: this.plot.y + 5 }, 2))) throw new Error(`${this.bot.name} cannot walk to plot ${this.home}.`);
    const code = await this.do('building:claim', {});
    // A plot that went fallow is taken up, not claimed.
    if (code === 'take_it_up' && (await this.do('tenancy:take', {})) === undefined) return;
    if (code !== undefined) throw new Error(`${this.bot.name} cannot claim plot ${this.home}: ${code}`);
  }
  protected toDo(jobs: readonly Job[]): Job[] {
    return jobs.filter((j) => (this.eyes.height(j.x, j.y) ?? 0) > j.to);
  }

  /** One dig or tip on a tile beside the player, and the time it takes. */
  protected async spade(what: 'dig' | 'tip', at: At): Promise<string | undefined> {
    const code = await this.do(`ground:${what}`, { x: at.x, y: at.y });
    if (code === undefined) {
      if (what === 'dig') this.day.dug++;
      else this.day.tipped++;
      await this.rest(31);
    }
    return code;
  }
  /** Tips all that is carried on tiles beside the player that are not to be dug. */
  protected async empty(keep: ReadonlySet<string>): Promise<string | undefined> {
    const me = this.bot.self();
    const sides = [[-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1]] as const;
    let turn = 0;
    let bad = 0;
    while (this.count('earth') > 0 && bad < sides.length) {
      const [dx, dy] = sides[turn++ % sides.length] ?? [0, 0];
      const at = { x: me.x + dx, y: me.y + dy };
      const full = (this.eyes.height(at.x, at.y) ?? 99) >= first(at.x, at.y) + MAX_DELTA;
      if (keep.has(`${at.x},${at.y}`) || full || Math.abs(at.y - riverRow(at.x)) <= BED) {
        bad++;
        continue;
      }
      const code = await this.spade('tip', at);
      if (code === 'no_wind') return code;
      bad = code === undefined ? 0 : bad + 1;
    }
    return this.count('earth') > 0 ? 'no_room' : undefined;
  }
  /** Digs at the jobs in turn until they are done or something stops it: a day's wind, as a rule. */
  protected async dig(jobs: readonly Job[]): Promise<string | undefined> {
    const keep = new Set(jobs.map((j) => `${j.x},${j.y}`));
    for (const job of this.toDo(jobs)) {
      if (!(await this.go(job))) continue;
      while ((this.eyes.height(job.x, job.y) ?? 0) > job.to) {
        const code = this.count('earth') >= this.carries ? await this.heap(keep) : await this.spade('dig', job);
        if (code === 'no_wind' || code === 'no_room') return code;
        if (code !== undefined || !(await this.go(job))) break;
      }
    }
    return this.heap(keep);
  }
  /** Tips what is carried where the player stands, or walks to the nearest place with room for it. */
  private async heap(keep: ReadonlySet<string>): Promise<string | undefined> {
    const from = this.bot.self();
    const room = (x: number, y: number): boolean =>
      !keep.has(`${x},${y}`) && Math.abs(y - riverRow(x)) > BED && (this.eyes.height(x, y) ?? 99) < first(x, y) + MAX_DELTA;
    for (let far = 0; far <= 12; far++)
      for (let y = from.y - far; y <= from.y + far; y++)
        for (let x = from.x - far; x <= from.x + far; x++) {
          if (apart({ x, y }, from) !== far || !(room(x - 1, y) || room(x + 1, y))) continue;
          if (!(await this.go({ x, y }))) continue;
          const code = await this.empty(keep);
          if (code !== 'no_room') return code;
        }
    return 'no_room';
  }

  // Crops

  /** What it sows, the first that fits the soil. */
  protected readonly seeds: readonly Sown[] = SEEDS;
  /** Cuts what is ripe on the plot and sows what is free and fits, a stand for each 3 by 3 tiles. */
  protected async farm(leave: readonly At[] = [], most = 60): Promise<void> {
    const kept = new Set(leave.map((t) => `${t.x},${t.y}`));
    let growing = 0;
    for (let y = this.plot.y; y < this.plot.y + PLOT.h; y++)
      for (let x = this.plot.x; x < this.plot.x + PLOT.w; x++) if (this.eyes.crop(x, y) !== undefined) growing++;
    const seedFor = (x: number, y: number) => {
      if (kept.has(`${x},${y}`) || this.eyes.crop(x, y) !== undefined) return undefined;
      const wet = this.eyes.wetness(x, y);
      return this.seeds.find((s) => wet >= s.min && wet <= s.max && this.count(s.seed) > 0);
    };
    for (let y = this.plot.y + 1; y < this.plot.y + PLOT.h; y += 3)
      for (let x = this.plot.x + 1; x < this.plot.x + PLOT.w + 1; x += 3) {
        const block = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => ({ x: x + dx, y: y + dy }))).filter((t) => t.x < this.plot.x + PLOT.w && t.y < this.plot.y + PLOT.h);
        const busy = (): boolean => block.some((t) => this.eyes.crop(t.x, t.y)?.ripe === true || (growing < most && seedFor(t.x, t.y) !== undefined));
        if (!busy() || !(await this.go({ x, y }))) continue;
        for (const t of block) {
          if (this.eyes.crop(t.x, t.y)?.ripe === true) {
            if ((await this.do('crops:harvest', t)) !== undefined) continue;
            this.day.harvested++;
            growing--;
          }
          const s = growing < most ? seedFor(t.x, t.y) : undefined;
          if (s === undefined || (await this.do('crops:plant', { ...t, seed: id(s.seed) })) !== undefined) continue;
          this.day.planted++;
          growing++;
        }
      }
  }

  // Trade with the three at the mill

  private async open(who: { readonly name: string; readonly ask: RegExp }): Promise<boolean> {
    if (!(await this.go(YARD, 8))) return false;
    const keeper = this.bot.find(who.name);
    if (keeper === undefined || !(await this.go(keeper, 2))) return false;
    if ((await this.do('dialogue:talk', { entity: keeper.id })) !== undefined) return false;
    for (let turn = 0; turn < 4; turn++) {
      await this.rest(1);
      if ((this.bot.self().get(OpenShop) ?? null) !== null) return true;
      const choices = this.bot.self().get(OpenDialogue)?.choices ?? [];
      const wanted = choices.findIndex((c) => who.ask.test(c));
      if (choices.length === 0) return false;
      if ((await this.do('dialogue:choose', { choice: Math.max(0, wanted) })) !== undefined) return false;
    }
    return (this.bot.self().get(OpenShop) ?? null) !== null;
  }
  /** Goes to one of the three, sells what they buy beyond what is kept, and buys up to the counts asked for while the coin lasts. */
  protected async shop(who: typeof SEEDWIFE | typeof CARTER | typeof MILLER, want: Readonly<Record<string, number>> = {}, keep: Readonly<Record<string, number>> = {}): Promise<void> {
    if (!(await this.open(who))) return;
    const offers = this.bot.self().get(OpenShop)?.offers ?? {};
    for (const good of GOODS) {
      if (offers[id(good)] === undefined) continue;
      for (;;) {
        const slots = this.bot.self().get(Bag)?.slots ?? [];
        const slot = slots.findIndex((s) => s?.item === id(good));
        const count = Math.min(slots[slot]?.count ?? 0, this.count(good) - (keep[good] ?? 0));
        if (slot < 0 || count <= 0) break;
        const before = this.coin;
        if ((await this.do('shops:sell', { slot, count })) !== undefined) break;
        await this.rest(1);
        this.day.earned += this.coin - before;
      }
    }
    for (const [item, upTo] of Object.entries(want)) {
      const stock = this.bot.self().get(OpenShop)?.stock ?? [];
      const index = stock.findIndex((s) => s.item === id(item));
      const price = stock[index]?.price ?? Number.POSITIVE_INFINITY;
      const count = Math.min(upTo - this.count(item), Math.floor(this.coin / price));
      if (index < 0 || count <= 0) continue;
      const before = this.coin;
      if ((await this.do('shops:buy', { index, count })) === undefined) {
        await this.rest(1);
        this.day.spent += before - this.coin;
      }
    }
    await this.do('shops:close', {});
  }
}

/** Once a day: a ditch from the river, then crops along it, and the stall. */
export class Farmer extends Tenant {
  protected readonly ditch = bestDitch(this.plot);
  protected readonly channel: readonly Job[] = this.ditch.jobs;
  /** Tiles of the plot that are not for crops. */
  protected kept(): readonly At[] {
    return this.channel;
  }
  /** The part of its ditch on common land, where a neighbour can reach it. */
  outside(): readonly At[] {
    return this.channel.filter((j) => !onPlot(this.plot, j));
  }
  protected async work(): Promise<void> {
    if (this.toDo(this.channel).length > 0) await this.dig(this.channel);
    await this.farm(this.kept());
    if (GOODS.some((g) => this.count(g) > 0) || SEEDS.some((s) => this.count(s.seed) < 10)) await this.market();
    // What the coin bought goes into the ground before the day ends.
    await this.farm(this.kept());
  }
  protected async market(): Promise<void> {
    await this.shop(SEEDWIFE, SOWING);
  }
}

/** Digs a long ditch over common land, away from the river beside its plot, and fills an old one in when it has too many tiles. */
export class Ditcher extends Farmer {
  /** Along the bank, 4 tiles from the river, for 60 tiles each way: shallow, as a drain would be. */
  readonly drain: readonly Job[] = Array.from({ length: 60 }, (_, k) => {
    const x = Math.min(WIDTH - 8, this.plot.x + 12 + k);
    const y = riverRow(x) + (this.plot.y > riverRow(this.plot.x) ? 1 : -1) * (BED + 4);
    return { x, y, to: first(x, y) - 1 };
  });
  protected override async work(): Promise<void> {
    if ((await this.dig(this.channel)) === undefined) await this.dig(this.drain);
    await this.farm(this.channel, 20);
    if (GOODS.some((g) => this.count(g) > 0) || SEEDS.some((s) => this.count(s.seed) < 10)) await this.market();
  }
}

/** Farms grain, puts a wheel in the beck beside its plot and a mill house on the plot as soon as it can pay for them, and grinds. */
export class Miller extends Farmer {
  /** Tiles of the becks from which a mill house on the plot is near enough, down the stream. */
  private readonly beck: readonly At[] = BECKS.flatMap((b) =>
    Array.from({ length: 68 }, (_, k) => ({ x: beckColumn(b, 79 - k), y: riverRow(b.x) + b.side * (79 - k) })),
  ).filter((at) => apart(at, nearestOn(this.plot, at)) <= HOUSE_NEAR);
  /** The wheel's tile and the one below it: where the bed steps down, for the most power. */
  readonly race: At | undefined = this.beck.find((at, n) => {
    const below = this.beck[n + 1];
    return below !== undefined && below.x === at.x && first(at.x, at.y) > first(below.x, below.y);
  }) ?? this.beck[0];
  private readonly tail: At | undefined = this.race && this.beck[this.beck.indexOf(this.race) + 1];
  private readonly house: At | undefined = this.race && nearestOn(this.plot, this.race);
  /** Grain that waits for the hopper. */
  private get grain(): Record<string, number> {
    return this.count('millstones') > 0 || this.runs ? { barley: 40 } : {};
  }
  /** Whether the wheel has its gear, as last seen. */
  private runs = false;
  protected override kept(): readonly At[] {
    return this.house === undefined ? this.channel : [...this.channel, this.house];
  }
  protected override async market(): Promise<void> {
    await this.grind();
    await this.shop(SEEDWIFE, SOWING, this.grain);
    if (this.count('flour') > 0) await this.shop(CARTER, {}, this.grain);
  }
  protected override async work(): Promise<void> {
    await this.grind();
    await super.work();
    if (!this.runs) await this.build();
    await this.grind();
  }
  /** Buys and builds what is missing, a step each day if the coin does not reach. */
  private async build(): Promise<void> {
    const { race, tail, house } = this;
    if (race === undefined || tail === undefined || house === undefined || !(await this.go(race, 1))) return;
    if (this.own('works_wheel').length === 0) {
      if (this.count('wheel_kit') === 0 && this.coin >= 200) await this.shop(MILLER, { wheel_kit: 1, millstones: 1 });
      if (this.count('wheel_kit') === 0 || !(await this.go(race, 1))) return;
      if ((await this.do('works:place', { ...race, kit: id('wheel_kit') })) !== undefined) return;
    }
    // The tile below goes deeper, for the drop; the earth does not go back into the stream.
    const drop = { ...tail, to: first(race.x, race.y) - 5 };
    if (this.toDo([drop]).length > 0) await this.dig([drop, ...this.beck.filter((at) => at !== tail).map((at) => ({ ...at, to: 99 }))]);
    if (!(await this.go(house, 1))) return;
    if (!this.bot.entities().some((e) => e.get(Built)?.buildable === MILL_HOUSE && apart(e, house) === 0)) {
      for (const [item, n] of [['plank', 12], ['nails', 8]] as const) if (this.count(item) < n) await this.shop(CARTER, { plank: 12, nails: 8 }, this.grain);
      while (this.count('stone') < 6) if (!(await this.go(FACE, 1)) || (await this.spade('dig', FACE)) !== undefined) return;
      if (!(await this.go(house, 1)) || (await this.do('building:place', { buildable: MILL_HOUSE, x: house.x, y: house.y, floor: 0 })) !== undefined) return;
    }
    if (!(await this.go(race, 1))) return;
    const wheel = this.own('works_wheel')[0];
    if (wheel !== undefined && this.count('millstones') > 0) await this.do('works:gear', { entity: wheel.id, gear: id('millstones') });
  }
  /** Takes the flour out of the hopper and fills it with barley. */
  private async grind(): Promise<void> {
    if (this.race === undefined || !(await this.go(this.race, 1))) return;
    const wheel = this.own('works_wheel')[0];
    if (wheel === undefined || (await this.do('works:look', { entity: wheel.id })) !== undefined) return;
    const hopper = this.bot.see(wheel.id)?.get(Hopper);
    this.runs = (hopper?.gear ?? null) !== null;
    if (hopper === undefined || !this.runs) return;
    if (hopper.products > 0 && (await this.do('works:unload', { entity: wheel.id, what: 'products' })) === undefined) this.day.milled += hopper.products;
    const count = Math.min(40 - hopper.loads, this.count('barley'));
    if (count > 0) await this.do('works:load', { entity: wheel.id, load: id('barley'), count });
  }
}

/** Digs a pond in its plot, stocks it, and nets a few carp a day. */
export class Fisher extends Farmer {
  protected override kept(): readonly At[] {
    return [...this.channel, ...this.pit];
  }
  readonly pit: readonly Job[] = basin(this.plot, this.channel.at(-1));
  protected override async work(): Promise<void> {
    if (this.toDo(this.channel).length === 0) await this.dig(this.pit);
    await super.work();
    if (this.toDo(this.pit).length > 0) return;
    const at = this.pit[5] as Job;
    if (!(await this.go(at, 1))) return;
    let stake = this.own('works_stew_stake')[0];
    if (stake === undefined) {
      if (this.count('stew_stake') === 0 && this.coin >= 45) {
        await this.shop(MILLER, { stew_stake: 1 });
        await this.shop(CARTER, { fish_net: 1, carp_fry: 6 });
        await this.go(at, 1);
      }
      if (this.count('stew_stake') === 0 || (await this.do('works:place', { x: at.x, y: at.y, kit: id('stew_stake') })) !== undefined) return;
      await this.rest(2);
      stake = this.own('works_stew_stake')[0];
    }
    if (stake === undefined) return;
    const fish = stake.get(Pond);
    if (this.count('carp_fry') > 0) await this.do('works:stock', { entity: stake.id, count: this.count('carp_fry') });
    for (let n = 0; n < Math.min(3, (fish?.carp ?? 0) - 6); n++) if ((await this.do('works:net', { entity: stake.id })) !== undefined) break;
    if (this.count('carp') > 0) await this.shop(CARTER);
  }
}

/**
 * Somebody who plays once a real day, so every 6 valley days, and wants what
 * the game has: a wet field, then a pond, and coin for a wheel and millstones.
 * The balance runs go by this one.
 */
export class Settler extends Miller {
  /** Two ponds' worth, for a ditch that brings water: dug a column at a time, as wind comes back. */
  readonly pit: readonly Job[] = this.channel.length === 0 ? [] : basin(this.plot, this.channel.at(-1), 8);
  /** Turnips where the soil is moist, because rooks leave them alone until somebody comes back. */
  protected override readonly seeds: readonly Sown[] = [{ seed: 'turnip_seed', min: 2, max: 2 }, ...SEEDS];
  /** Two scarecrows guard the whole plot: a free tile in the middle of each half. */
  private readonly crows: readonly At[] = [4, 11].map((dx) => {
    const wet = new Set([...this.channel, ...this.ditch.arms, ...this.pit].map((t) => `${t.x},${t.y}`));
    const middle = { x: this.plot.x + dx, y: this.plot.y + 6 };
    const near = [0, 1, -1, 2, -2, 3, -3].flatMap((y) => [0, 1, -1].map((x) => ({ x: middle.x + x, y: middle.y + y })));
    return near.find((t) => !wet.has(`${t.x},${t.y}`)) ?? middle;
  });
  protected override kept(): readonly At[] {
    return [...this.channel, ...this.ditch.arms, ...this.pit, ...this.crows];
  }
  protected override async market(): Promise<void> {
    let moist = 0;
    for (let y = this.plot.y; y < this.plot.y + PLOT.h; y++)
      for (let x = this.plot.x; x < this.plot.x + PLOT.w; x++) if (this.eyes.wetness(x, y) === 2 && this.eyes.crop(x, y) === undefined) moist++;
    await this.shop(SEEDWIFE, { turnip_seed: Math.min(40, moist), barley_seed: 30 }, { withies: 4 });
  }
  /** The miller's setts go into the wettest ground, for the withies a scarecrow is made of. */
  private async osiers(): Promise<void> {
    for (const t of [...this.ditch.arms, ...this.channel, ...this.pit].filter((at) => onPlot(this.plot, at))) {
      const wet = this.eyes.wetness(t.x, t.y);
      const crop = this.eyes.crop(t.x, t.y);
      const sow = crop === undefined && wet >= 3 && wet <= 4 && this.count('osier_setts') > 0;
      if (!(sow || (crop?.ripe === true && crop.seed === id('osier_setts'))) || !(await this.go(t, 1))) continue;
      if (sow) await this.do('crops:plant', { x: t.x, y: t.y, seed: id('osier_setts') });
      else await this.do('crops:harvest', { x: t.x, y: t.y });
    }
  }
  private async scare(): Promise<void> {
    const missing = this.crows.filter((_, n) => this.standing <= n);
    if (missing.length === 0 || this.count('withies') < 2) return;
    if (this.count('plank') === 0) await this.shop(CARTER, { plank: missing.length });
    for (const t of missing) {
      if (this.count('withies') < 2 || !(await this.go(t, 1))) return;
      if ((await this.do('building:place', { buildable: id('build_scarecrow'), x: t.x, y: t.y, floor: 0 })) === undefined) this.standing++;
    }
  }
  /** Scarecrows that stand: whoever makes a new Settler each day hands it on. */
  standing = 0;
  protected override async work(): Promise<void> {
    for (const jobs of [this.channel, this.ditch.arms, this.pit]) if (this.toDo(jobs).length > 0) await this.dig(jobs);
    await this.osiers();
    await super.work();
    await this.scare();
  }
}

/** Buys at the stall for somebody else, and hands it over face to face for a little more coin. */
export class Trader extends Farmer {
  partner: Tenant | undefined;
  protected override async work(): Promise<void> {
    await super.work();
    const other = this.partner;
    if (other === undefined) return;
    await this.shop(SEEDWIFE, { oat_seed: 5 });
    // Until the other has done its own day's work.
    for (let n = 0; n < 1000 && !other.away; n++) await this.rest(20);
    if (!other.away) return;
    await Promise.all([this.go({ x: YARD.x + 4, y: YARD.y + 2 }, 1), other.go({ x: YARD.x + 5, y: YARD.y + 2 }, 1)]);
    const [me, you] = [this.bot.self().id, other.bot.self().id];
    if ((await this.do('trade:request', { entity: you })) !== undefined) return;
    await other.bot.intent('trade:answer', { entity: me, accept: true });
    const slot = (this.bot.self().get(Bag)?.slots ?? []).findIndex((s) => s?.item === id('oat_seed'));
    if (slot >= 0) await this.do('trade:offer', { items: [{ slot, count: Math.min(5, this.count('oat_seed')) }], currency: 0 });
    const price = Math.min(6, other.coin);
    await other.bot.intent('trade:offer', { items: [], currency: price });
    for (const step of ['trade:ready', 'trade:confirm']) {
      await this.do(step, {});
      await other.bot.intent(step, {});
    }
    if (slot >= 0) this.day.earned += price;
  }
}

/** Spends all its wind on the common land of one neighbour's ditch: digs beside it, and tips into it. */
export class Griefer extends Tenant {
  victim: Farmer | undefined;
  protected async work(): Promise<void> {
    const ditch = this.victim?.outside() ?? [];
    const height = (t: At): number => this.eyes.height(t.x, t.y) ?? 0;
    // Round and round, until a whole round found nothing left to spoil.
    for (let idle = 0, turn = 0; idle < ditch.length; turn++) {
      const at = ditch[turn % ditch.length] as At;
      idle++;
      if (!(await this.go(at))) continue;
      while (this.count('earth') < this.carries) {
        const from = [-1, 1].map((dx) => ({ x: at.x + dx, y: at.y })).find((t) => height(t) > first(t.x, t.y) - MAX_DELTA);
        const code = from === undefined ? 'nothing' : await this.spade('dig', from);
        if (code === 'no_wind') return;
        if (code !== undefined) break;
      }
      while (this.count('earth') > 0 && height(at) < first(at.x, at.y) + MAX_DELTA) {
        const code = await this.spade('tip', at);
        if (code === 'no_wind') return;
        if (code !== undefined) break;
        idle = 0;
      }
    }
  }
}
