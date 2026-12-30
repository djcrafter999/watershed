/**
 * One tune for the valley, twice: plucked and piped at a walk in fair
 * weather, and slower and lower on reeds and low strings in rain.
 *   node sound-scripts/music.mjs      -> data/audio-out/mus_*.wav
 */
import { bandpass, buffer, deg, hz, MAJOR, mix, noise, normalize, partials, play, reverb, seamless, triad, voice, wav } from './lib/synth.mjs';

// [degree, beats] for each bar of three, and the root of its chord.
const WALK = {
  melody: [
    [[1, 1], [3, 1], [5, 1]], [[6, 2], [5, 1]], [[3, 1], [5, 1], [3, 1]], [[2, 3]],
    [[1, 1], [2, 1], [3, 1]], [[5, 2], [3, 1]], [[2, 1], [3, 1], [2, 1]], [[1, 3]],
  ],
  chords: [1, 4, 1, 5, 6, 1, 5, 1],
};
const RIVER = {
  melody: [
    [[5, 2], [6, 1]], [[8, 2], [6, 1]], [[5, 1], [6, 1], [5, 1]], [[3, 3]],
    [[4, 2], [3, 1]], [[2, 1], [3, 1], [5, 1]], [[3, 2], [2, 1]], [[2, 3]],
  ],
  chords: [1, 4, 1, 6, 4, 1, 5, 5],
};
/** The tune breathes: eight bars of chords alone. */
const REST = { melody: Array.from({ length: 8 }, () => [[null, 3]]), chords: [1, 6, 4, 5, 1, 6, 5, 1] };
const PLUCK = [[1, 0.6, 0.42], [2, 0.3, 0.24], [3, 0.16, 0.14], [4, 0.08, 0.08], [5, 0.04, 0.05]];
const REED = [[1, 1], [2, 0.42], [3, 0.5], [4, 0.16], [5, 0.2], [7, 0.08]];
const LOW = [[1, 1], [2, 0.5], [3, 0.24], [4, 0.1]];
const pluck = (b, t, f, gain) => partials(b, t, f, PLUCK, { gain, attack: 0.003 });

const cue = (id, sections, bpm, parts, room) => {
  const b = buffer(play(sections, bpm) + 3);
  play(sections, bpm, parts(b));
  reverb(b, room);
  wav(`data/audio-out/${id}.wav`, normalize(seamless(b, 3), 0.7, 0.5));
};

const G3 = hz('G3');
cue('mus_valley_day', [WALK, RIVER, WALK, REST], 84, (b) => ({
  note: (t, d, s) => {
    if (d === null) return;
    pluck(b, t, deg(d, MAJOR, G3) * 2, 0.3);
    // The reed joins in for the longer notes only, a little behind.
    if (s > 1) voice(b, t + 0.03, s * 0.8, deg(d, MAJOR, G3) * 2, { harmonics: REED, gain: 0.045, attack: 0.09, release: 0.25, vibrato: 0.004 });
  },
  bar: (t, root, beat) => {
    const [x, y, z] = triad(root);
    pluck(b, t, deg(x, MAJOR, G3) / 2, 0.3);
    pluck(b, t + beat, deg(y, MAJOR, G3), 0.13);
    pluck(b, t + beat * 1.5, deg(z, MAJOR, G3), 0.1);
    pluck(b, t + 2 * beat, deg(x + 7, MAJOR, G3), 0.12);
  },
}), { wet: 0.28, size: 1.2 });

const D3 = hz('D3');
cue('mus_valley_rain', [WALK, REST, RIVER, REST], 60, (b) => {
  // Something soft and dark behind it.
  mix(b, bandpass(noise(b.length / 44100, 201), 240, 0.6), 0, 0.02);
  return {
    note: (t, d, s) => {
      if (d === null) return;
      voice(b, t, s * 0.85, deg(d, MAJOR, D3), { harmonics: REED, gain: 0.09, attack: 0.16, release: 0.45, vibrato: 0.004, vrate: 4.4 });
    },
    bar: (t, root, beat) => {
      const [x, y, z] = triad(root);
      voice(b, t, beat * 2.7, deg(x, MAJOR, D3) / 2, { harmonics: LOW, gain: 0.08, attack: 0.5, release: 0.9, vibrato: 0.002 });
      pluck(b, t + beat, deg(y, MAJOR, D3), 0.13);
      pluck(b, t + 2 * beat, deg(z, MAJOR, D3), 0.11);
    },
  };
}, { wet: 0.36, size: 1.6 });
