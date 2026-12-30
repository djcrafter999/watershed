import type { EntityId } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import { type MapInstance, PlayerControlled, Position, Transient, Unsaved } from '@flagstone-engine/sim';
import { chunkOf } from '../ground/shared.ts';
import { Works } from '../works/shared.ts';
import { Water } from './flow.ts';
import { ChangesEvent, MAX_PAILS, PictureEvent, type WaterApi, waterModule } from './shared.ts';

export const water = defineServer(waterModule, (ctx): WaterApi => {
  const { config, world } = ctx;
  const ground = ctx.use('ground');
  const clock = ctx.use('valleyclock');
  const { store } = ctx;
  const waters = new Map<string, Water>();
  /** Chunks whose water changed since it was saved, by instance. */
  const unsaved = new Map<string, Set<number>>();
  const unsavedOf = (key: string): Set<number> => {
    const set = unsaved.get(key) ?? new Set();
    unsaved.set(key, set);
    return set;
  };
  const recordOf = (key: string, chunk: number): string => `water:${key}:${chunk}`;
  const parts = world.ticksFor(config.stepMs);
  /** Real milliseconds each tick's share of the last flow step took, by instance. Only shown, never a part of play. */
  const took = new Map<string, number[]>();

  const waterOf = (instance: MapInstance): Water | undefined => {
    const field = ground.field(instance);
    if (field === undefined) return undefined;
    const old = waters.get(instance.key);
    if (old?.field === field) return old;
    const made = new Water(field, Math.max(1, Math.round(60_000 / config.stepMs)));
    // A field that is new while the server runs is a map that was reset: its saved water goes too.
    for (let chunk = 0; chunk < field.chunks; chunk++) {
      if (old !== undefined) store.delete(recordOf(instance.key, chunk));
      const saved = old === undefined ? store.get(recordOf(instance.key, chunk)) : undefined;
      // A chunk without a record has never changed: it is as the map started.
      made.load(chunk, typeof saved === 'string' ? saved : (field.water[chunk] ?? ''));
    }
    waters.set(instance.key, made);
    return made;
  };

  ground.onNear((instance, player, chunks) => {
    const w = waterOf(instance);
    if (w === undefined) return;
    const wet = chunks.map((c): [number, string] => [c, w.picture(c)]).filter(([, tiles]) => tiles !== '');
    if (wet.length > 0) ctx.notify(PictureEvent, { chunks: wet }, [player]);
  });

  /** Notes which chunks changed, and sends each player the tiles near them that did. */
  const sendChanges = (instance: MapInstance, w: Water): void => {
    const { width, chunksWide } = w.field;
    const dirty = unsavedOf(instance.key);
    const texts = new Map<number, string>();
    const readers = new Map<number, readonly EntityId[]>();
    for (const i of w.takeChanged()) {
      const x = i % width;
      const y = (i - x) / width;
      const chunk = chunkOf(chunksWide, x, y);
      dirty.add(chunk);
      let to = readers.get(chunk);
      if (to === undefined) {
        to = ground.watchers(instance, chunk);
        readers.set(chunk, to);
      }
      if (to.length > 0) texts.set(chunk, (texts.get(chunk) ?? '') + w.packed(i));
    }
    const byPlayer = new Map<EntityId, [number, string][]>();
    for (const [chunk, text] of texts)
      for (const player of readers.get(chunk) ?? []) {
        const list = byPlayer.get(player) ?? [];
        list.push([chunk, text]);
        byPlayer.set(player, list);
      }
    for (const [player, chunks] of byPlayer) ctx.notify(ChangesEvent, { chunks }, [player]);
  };

  ctx.system({
    id: 'water:flow',
    after: ['valleyclock:tick', 'ground:load', 'ground:near'],
    run: (instance) => {
      const w = waterOf(instance);
      if (w === undefined) return;
      const part = (world.tick - 1) % parts;
      if (part === 0) w.sky = clock.effects(instance);
      const from = performance.now();
      w.part(part, parts);
      const times = took.get(instance.key) ?? [];
      times[part] = performance.now() - from;
      took.set(instance.key, times);
      // The earth is lost downstream.
      for (const i of w.takeWorn()) {
        const x = i % w.field.width;
        ground.wear(instance, x, (i - x) / w.field.width);
      }
      if (part === parts - 1) sendChanges(instance, w);
    },
  });

  const saveTicks = world.ticksFor(config.saveMs);
  const saveChunk = (instance: MapInstance, w: Water, chunk: number): void => {
    if (unsavedOf(instance.key).delete(chunk)) store.set(recordOf(instance.key, chunk), w.picture(chunk));
  };
  ctx.system({
    id: 'water:save',
    after: ['water:flow'],
    run: (instance) => {
      const w = waterOf(instance);
      if (w === undefined) return;
      // Each chunk has its own ticks in the minute, spread evenly.
      const k = (world.tick - 1) % saveTicks;
      const { chunks } = w.field;
      for (let c = Math.ceil((k * chunks) / saveTicks); c * saveTicks < (k + 1) * chunks; c++) saveChunk(instance, w, c);
    },
  });
  // ENGINE-GAP: https://github.com/djcrafter999/watershed/issues/8. A module is not told that the
  // server stops, but each player leaves when it does. Remove when the engine has a hook for a stop.
  ctx.onPlayerLeave((_instance, player) => {
    if (ctx.players().some((p) => p.entity !== player)) return;
    for (const instance of world.instances.list()) {
      const w = waters.get(instance.key);
      if (w === undefined) continue;
      sendChanges(instance, w);
      for (const chunk of [...unsavedOf(instance.key)]) saveChunk(instance, w, chunk);
    }
  });

  ctx.command({
    name: 'water:totals',
    role: 'admin',
    usage: '',
    description: 'Shows how much water, worked ground and saved change each map holds, and how long a flow step takes.',
    run: () => {
      const lines = world.instances.list().flatMap((instance) => {
        const w = waterOf(instance);
        if (w === undefined) return [];
        const { wetTiles, pails } = w.totals();
        const times = took.get(instance.key) ?? [];
        const step = times.reduce((sum, t) => sum + (t ?? 0), 0);
        const { entities } = instance;
        const saved = entities.with(Position).filter((id) => ![PlayerControlled, Transient, Unsaved].some((c) => entities.has(id, c)));
        return [
          `${instance.mapId}: ${wetTiles} wet tiles, ${pails} pails.`,
          `  Flow step: ${step.toFixed(1)} ms over ${parts} ticks, ${Math.max(0, ...times.filter(Number.isFinite)).toFixed(2)} ms in the slowest.`,
          `  Ground: ${w.field.looks.reduce((n, look) => n + (look === 0 ? 0 : 1), 0)} worked tiles.`,
          `  Saved: ${instance.tileOverrides().length} changed map tiles, ${saved.length} entities.`,
          `  Works: ${entities.with(Works).length}.`,
        ];
      });
      return { ok: true, output: lines.join('\n') };
    },
  });

  ctx.command({
    name: 'water:pour',
    role: 'admin',
    usage: '<player> <pails>',
    description: 'Puts this much water on the tile a player stands on.',
    run: ([name, text]) => {
      const player = ctx.findPlayer(name ?? '')?.entity;
      const instance = player === undefined ? undefined : world.instanceOf(player);
      const at = player === undefined ? undefined : instance?.entities.get(player, Position);
      const w = instance === undefined ? undefined : waterOf(instance);
      if (at === undefined || w === undefined) return { ok: false, output: 'No such player is on a map with water.' };
      const pails = Number(text);
      if (!Number.isInteger(pails) || pails < 0 || pails > MAX_PAILS) return { ok: false, output: `Give 0 to ${MAX_PAILS} pails.` };
      w.set(at.y * w.field.width + at.x, pails);
      return { ok: true, output: `${pails} pails at ${at.x}, ${at.y}.` };
    },
  });

  const at = (instance: MapInstance, x: number, y: number): { w: Water; i: number } | undefined => {
    const w = waterOf(instance);
    if (w === undefined || x < 0 || y < 0 || x >= w.field.width || y >= w.field.height) return undefined;
    return { w, i: y * w.field.width + x };
  };
  return {
    config,
    pails: (instance, x, y) => {
      const t = at(instance, x, y);
      return t?.w.pails[t.i] ?? 0;
    },
    flow: (instance, x, y) => {
      const t = at(instance, x, y);
      return t?.w.flow[t.i] ?? 0;
    },
    to: (instance, x, y) => {
      const t = at(instance, x, y);
      const j = t?.w.to(t.i) ?? -1;
      return t === undefined || j < 0 ? undefined : { x: j % t.w.field.width, y: Math.floor(j / t.w.field.width) };
    },
    runs: (instance, x, y) => {
      const t = at(instance, x, y);
      return t?.w.runs(t.i) ?? false;
    },
    tiles: (instance) => waterOf(instance)?.pails,
    setPails: (instance, x, y, pails) => {
      const t = at(instance, x, y);
      t?.w.set(t.i, pails);
    },
    raise: (instance, x, y, spits, notch = false) => {
      const t = at(instance, x, y);
      t?.w.raise(t.i, spits, notch);
    },
    restore: (instance, area) => waterOf(instance)?.restore(area),
    totals: (instance) => waterOf(instance)?.totals() ?? { wetTiles: 0, pails: 0, given: 0, taken: 0, seeped: 0, steps: 0 },
  };
});
