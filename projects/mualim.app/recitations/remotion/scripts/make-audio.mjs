// Synthesizes the launch film's music bed and sound effects into public/audio.
// Everything is generated from oscillators and noise, no sample library.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SR = 48000;
const OUT = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "public",
  "audio",
);
mkdirSync(OUT, { recursive: true });

// ---------------------------------------------------------------- primitives
const dist = () => Math.random() * 2 - 1;

/** One-pole lowpass, cutoff in Hz. */
const onepole = (cutoff) => {
  let y = 0;
  const a = 1 - Math.exp((-2 * Math.PI * cutoff) / SR);
  return (x) => (y += a * (x - y));
};

/** RBJ biquad with time-varying coefficients. */
const biquad = (type, freqFn, q = 0.707) => {
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0,
    b0 = 1,
    b1 = 0,
    b2 = 0,
    a1 = 0,
    a2 = 0,
    n = 0;
  return (x) => {
    if (n++ % 32 === 0) {
      const f = Math.min(freqFn(n / SR), SR * 0.45);
      const w = (2 * Math.PI * f) / SR;
      const alpha = Math.sin(w) / (2 * q);
      const cos = Math.cos(w);
      let a0;
      if (type === "lp") {
        b0 = (1 - cos) / 2;
        b1 = 1 - cos;
        b2 = b0;
      } else if (type === "hp") {
        b0 = (1 + cos) / 2;
        b1 = -(1 + cos);
        b2 = b0;
      } else {
        b0 = alpha;
        b1 = 0;
        b2 = -alpha;
      }
      a0 = 1 + alpha;
      a1 = -2 * cos;
      a2 = 1 - alpha;
      b0 /= a0;
      b1 /= a0;
      b2 /= a0;
      a1 /= a0;
      a2 /= a0;
    }
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
};

const adsr = (t, dur, a, d, s, r) => {
  if (t < 0 || t > dur) return 0;
  if (t < a) return t / a;
  if (t < a + d) return 1 - (1 - s) * ((t - a) / d);
  if (t < dur - r) return s;
  return s * Math.max(0, (dur - t) / r);
};

/** Cheap Schroeder-style space: parallel combs into allpasses. */
const space = (input, wet = 0.3, decay = 0.55) => {
  const combs = [0.0297, 0.0371, 0.0411, 0.0437].map((d) => ({
    buf: new Float32Array(Math.round(d * SR)),
    i: 0,
    lp: 0,
  }));
  const aps = [0.005, 0.0017].map((d) => ({
    buf: new Float32Array(Math.round(d * SR)),
    i: 0,
  }));
  const out = new Float32Array(input.length);
  for (let n = 0; n < input.length; n++) {
    const x = input[n] * 0.25;
    let acc = 0;
    for (const c of combs) {
      const y = c.buf[c.i];
      c.lp = y * 0.75 + c.lp * 0.25;
      c.buf[c.i] = x + c.lp * decay;
      c.i = (c.i + 1) % c.buf.length;
      acc += y;
    }
    for (const a of aps) {
      const y = a.buf[a.i];
      a.buf[a.i] = acc + y * 0.5;
      a.i = (a.i + 1) % a.buf.length;
      acc = y - acc * 0.4;
    }
    out[n] = input[n] * (1 - wet) + acc * wet;
  }
  return out;
};

const normalize = (b, peak = 0.7) => {
  let max = 0;
  for (const ch of b) for (const v of ch) max = Math.max(max, Math.abs(v));
  const g = max > 0 ? peak / max : 1;
  for (const ch of b) for (let i = 0; i < ch.length; i++) ch[i] *= g;
  return b;
};

const stereo = (n) => [new Float32Array(n), new Float32Array(n)];

const writeWav = (name, [L, R]) => {
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(n * 4, 40);
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (const ch of [L, R]) {
      const v = Math.max(-1, Math.min(1, ch[i]));
      buf.writeInt16LE(Math.round(v * 32767), o);
      o += 2;
    }
  }
  writeFileSync(join(OUT, name), buf);
  console.log(`  ${name}  ${(n / SR).toFixed(2)}s`);
};

// ---------------------------------------------------------------------- music
const bpm = 84;
const beat = 60 / bpm;
const bar = beat * 4;
const BARS = 25;
const DUR = BARS * bar;
const NM = Math.round(DUR * SR);

const hz = (semisFromA4) => 440 * Math.pow(2, semisFromA4 / 12);
// D3 = 14 semitones below A4
const note = (name) => {
  const map = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  const base = map[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  return hz(base + (Number(m[3]) - 4) * 12);
};

const chords = [
  ["D3", "F3", "A3", "D4"],
  ["Bb2", "D3", "F3", "Bb3"],
  ["F2", "A2", "C3", "F3"],
  ["C3", "E3", "G3", "C4"],
  ["D3", "F3", "A3", "D4"],
  ["Bb2", "D3", "F3", "Bb3"],
  ["F2", "A2", "C3", "F3"],
  ["C3", "E3", "G3", "C4"],
  ["D3", "F3", "A3", "D4"],
  ["Bb2", "D3", "F3", "Bb3"],
  ["F2", "A2", "C3", "F3"],
  ["A2", "C3", "E3", "A3"],
  ["D3", "F3", "A3", "D4"],
];

const musicL = new Float32Array(NM);
const musicR = new Float32Array(NM);
const padBus = new Float32Array(NM);
const arpBus = new Float32Array(NM);
const percBus = new Float32Array(NM);

// pads: two bars per chord
const padLen = bar * 2;
chords.forEach((chord, ci) => {
  const start = Math.round(ci * padLen * SR);
  const len = Math.round((padLen + 1.6) * SR);
  for (const [vi, name] of chord.entries()) {
    const f = note(name);
    const det = [1, 1.0035, 0.9967][vi % 3];
    for (let i = 0; i < len; i++) {
      const t = i / SR;
      const idx = start + i;
      if (idx >= NM) break;
      const e = adsr(t, len / SR, 1.4, 0.6, 0.8, 2.2);
      const ph = 2 * Math.PI * f * det * t;
      const v =
        (Math.sin(ph) * 0.6 +
          Math.sin(ph * 2) * 0.12 +
          Math.sin(ph * 0.5) * 0.18) *
        e *
        0.055;
      padBus[idx] += v;
    }
  }
  // sub
  const sub = note(chord[0]) / 2;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const idx = start + i;
    if (idx >= NM) break;
    const e = adsr(t, len / SR, 1.8, 1.0, 0.7, 2.5);
    padBus[idx] += Math.sin(2 * Math.PI * sub * t) * e * 0.09;
  }
});

// arpeggio motif
const arpPattern = [0, 2, 1, 3, 2, 1, 3, 2];
const step = beat / 2;
for (let s = 0; s * step < DUR; s++) {
  const chord =
    chords[Math.min(chords.length - 1, Math.floor((s * step) / padLen))];
  const deg = arpPattern[s % arpPattern.length];
  const f = note(chord[deg % chord.length]) * 2;
  const start = Math.round(s * step * SR);
  const vel = 0.5 + 0.5 * Math.sin((s * Math.PI) / 8) ** 2;
  for (let i = 0; i < SR * 0.9; i++) {
    const idx = start + i;
    if (idx >= NM) break;
    const t = i / SR;
    const e = Math.exp(-t * 6) * Math.min(1, t * 400);
    arpBus[idx] += Math.sin(2 * Math.PI * f * t) * e * 0.05 * vel;
  }
}

// frame-drum pulse on beat 1 and the and of 3, shaker on eighths
for (let b = 0; b * bar < DUR; b++) {
  for (const at of [0, 2.5]) {
    const start = Math.round((b * bar + at * beat) * SR);
    for (let i = 0; i < SR * 0.6; i++) {
      const idx = start + i;
      if (idx >= NM) break;
      const t = i / SR;
      const env = Math.exp(-t * 14) * (1 - Math.exp(-t * 900));
      const f = 92 - 40 * Math.min(1, t * 3);
      percBus[idx] += Math.sin(2 * Math.PI * f * t) * env * 0.16;
    }
  }
  const sh = onepole(7000);
  for (let s = 0; s < 8; s++) {
    const start = Math.round((b * bar + (s * beat) / 2) * SR);
    const v = s % 2 === 0 ? 0.5 : 0.28;
    for (let i = 0; i < SR * 0.05; i++) {
      const idx = start + i;
      if (idx >= NM) break;
      const t = i / SR;
      percBus[idx] += sh(dist()) * Math.exp(-t * 90) * 0.035 * v;
    }
  }
}

const padWet = space(padBus, 0.35, 0.62);
const arpWet = space(arpBus, 0.45, 0.55);
for (let i = 0; i < NM; i++) {
  // slow filter breathing over the pad
  const lfo = 0.5 + 0.5 * Math.sin((i / SR) * 0.18);
  const v = padWet[i] * (0.6 + 0.4 * lfo) + arpWet[i] + percBus[i];
  musicL[i] = v;
  musicR[i] =
    padWet[i] * (0.6 + 0.4 * lfo) +
    arpWet[Math.min(NM - 1, i + 240)] +
    percBus[i];
}

const music = normalize([musicL, musicR], 0.5);
writeWav("music-bed.wav", music);

// ------------------------------------------------------------------------ sfx
const sfx = (name, dur, fn, peak = 0.75) => {
  const n = Math.round(dur * SR);
  const [L, R] = stereo(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const [l, r] = fn(t, i, n);
    L[i] = l;
    R[i] = r;
  }
  writeWav(name, normalize([L, R], peak));
};

// deep impact
sfx("impact.wav", 2.4, (t) => {
  const env = Math.exp(-t * 2.2) * (1 - Math.exp(-t * 400));
  const sub = Math.sin(2 * Math.PI * (58 - 26 * Math.min(1, t * 2)) * t) * env;
  const crack = onepole(1800)(dist()) * Math.exp(-t * 26) * 0.7;
  const v = sub * 0.9 + crack;
  return [v, v];
});

// rise into a hit
sfx(
  "riser.wav",
  2.6,
  (t) => {
    const p = t / 2.6;
    const bp = biquad("bp", () => 300 + 5200 * p * p, 1.4);
    const n = bp(dist()) * p * p;
    const tone = Math.sin(2 * Math.PI * (180 + 700 * p * p) * t) * p * p * 0.25;
    const v = n * 0.8 + tone;
    return [v, v * 0.92];
  },
  0.6,
);

// airy transition whoosh
sfx(
  "whoosh.wav",
  1.1,
  (t) => {
    const p = t / 1.1;
    const bp = biquad("bp", () => 240 + 3400 * Math.sin(Math.PI * p) ** 2, 0.9);
    const env = Math.sin(Math.PI * p) ** 2;
    const v = bp(dist()) * env;
    return [v, onepole(9000)(v) * 0.9];
  },
  0.5,
);

// gold chime
sfx(
  "chime.wav",
  3.2,
  (t) => {
    const partials = [
      [1, 1],
      [2.01, 0.4],
      [2.99, 0.22],
      [4.21, 0.12],
      [5.4, 0.06],
    ];
    const f0 = 660;
    let v = 0;
    for (const [m, a] of partials)
      v +=
        Math.sin(2 * Math.PI * f0 * m * t) * Math.exp(-t * (1.6 + m * 0.5)) * a;
    const shimmer = onepole(12000)(dist()) * Math.exp(-t * 6) * 0.05;
    return [v * 0.5 + shimmer, v * 0.45 + shimmer];
  },
  0.55,
);

// ui tick
sfx(
  "tick.wav",
  0.09,
  (t) => {
    const env = Math.exp(-t * 120);
    const v =
      Math.sin(2 * Math.PI * 2100 * t) * env * 0.6 +
      onepole(9000)(dist()) * env * 0.4;
    return [v, v];
  },
  0.4,
);

// soft click
sfx(
  "click.wav",
  0.12,
  (t) => {
    const env = Math.exp(-t * 90);
    const v = biquad("bp", () => 1400, 1.2)(dist()) * env;
    return [v, v];
  },
  0.35,
);

// sparkle cluster
sfx(
  "shimmer.wav",
  2.0,
  (t) => {
    let v = 0;
    for (let k = 0; k < 9; k++) {
      const f = 1200 * Math.pow(1.19, k);
      const at = k * 0.06;
      if (t > at)
        v +=
          Math.sin(2 * Math.PI * f * (t - at)) * Math.exp(-(t - at) * 5) * 0.08;
    }
    return [v, v * 0.8];
  },
  0.45,
);

// downward tone for the offline beat
sfx(
  "drop.wav",
  1.4,
  (t) => {
    const f = 520 * Math.exp(-t * 1.6) + 60;
    const env = Math.exp(-t * 2.4);
    const v = Math.sin(2 * Math.PI * f * t) * env * 0.6;
    return [v, v];
  },
  0.45,
);

// warm resolve for the end card
sfx(
  "resolve.wav",
  4.0,
  (t) => {
    const env = (1 - Math.exp(-t * 8)) * Math.exp(-t * 0.8);
    let v = 0;
    for (const [f, a] of [
      [146.8, 1],
      [220, 0.7],
      [293.7, 0.5],
      [440, 0.3],
      [587.3, 0.16],
    ]) {
      v += Math.sin(2 * Math.PI * f * t) * a;
    }
    return [v * env * 0.18, v * env * 0.18];
  },
  0.5,
);
