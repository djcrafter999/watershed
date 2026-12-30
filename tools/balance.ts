import { startGame } from '@flagstone-engine/testkit';
import { idOf, openGame } from '../tests/support/game.ts';
import { Settler } from './tenants.ts';
import { DAY_TICKS, pass, welcome, worldEyes } from './tenants-world.ts';

/**
 * Seven real days of tenants who play once a day, which is every 6 valley
 * days (earlier issues). From the game's folder:
 *   node tools/balance.ts [visits]
 * Says when each could pay for a wheel kit and millstones, and what it did with its wind.
 */
const KIT = 200;
const visits = Number(process.argv[2] ?? 7);
/** Flats by the river and by a beck, and crofts. */
const homes = [2, 5, 10, 15, 22, 27, 33, 38, 41, 47, 53];

const world = await startGame(await openGame());
await world.advance({ ticks: 2 });
const eyes = worldEyes(world);
const books = homes.map((home) => ({ home, had: 0, spent: 0, earned: 0, paid: undefined as number | undefined, crows: 0 }));
for (let visit = 0; visit < visits; visit++) {
  const from = world.tick;
  const settlers: Settler[] = [];
  for (const { home, crows } of books) {
    const bot = await world.bot(`settler${home}`);
    await world.advance({ ticks: 2 });
    if (visit === 0) welcome(world, bot);
    const settler = new Settler(bot, eyes, home);
    settler.standing = crows;
    settlers.push(settler);
  }
  await world.advance({ ticks: 2 });
  const wind = (n: number): number => world.server.modules.use('tenancy').wind(idOf((settlers[n] as Settler).bot));
  await Promise.all(
    settlers.map(async (settler, n) => {
      const book = books[n] as (typeof books)[number];
      const before = wind(n);
      const day = await settler.visit();
      book.had += before;
      book.spent += before - wind(n);
      book.earned += day.earned;
      book.crows = settler.standing;
      const has = settler.count('wheel_kit') > 0 || settler.coin >= KIT;
      if (has) book.paid ??= visit;
      console.log(`visit ${visit} plot ${book.home}: wind ${before} to ${wind(n)}, coin ${settler.coin}, scarecrows ${settler.standing}, ${JSON.stringify(day)}`);
    }),
  );
  for (const settler of settlers) settler.bot.close();
  if (visit < visits - 1) pass(world, 6 * DAY_TICKS - (world.tick - from));
}
for (const { home, had, spent, earned, paid } of books)
  console.log(`plot ${home}: earned ${earned}, wheel kit and millstones ${paid === undefined ? 'not paid for' : `on real day ${paid + 1}`}, wind spent ${spent} of ${had} (${Math.round((100 * spent) / had)}%)`);
process.exit(0);
