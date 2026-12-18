/**
 * Builds public/audio/soundtrack-master.wav by mixing:
 * 1. public/audio/music-bed.wav with exact ducking envelope (src/audio/cues.ts)
 * 2. All 9 Deepgram Odysseus voiceovers at exact VOICEOVER_SCHEDULES offsets
 * 3. Live cdn.mualim.app Quran recitations (Al-Alaq 96:1 + 3 Qaris on 1:1)
 * 4. All 62 SFX cues from Mixkit + Kenney CC0 + Remotion official pack
 *
 * Ensures Remotion Studio and faster-remotion share identical ducking,
 * per-cue levels, and fades (faster-remotion reads staticFile src paths).
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { interpolate } from "remotion";
import {
  musicBedVolumeAtFrame,
  READER_AUDIO_START,
  scaleBeats,
  SFX_CUES,
} from "../src/audio/cues";
import { DEFAULT_RECITATIONS } from "../src/data/recitation";
import {
  AUDIO_RECITER_OFFSETS,
  FPS,
  READER_AUDIO_OFFSET,
  SCENES,
  SCENE_STARTS,
  TOTAL_FRAMES,
  VOICEOVER_SCHEDULES,
} from "../src/timeline";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC_DIR = join(ROOT, "public");
const OUT_WAV = join(PUBLIC_DIR, "audio", "soundtrack-master.wav");
const SR = 48000;
const CHANNELS = 2;

function decodeToStereoF32(
  inputBytesOrPath: string | Uint8Array,
): Float32Array {
  const args = ["-v", "error"];
  if (typeof inputBytesOrPath === "string") {
    args.push("-i", inputBytesOrPath);
  } else {
    args.push("-i", "pipe:0");
  }
  args.push(
    "-f",
    "f32le",
    "-acodec",
    "pcm_f32le",
    "-ac",
    String(CHANNELS),
    "-ar",
    String(SR),
    "pipe:1",
  );

  const res = spawnSync("ffmpeg", args, {
    input: typeof inputBytesOrPath === "string" ? undefined : inputBytesOrPath,
    maxBuffer: 256 * 1024 * 1024,
  });
  if (res.status !== 0) {
    throw new Error(`ffmpeg decode failed: ${res.stderr?.toString()}`);
  }
  const buf = res.stdout;
  return new Float32Array(
    buf.buffer,
    buf.byteOffset,
    Math.floor(buf.byteLength / 4),
  );
}

function mixClip(
  out: Float32Array,
  clip: Float32Array,
  startFrame: number,
  gain: number | ((localFrame: number) => number),
  maxFrames?: number,
): void {
  const totalSamples = out.length / CHANNELS;
  const startSample = Math.max(0, Math.round((startFrame / FPS) * SR));
  const clipSamples = Math.floor(clip.length / CHANNELS);
  const limitSamples =
    maxFrames !== undefined
      ? Math.min(clipSamples, Math.round((maxFrames / FPS) * SR))
      : clipSamples;

  for (let i = 0; i < limitSamples; i++) {
    const dstSample = startSample + i;
    if (dstSample >= totalSamples) break;
    const g = typeof gain === "number" ? gain : gain((i / SR) * FPS);
    if (g <= 0) continue;
    const dst = dstSample * CHANNELS;
    const src = i * CHANNELS;
    out[dst] = (out[dst] ?? 0) + (clip[src] ?? 0) * g;
    out[dst + 1] = (out[dst + 1] ?? 0) + (clip[src + 1] ?? 0) * g;
  }
}

function encodeWav16(samples: Float32Array): Buffer {
  const byteLen = samples.length * 2;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + byteLen, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(CHANNELS, 22);
  header.writeUInt32LE(SR, 24);
  header.writeUInt32LE(SR * CHANNELS * 2, 28);
  header.writeUInt16LE(CHANNELS * 2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(byteLen, 40);

  const pcm = Buffer.allocUnsafe(byteLen);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i] ?? 0));
    pcm.writeInt16LE(Math.round(v * 32767), i * 2);
  }
  return Buffer.concat([header, pcm]);
}

async function main() {
  const totalSamples = Math.ceil((TOTAL_FRAMES / FPS) * SR);
  const master = new Float32Array(totalSamples * CHANNELS);

  // 1. Music bed with exact ducking curve
  const bedPath = join(PUBLIC_DIR, "audio", "music-bed.wav");
  const bedPcm = decodeToStereoF32(bedPath);
  const bedSamples = Math.min(
    totalSamples,
    Math.floor(bedPcm.length / CHANNELS),
  );
  for (let i = 0; i < bedSamples; i++) {
    const f = (i / SR) * FPS;
    const g = musicBedVolumeAtFrame(f, TOTAL_FRAMES);
    const idx = i * CHANNELS;
    master[idx] = (bedPcm[idx] ?? 0) * g;
    master[idx + 1] = (bedPcm[idx + 1] ?? 0) * g;
  }
  console.log(`[mix] bed: ${(bedSamples / SR).toFixed(2)}s @ ducked envelope`);

  // 2. Deepgram Odysseus voiceovers
  for (const sched of VOICEOVER_SCHEDULES) {
    const voPath = join(PUBLIC_DIR, sched.cue.src);
    if (!existsSync(voPath)) throw new Error(`Missing VO: ${voPath}`);
    const pcm = decodeToStereoF32(voPath);
    mixClip(master, pcm, sched.globalFrom, 0.96, sched.durationInFrames);
  }
  console.log(`[mix] voiceover: ${VOICEOVER_SCHEDULES.length} Deepgram cues`);

  // 3. Live cdn.mualim.app Opus recitations
  const quranCache = new Map<string, Float32Array>();
  for (const track of DEFAULT_RECITATIONS) {
    const resp = await fetch(track.audioUrl, {
      signal: AbortSignal.timeout(15000),
    });
    if (!resp.ok) {
      throw new Error(
        `Failed live CDN fetch ${track.audioUrl}: ${resp.status}`,
      );
    }
    const opus = new Uint8Array(await resp.arrayBuffer());
    const pcm = decodeToStereoF32(opus);
    quranCache.set(track.id, pcm);
    console.log(
      `[mix] cdn.mualim.app fetched ${track.id}: ${opus.byteLength} bytes (${(pcm.length / CHANNELS / SR).toFixed(2)}s)`,
    );
  }

  const readerPcm = quranCache.get("afasy-96-1");
  if (!readerPcm) throw new Error("Missing afasy-96-1 PCM");
  const readerTrack = DEFAULT_RECITATIONS[0]!;
  const readerMaxFrames = Math.min(
    SCENES.reader.duration - READER_AUDIO_OFFSET,
    Math.ceil(readerTrack.durationSec * FPS),
  );
  mixClip(
    master,
    readerPcm,
    READER_AUDIO_START,
    (f) =>
      interpolate(
        f,
        [0, scaleBeats(2), readerMaxFrames - scaleBeats(4), readerMaxFrames],
        [0, 0.95, 0.95, 0],
        { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
      ),
    readerMaxFrames,
  );

  for (const seg of AUDIO_RECITER_OFFSETS) {
    const pcm = quranCache.get(seg.trackId);
    if (!pcm) throw new Error(`Missing reciter PCM: ${seg.trackId}`);
    mixClip(
      master,
      pcm,
      SCENE_STARTS.audio + seg.localFrom,
      (f) =>
        interpolate(
          f,
          [
            0,
            scaleBeats(3),
            seg.durationInFrames - scaleBeats(6),
            seg.durationInFrames,
          ],
          [0, 0.95, 0.95, 0],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
        ),
      seg.durationInFrames,
    );
  }

  // 4. All SFX cues (cached by filename)
  const sfxCache = new Map<string, Float32Array>();
  for (const cue of SFX_CUES) {
    let pcm = sfxCache.get(cue.src);
    if (!pcm) {
      const fullPath = join(PUBLIC_DIR, cue.src);
      if (!existsSync(fullPath)) throw new Error(`Missing SFX: ${fullPath}`);
      pcm = decodeToStereoF32(fullPath);
      sfxCache.set(cue.src, pcm);
    }
    mixClip(master, pcm, Math.max(0, cue.from), cue.volume);
  }
  console.log(
    `[mix] sfx: ${SFX_CUES.length} cues (${sfxCache.size} unique files)`,
  );

  // Check peak and preserve -0.7 dBFS headroom without distortion
  let maxAbs = 0;
  let sumSq = 0;
  for (let i = 0; i < master.length; i++) {
    const v = master[i] ?? 0;
    const a = Math.abs(v);
    if (a > maxAbs) maxAbs = a;
    sumSq += v * v;
  }
  if (maxAbs > 0.92) {
    const scale = 0.92 / maxAbs;
    for (let i = 0; i < master.length; i++) {
      master[i] = (master[i] ?? 0) * scale;
    }
    maxAbs = 0.92;
  }
  const rms = Math.sqrt(sumSq / master.length);
  const peakDb = 20 * Math.log10(Math.max(maxAbs, 1e-9));
  const rmsDb = 20 * Math.log10(Math.max(rms, 1e-9));

  mkdirSync(dirname(OUT_WAV), { recursive: true });
  writeFileSync(OUT_WAV, encodeWav16(master));
  console.log(
    `[mix] wrote ${OUT_WAV} (${(totalSamples / SR).toFixed(2)}s @ ${FPS}fps, peak ${peakDb.toFixed(1)} dBFS, rms ${rmsDb.toFixed(1)} dBFS)`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
