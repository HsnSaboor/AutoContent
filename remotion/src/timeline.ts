import {
  VOICEOVER_CUES,
  type VoiceoverCue,
  type VoiceoverSceneId,
} from "./data/voiceover";

/**
 * Single source of truth for the composition timeline.
 * Scene durations are derived from measured Deepgram ffprobe durations plus
 * real cdn.mualim.app Quran recitation durations so narration never truncates
 * and never talks over Quran recitation.
 */
export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;

const s = (beats30fps: number): number =>
  Math.max(1, Math.round((beats30fps * FPS) / 30));

const voFrames = (id: VoiceoverSceneId): number =>
  Math.ceil(VOICEOVER_CUES[id].durationSec * FPS);

/** Local frame inside Reader where Alafasy 96:1 begins (after vo-02-reader ends). */
export const READER_VO_OFFSET = s(9);
export const READER_AUDIO_OFFSET = Math.max(
  s(179),
  READER_VO_OFFSET + voFrames("reader") + s(9),
);

/** Local frames inside Audio (3 Reciters) where each cdn.mualim.app Qari begins (after vo-04-audio). */
export const AUDIO_VO_OFFSET = s(9);
const AUDIO_FIRST_QARI = AUDIO_VO_OFFSET + voFrames("audio") + s(8);

export const AUDIO_RECITER_OFFSETS = [
  {
    trackId: "afasy-1-1",
    localFrom: AUDIO_FIRST_QARI,
    durationInFrames: s(80),
    trimBefore: 0,
  },
  {
    trackId: "alnufais-1-1",
    localFrom: AUDIO_FIRST_QARI + s(83),
    durationInFrames: s(74),
    trimBefore: 0,
  },
  {
    trackId: "husary-1-1",
    localFrom: AUDIO_FIRST_QARI + s(160),
    durationInFrames: s(78),
    trimBefore: 0,
  },
] as const;

export const VO_OFFSETS: Record<VoiceoverSceneId, number> = {
  coldOpen: s(22),
  reader: READER_VO_OFFSET,
  numbers: s(10),
  audio: AUDIO_VO_OFFSET,
  hifz: s(11),
  align: s(44),
  search: s(10),
  offline: s(10),
  endCard: s(14),
};

export const SCENES = {
  coldOpen: {
    duration: VO_OFFSETS.coldOpen + voFrames("coldOpen") + s(25),
    cutOut: s(22),
  },
  reader: {
    duration: READER_AUDIO_OFFSET + s(130) + s(38),
    cutOut: s(18),
  },
  numbers: {
    duration: VO_OFFSETS.numbers + voFrames("numbers") + s(29),
    cutOut: s(22),
  },
  audio: {
    duration: AUDIO_FIRST_QARI + s(160) + s(78) + s(29),
    cutOut: s(18),
  },
  hifz: {
    duration: VO_OFFSETS.hifz + voFrames("hifz") + s(35),
    cutOut: s(22),
  },
  align: {
    duration: Math.max(s(109), VO_OFFSETS.align + voFrames("align") + s(31)),
    cutOut: s(16),
  },
  search: {
    duration: VO_OFFSETS.search + voFrames("search") + s(28),
    cutOut: s(18),
  },
  offline: {
    duration: VO_OFFSETS.offline + voFrames("offline") + s(30),
    cutOut: s(18),
  },
  endCard: {
    duration: VO_OFFSETS.endCard + voFrames("endCard") + s(40),
    cutOut: 0,
  },
} as const;

export type SceneKey = keyof typeof SCENES;

export const SCENE_STARTS: Record<SceneKey, number> = (() => {
  const keys = Object.keys(SCENES) as SceneKey[];
  const out = {} as Record<SceneKey, number>;
  let cursor = 0;
  for (const key of keys) {
    out[key] = cursor;
    cursor += SCENES[key].duration - SCENES[key].cutOut;
  }
  return out;
})();

export const TOTAL_FRAMES = Object.values(SCENES).reduce(
  (sum, s) => sum + s.duration - s.cutOut,
  0,
);

export type ScheduledVoiceover = {
  scene: VoiceoverSceneId;
  cue: VoiceoverCue;
  localFrom: number;
  globalFrom: number;
  durationInFrames: number;
  globalEnd: number;
};

export const VOICEOVER_SCHEDULES: ScheduledVoiceover[] = (
  Object.keys(VO_OFFSETS) as VoiceoverSceneId[]
).map((scene) => {
  const cue = VOICEOVER_CUES[scene];
  const localFrom = VO_OFFSETS[scene];
  const globalFrom = SCENE_STARTS[scene] + localFrom;
  const durationInFrames = voFrames(scene);
  return {
    scene,
    cue,
    localFrom,
    globalFrom,
    durationInFrames,
    globalEnd: globalFrom + durationInFrames,
  };
});
