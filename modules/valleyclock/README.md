# valleyclock

The valley's own calendar and its weather. The engine saves no clock, so
this counts the time the server has run and keeps it over a restart.

```ts
import { valleyclock } from '#valleyclock';

modules: [[weather, {}], [valleyclock, {}]]
```

Each object of `content/seasons/` is one `season`'s table: the `weight` of
each kind of `weather`, or `clear`. Each object of `content/climates/` is
what one kind of `weather` does: it multiplies the `springs` and the
`becks`, sets the `seepage` and makes the `soil` wetter or drier. Weather
without one, such as mist, does nothing.

## Config

| Field | Default | Meaning |
|-------|---------|---------|
| `hourMs` | 600000 | One valley hour. |
| `saveMs` | 10000 | How often the clock is saved. |

## Rules

6 valley hours are a watch, 24 a day, 7 days a season, 4 seasons a year.
A new valley begins at hour 0 of the first day of spring. Time the server
is stopped does not count.

The clock is one record in the module's store, written every `saveMs` and
as each hour strikes. After a stop or a crash it is at most `saveMs` behind.

The weather of a watch is rolled one watch ahead from its season's table
and saved, so what was forecast is what comes, also after a restart. A new
valley begins with a clear watch. As a watch begins its weather is set on
every map that has the `weather` property, which must name one fixed kind
(`"clear"`), or the weather module would change it by itself. An admin's
`weather:set` holds until the next watch, or a restart.

The soil stays wetter for 2 valley hours after rain ends on a map. The
moment it last rained is saved with the clock.

Each watch is rolled with a generator of its own, from a seed the valley
draws once and the watch's number: the world's own generator begins again
at every start of the server and would repeat itself.

## API (`ctx.use('valleyclock')`)

`now()` is the time stamp to save; `time()` is the calendar; `onHour`,
`onWatch` and `onDay` call back as each begins; `pass(hours)` moves on;
`forecast()` is the weather now and the next watch's;
`effects(instance)` is what the weather on a map does.
What must happen exactly once each hour saves the hour it did last with
its own data, as the crops do, and compares it with `time().hours`.

## Command

`valleyclock:clock [hours]` (admin) shows the clock and the forecast, or moves the clock on: every
hour passed strikes, and the crops grow through them with the water as it
is. The water itself does not run on.

## Browser API

`now()`: the time, the weather's name and whether the soil is wetter or
drier for it, from the `valleyclock:now` event.
