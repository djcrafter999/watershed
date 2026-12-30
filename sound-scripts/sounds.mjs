/**
 * The valley's tools, works, creatures, water and rain, all synthesized.
 *   node sound-scripts/sounds.mjs      -> data/audio-out/<id>.wav
 */
import { BELL, bandpass, buffer, highpass, hz, lowpass, mix, noise, normalize, partials, RATE, reverb, rng, seamless, shape, voice, wav } from './lib/synth.mjs';

const out = (id, buf, peak) => wav(`data/audio-out/${id}.wav`, normalize(buf, peak));
/** A loop: rendered a second longer, with the end folded over the start. */
const loop = (id, seconds, make, peak) => out(id, seamless(make(seconds + 1), 1), peak);
/** Small drops at random times: short high tones. */
const drops = (buf, seed, each, low, high, gain) => {
  const r = rng(seed);
  const seconds = buf.length / RATE;
  for (let t = 0; t < seconds - 0.2; t += (each * (r() + 1.2)) / 1.2) {
    const f = low + ((r() + 1) / 2) * (high - low);
    partials(buf, t, f, [[1, 1, 0.03], [1.5, 0.3, 0.015]], { gain: gain * (0.5 + (r() + 1) / 4) });
  }
  return buf;
};

// Water, from a trickle to a roar.
loop('snd_water_trickle', 9, (s) => {
  const b = lowpass(bandpass(noise(s, 21), 1900, 0.8), 3200);
  shape(b, (t) => 0.3 + 0.1 * Math.sin(t * 5.3) * Math.sin(t * 1.7));
  return drops(b, 22, 0.075, 700, 2100, 0.22);
}, 0.4);
loop('snd_water_run', 10, (s) => {
  const b = lowpass(bandpass(noise(s, 23), 520, 0.5), 1700);
  const over = bandpass(noise(s, 24), 1500, 2.5);
  mix(b, shape(over, (t) => 0.3 + 0.25 * Math.sin(t * 6.7) * Math.sin(t * 2.1)), 0, 0.7);
  return drops(b, 25, 0.12, 500, 1400, 0.14);
}, 0.5);
loop('snd_water_roar', 11, (s) => {
  const b = lowpass(noise(s, 26, 'brown'), 420);
  mix(b, lowpass(bandpass(noise(s, 27), 800, 0.4), 2600), 0, 0.5);
  return shape(b, (t) => 0.85 + 0.15 * Math.sin(t * 1.1) * Math.sin(t * 0.37));
}, 0.6);

// Rain on grass and leaves.
loop('snd_rain_loop', 10, (s) => {
  const b = highpass(lowpass(noise(s, 31), 5200), 900);
  shape(b, (t) => 0.35 + 0.05 * Math.sin(t * 0.9));
  return drops(b, 32, 0.05, 1500, 3200, 0.1);
}, 0.35);
loop('snd_downpour_loop', 11, (s) => {
  const b = highpass(lowpass(noise(s, 33), 4200), 350);
  mix(b, lowpass(noise(s, 34, 'brown'), 300), 0, 0.5);
  return shape(b, (t) => 0.8 + 0.12 * Math.sin(t * 0.8) * Math.sin(t * 0.31));
}, 0.5);

// Tools. Each has a few takes, so that a long ditch does not tick like a clock.
[[41, 700, 0.9], [42, 820, 1], [43, 610, 1.1]].forEach(([seed, cut, slow], n) => {
  const b = buffer(0.6);
  // The blade bites, the clod lifts and lands.
  mix(b, shape(bandpass(noise(0.16, seed), cut * 2, 0.8), (t) => Math.min(1, t / 0.01) * Math.exp(-t * 26 * slow)), 0, 1);
  mix(b, shape(lowpass(noise(0.2, seed + 10), 260), (t) => Math.exp(-t * 34)), 0.02, 1.6);
  mix(b, shape(lowpass(noise(0.22, seed + 20), cut), (t) => Math.exp(-t * 28)), 0.24 * slow, 0.55);
  out(`snd_spade_dig_${n + 1}`, b, 0.6);
});
[[51, 1], [52, 1.12]].forEach(([seed, fast], n) => {
  const b = buffer(0.9);
  // Earth slides off, then the heap settles.
  mix(b, shape(lowpass(bandpass(noise(0.5, seed), 900, 0.5), 1600), (t) => Math.sin(Math.PI * Math.min(1, t * 2)) ** 1.5), 0, 0.8);
  for (const [t, g] of [[0.18, 0.7], [0.3, 1], [0.43, 0.6]]) mix(b, shape(lowpass(noise(0.2, seed + 10 + Math.round(t * 100)), 240), (u) => Math.exp(-u * 30)), t / fast, g * 1.6);
  out(`snd_barrow_tip_${n + 1}`, b, 0.6);
});
{ // The gate: a wet board drawn up between two posts, and the knock as it stops.
  const b = buffer(1.6);
  let phase = 0;
  const r = rng(61);
  let grit = 0;
  for (let i = 0; i < 1.05 * RATE; i++) {
    const t = i / RATE;
    grit += (r() - grit) * 0.002;
    phase += (Math.PI * 2 * (150 + 60 * t + 900 * grit)) / RATE;
    const stick = Math.max(0, Math.sin(phase)) ** 6;
    b[i] += stick * Math.sin(Math.PI * Math.min(1, t / 1.05)) * 0.5;
  }
  bandpass(b, 620, 1.2);
  mix(b, shape(lowpass(noise(0.2, 62), 380), (t) => Math.exp(-t * 38)), 1.05, 0.9);
  out('snd_sluice_creak', reverb(b, { wet: 0.12, size: 0.8 }), 0.55);
}
{ // A third of a turn: the axle groans, and two paddles slap the water.
  const b = buffer(1.5);
  partials(b, 0.02, 98, [[1, 0.5, 0.3], [2.7, 0.22, 0.2], [4.1, 0.1, 0.12]], { gain: 0.5, attack: 0.1 });
  for (const [t, seed] of [[0.22, 71], [0.86, 72]]) {
    mix(b, shape(bandpass(noise(0.45, seed), 780, 0.7), (u) => Math.min(1, u / 0.02) * Math.exp(-u * 11)), t, 0.7);
    partials(b, t, 150, [[1, 0.5, 0.05], [1.8, 0.2, 0.03]], { gain: 0.5 });
  }
  out('snd_wheel_turn', b, 0.45);
}
{ // The heron: one harsh, falling croak and a shorter one.
  const b = buffer(1.3);
  for (const [t, len, from] of [[0, 0.42, 330], [0.58, 0.28, 300]]) {
    let phase = 0;
    const start = Math.round(t * RATE);
    const n = Math.round(len * RATE);
    const r = rng(81 + Math.round(t * 10));
    let rough = 0;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      rough += (r() - rough) * 0.05;
      phase += (Math.PI * 2 * (from - 90 * u + 260 * rough)) / RATE;
      const saw = ((phase / Math.PI) % 2) - 1;
      b[start + i] += saw * Math.sin(Math.PI * u) ** 0.6 * (0.7 + 0.3 * Math.sin(i / 90));
    }
  }
  const nose = bandpass(Float32Array.from(b), 1150, 1.4);
  out('snd_heron_call', reverb(mix(nose, lowpass(b, 700), 0, 0.3), { wet: 0.2, size: 1.3 }), 0.55);
}
{ // The sickle: two strokes through dry stalks.
  const b = buffer(0.7);
  for (const [t, seed] of [[0, 91], [0.24, 92]]) {
    mix(b, shape(highpass(noise(0.2, seed), 2400), (u) => Math.sin(Math.PI * Math.min(1, u / 0.18)) ** 2), t, 0.6);
    mix(b, shape(bandpass(noise(0.12, seed + 5), 1300, 1.2), (u) => Math.exp(-u * 45)), t + 0.1, 0.8);
  }
  out('snd_harvest_cut', b, 0.45);
}
{ // Two coins on a counter.
  const b = buffer(1);
  for (const [t, f, g] of [[0, 3150, 0.5], [0.07, 3720, 0.4]]) partials(b, t, f, [[1, 0.6, 0.14], [1.52, 0.35, 0.09], [2.31, 0.2, 0.05]], { gain: g, attack: 0.001 });
  out('snd_coin', reverb(b, { wet: 0.12, size: 0.6 }), 0.4);
}
{ // A pin through paper into a board.
  const b = buffer(0.6);
  mix(b, shape(bandpass(noise(0.14, 101), 3200, 1), (t) => (0.6 + 0.4 * Math.sin(60 * t)) * Math.exp(-t * 22)), 0, 0.4);
  mix(b, shape(lowpass(noise(0.12, 102), 900), (t) => Math.exp(-t * 55)), 0.1, 1.1);
  partials(b, 0.1, 210, [[1, 0.6, 0.05], [2.4, 0.2, 0.03]], { gain: 0.6 });
  out('snd_notice_pin', b, 0.5);
}
{ // The mill's bell, rung five times in a hurry. Its G is the tune's own key.
  const b = buffer(9.5);
  for (let n = 0; n < 5; n++) {
    partials(b, n * 0.62, hz('G4') * 0.995, BELL, { gain: n % 2 === 0 ? 0.42 : 0.34 });
    mix(b, shape(lowpass(noise(0.1, 111 + n), 1400), (t) => Math.exp(-t * 70)), n * 0.62, 0.35);
  }
  voice(b, 0, 3.4, hz('G2'), { gain: 0.03, attack: 0.4, release: 2 });
  out('snd_flood_bell', reverb(b, { size: 1.5, wet: 0.3 }), 0.8);
}
