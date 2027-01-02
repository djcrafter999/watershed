import { audio } from '@flagstone-engine/audio';
import { building } from '@flagstone-engine/building';
import { chat } from '@flagstone-engine/chat';
import { dialogue } from '@flagstone-engine/dialogue';
import { flags } from '@flagstone-engine/flags';
import { inventory } from '@flagstone-engine/inventory';
import { npc } from '@flagstone-engine/npc';
import { particles } from '@flagstone-engine/particles';
import { quests } from '@flagstone-engine/quests';
import { defineGame } from '@flagstone-engine/schema';
import { shops } from '@flagstone-engine/shops';
import { trade } from '@flagstone-engine/trade';
import { weather } from '@flagstone-engine/weather';
import { ground } from '#ground';
import { valleyclock } from '#valleyclock';
import { water } from '#water';
import { crops } from '#crops';
import { survey } from '#survey';
import { away } from '#away';
import { effects } from '#effects';
import { sound } from '#sound';
import { people } from '#people';
import { places } from '#places';
import { tenancy } from '#tenancy';
import { mill } from '#mill';
import { lessons } from '#lessons';
import { hud } from '#hud';
import { works } from '#works';
import { board } from '#board';

export default defineGame({
  id: 'watershed',
  name: 'Watershed',
  version: '0.1.0',
  tileSize: 32,
  startMap: 'watershed:wend_valley',
  // The doorstep of Sallow Mill.
  startPosition: { x: 260, y: 198 },
  // A window of 1280 to 1400 pixels shows 44 tiles: with the default of 16 its edges stay dark.
  viewRadius: 24,
  player: { sprite: 'watershed:tenant_1', speedMs: 200 },
  // Listed one by one: kit-rpg would bring in modules this game turns off (docs/engine-notes.md).
  // Names and speech as large as the text in windows. Nothing here is dark, so every name may stand above rain and water.
  mapText: { names: 14, floating: 14, aboveDark: 'all' },
  modules: [
    [flags, {}],
    [inventory, { currency: { name: 'coin', sprite: 'watershed:items' }, groundSprite: 'watershed:items' }],
    [npc, { factions: {} }],
    [chat, { global: false }],
    [dialogue, {}],
    [quests, {}],
    [shops, {}],
    [trade, {}],
    [building, { requirePlot: true }],
    [weather, {}],
    [particles, {}],
    [audio, {}],
    [ground, {}],
    [valleyclock, {}],
    [water, {}],
    [crops, {}],
    [people, {}],
    [places, {}],
    [away, {}],
    [tenancy, {}],
    [survey, {}],
    [works, {}],
    [board, {}],
    [mill, {}],
    [lessons, {}],
    [hud, {}],
    [effects, {}],
    [sound, {}],
  ],
});
