import { interpolate } from "remotion";
import {
  AUDIO_RECITER_OFFSETS,
  FPS,
  READER_AUDIO_OFFSET,
  SCENE_STARTS,
  VOICEOVER_SCHEDULES,
} from "../timeline";

export type SfxCue = { src: string; from: number; volume: number };

const P = (name: string) => `audio/pack/${name}`;

const S = SCENE_STARTS;
export const AUDIO_SCALE_K = FPS / 30;
export const scaleBeats = (beats30fps: number): number =>
  Math.round(beats30fps * AUDIO_SCALE_K);
const at = (sceneStart: number, sceneBeat30fps: number): number =>
  sceneStart + scaleBeats(sceneBeat30fps);

/**
 * Precision-timed SFX cues from Mixkit + Kenney CC0 + Remotion official SFX.
 * Shared identically between the composition metadata and scripts/mix-master-audio.ts.
 */
export const SFX_CUES: SfxCue[] = [
  // Scene 1: ColdOpen
  { src: P("riser-cinematic-trailer-riser-790.mp3"), from: 0, volume: 0.34 },
  {
    src: P("impact-quick-zoom-impact-772.mp3"),
    from: scaleBeats(2),
    volume: 0.34,
  },
  {
    src: P("bass-knocking-sub-bass-2300.mp3"),
    from: scaleBeats(6),
    volume: 0.28,
  },
  {
    src: P("magic-magical-light-sweep-2586.mp3"),
    from: at(S.coldOpen, 28),
    volume: 0.22,
  },
  {
    src: P("notification-bell-notification-933.mp3"),
    from: at(S.coldOpen, 74),
    volume: 0.18,
  },
  {
    src: P("remotion-whoosh.wav"),
    from: S.reader - scaleBeats(6),
    volume: 0.26,
  },
  {
    src: P("transition-cinematic-whoosh-fast-transition-1492.mp3"),
    from: S.reader,
    volume: 0.28,
  },

  // Scene 2: Word-by-word Reader (Al-Alaq 96:1 + TrimBurst)
  {
    src: P("click-modern-technology-select-3124.mp3"),
    from: at(S.reader, 8),
    volume: 0.18,
  },
  {
    src: P("impact-cinematic-whoosh-deep-impact-1143.mp3"),
    from: S.reader + scaleBeats(13),
    volume: 0.24,
  },
  {
    src: P("magic-magic-sparkle-whoosh-2350.mp3"),
    from: S.reader + READER_AUDIO_OFFSET,
    volume: 0.24,
  },
  {
    src: P("sfx-digital-highUp.ogg"),
    from: S.reader + READER_AUDIO_OFFSET + scaleBeats(2),
    volume: 0.14,
  },
  {
    src: P("remotion-whip.wav"),
    from: S.numbers - scaleBeats(7),
    volume: 0.26,
  },
  {
    src: P("transition-fast-whoosh-transition-1490.mp3"),
    from: S.numbers,
    volume: 0.3,
  },

  // Scene 3: Library Numbers (RollingNumber odometers + Circle)
  {
    src: P("bass-short-bass-hit-2299.mp3"),
    from: S.numbers + scaleBeats(4),
    volume: 0.28,
  },
  {
    src: P("sfx-interface-click_002.ogg"),
    from: at(S.numbers, 16),
    volume: 0.16,
  },
  {
    src: P("sfx-interface-click_003.ogg"),
    from: at(S.numbers, 34),
    volume: 0.16,
  },
  {
    src: P("sfx-interface-click_004.ogg"),
    from: at(S.numbers, 52),
    volume: 0.16,
  },
  {
    src: P("notification-sci-fi-confirmation-914.mp3"),
    from: at(S.numbers, 88),
    volume: 0.18,
  },
  {
    src: P("magic-magical-light-sweep-2586.mp3"),
    from: at(S.numbers, 130),
    volume: 0.2,
  },
  {
    src: P("transition-cinematic-tunnel-reverb-woosh-1486.mp3"),
    from: S.audio - scaleBeats(8),
    volume: 0.28,
  },
  {
    src: P("bass-futuristic-bass-hit-2303.mp3"),
    from: S.audio + scaleBeats(2),
    volume: 0.26,
  },

  // Scene 4: Audio & 3 Reciters (clicks synced to SimulatedCursor + 3 voices)
  {
    src: P("remotion-mouse-click.wav"),
    from: S.audio + AUDIO_RECITER_OFFSETS[0].localFrom,
    volume: 0.22,
  },
  {
    src: P("remotion-switch.wav"),
    from: S.audio + AUDIO_RECITER_OFFSETS[1].localFrom,
    volume: 0.24,
  },
  {
    src: P("remotion-mouse-click.wav"),
    from: S.audio + AUDIO_RECITER_OFFSETS[1].localFrom,
    volume: 0.2,
  },
  {
    src: P("sfx-interface-click_005.ogg"),
    from: S.audio + AUDIO_RECITER_OFFSETS[2].localFrom,
    volume: 0.24,
  },
  {
    src: P("remotion-mouse-click.wav"),
    from: S.audio + AUDIO_RECITER_OFFSETS[2].localFrom,
    volume: 0.2,
  },
  {
    src: P("magic-magic-transition-sweep-presentation-2638.mp3"),
    from: S.hifz - scaleBeats(8),
    volume: 0.26,
  },

  // Scene 5: Hifz (word blanking ticks + Reveal cursor click + TrimBurst)
  {
    src: P("impact-cinematic-whoosh-deep-impact-1143.mp3"),
    from: S.hifz + scaleBeats(4),
    volume: 0.26,
  },
  {
    src: P("click-modern-click-box-check-1120.mp3"),
    from: at(S.hifz, 48),
    volume: 0.24,
  },
  {
    src: P("click-modern-click-box-check-1120.mp3"),
    from: at(S.hifz, 68),
    volume: 0.24,
  },
  {
    src: P("click-modern-click-box-check-1120.mp3"),
    from: at(S.hifz, 88),
    volume: 0.24,
  },
  {
    src: P("click-modern-click-box-check-1120.mp3"),
    from: at(S.hifz, 108),
    volume: 0.24,
  },
  {
    src: P("remotion-mouse-click.wav"),
    from: at(S.hifz, 146),
    volume: 0.28,
  },
  {
    src: P("magic-fairy-magic-sparkle-871.mp3"),
    from: at(S.hifz, 146),
    volume: 0.28,
  },
  {
    src: P("notification-positive-notification-951.mp3"),
    from: at(S.hifz, 174),
    volume: 0.22,
  },
  {
    src: P("transition-technology-transition-slide-3120.mp3"),
    from: S.align - scaleBeats(8),
    volume: 0.3,
  },

  // Scene 6: RingAlign lock-in (6 concentric ring snaps + beam sweep)
  {
    src: P("sfx-interface-click_001.ogg"),
    from: at(S.align, 18),
    volume: 0.2,
  },
  {
    src: P("sfx-interface-click_002.ogg"),
    from: at(S.align, 26),
    volume: 0.2,
  },
  {
    src: P("sfx-interface-click_003.ogg"),
    from: at(S.align, 34),
    volume: 0.2,
  },
  {
    src: P("sfx-interface-click_004.ogg"),
    from: at(S.align, 42),
    volume: 0.2,
  },
  {
    src: P("sfx-interface-bong_001.ogg"),
    from: at(S.align, 52),
    volume: 0.24,
  },
  { src: P("magic-light-spell-873.mp3"), from: at(S.align, 60), volume: 0.24 },
  {
    src: P("remotion-whip.wav"),
    from: S.search - scaleBeats(7),
    volume: 0.26,
  },

  // Scene 7: Search & Hadith (typing ticks + scope click + RollingNumber)
  {
    src: P("click-opening-software-interface-2578.mp3"),
    from: at(S.search, 12),
    volume: 0.18,
  },
  {
    src: P("click-classic-click-1117.mp3"),
    from: at(S.search, 22),
    volume: 0.2,
  },
  {
    src: P("click-classic-click-1117.mp3"),
    from: at(S.search, 28),
    volume: 0.2,
  },
  {
    src: P("click-classic-click-1117.mp3"),
    from: at(S.search, 34),
    volume: 0.2,
  },
  {
    src: P("click-classic-click-1117.mp3"),
    from: at(S.search, 40),
    volume: 0.2,
  },
  {
    src: P("click-classic-click-1117.mp3"),
    from: at(S.search, 46),
    volume: 0.2,
  },
  { src: P("remotion-switch.wav"), from: at(S.search, 54), volume: 0.22 },
  {
    src: P("notification-correct-answer-tone-2870.mp3"),
    from: at(S.search, 96),
    volume: 0.2,
  },
  {
    src: P("whoosh-arrow-whoosh-1491.mp3"),
    from: S.offline - scaleBeats(6),
    volume: 0.26,
  },

  // Scene 8: Offline
  {
    src: P("impact-quick-zoom-impact-772.mp3"),
    from: S.offline + scaleBeats(3),
    volume: 0.26,
  },
  { src: P("sfx-digital-highDown.ogg"), from: at(S.offline, 20), volume: 0.18 },
  {
    src: P("sfx-interface-glass_001.ogg"),
    from: at(S.offline, 32),
    volume: 0.18,
  },
  {
    src: P("sfx-interface-glass_002.ogg"),
    from: at(S.offline, 44),
    volume: 0.18,
  },
  {
    src: P("sfx-interface-glass_003.ogg"),
    from: at(S.offline, 56),
    volume: 0.18,
  },
  {
    src: P("sfx-interface-glass_004.ogg"),
    from: at(S.offline, 68),
    volume: 0.18,
  },
  { src: P("remotion-ding.wav"), from: at(S.offline, 118), volume: 0.22 },
  {
    src: P("transition-short-transition-sweep-175.mp3"),
    from: S.endCard - scaleBeats(9),
    volume: 0.3,
  },

  // Scene 9: EndCard (impact + harp sweep + cursor click on Start now + glitter)
  {
    src: P("impact-movie-trailer-epic-impact-2908.mp3"),
    from: S.endCard + scaleBeats(2),
    volume: 0.42,
  },
  {
    src: P("magic-relaxing-harp-sweep-2628.mp3"),
    from: at(S.endCard, 18),
    volume: 0.2,
  },
  {
    src: P("remotion-mouse-click.wav"),
    from: at(S.endCard, 84),
    volume: 0.28,
  },
  {
    src: P("magic-fairy-glitter-867.mp3"),
    from: at(S.endCard, 86),
    volume: 0.24,
  },
  {
    src: P("notification-bell-notification-933.mp3"),
    from: at(S.endCard, 96),
    volume: 0.2,
  },
];

export const READER_AUDIO_START = S.reader + READER_AUDIO_OFFSET;
export const READER_AUDIO_END = READER_AUDIO_START + scaleBeats(130);
export const COMPARE_AUDIO_START = S.audio + AUDIO_RECITER_OFFSETS[0].localFrom;
export const COMPARE_AUDIO_END =
  S.audio +
  AUDIO_RECITER_OFFSETS[2].localFrom +
  AUDIO_RECITER_OFFSETS[2].durationInFrames;

/** Exact envelope & ducking gain curve for music-bed.wav at frame `f`. */
export function musicBedVolumeAtFrame(f: number, total: number): number {
  const master = interpolate(
    f,
    [0, scaleBeats(70), total - scaleBeats(90), total],
    [0, 0.34, 0.34, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  let inVo = 1;
  for (const vo of VOICEOVER_SCHEDULES) {
    if (
      f >= vo.globalFrom - scaleBeats(6) &&
      f <= vo.globalEnd + scaleBeats(8)
    ) {
      inVo = Math.min(
        inVo,
        interpolate(
          f,
          [
            vo.globalFrom - scaleBeats(6),
            vo.globalFrom + scaleBeats(4),
            vo.globalEnd - scaleBeats(4),
            vo.globalEnd + scaleBeats(8),
          ],
          [1, 0.3, 0.3, 1],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
        ),
      );
    }
  }

  const inReader =
    f >= READER_AUDIO_START - scaleBeats(10) &&
    f <= READER_AUDIO_END + scaleBeats(10)
      ? interpolate(
          f,
          [
            READER_AUDIO_START - scaleBeats(10),
            READER_AUDIO_START + scaleBeats(5),
            READER_AUDIO_END - scaleBeats(5),
            READER_AUDIO_END + scaleBeats(10),
          ],
          [1, 0.22, 0.22, 1],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
        )
      : 1;

  const inCompare =
    f >= COMPARE_AUDIO_START - scaleBeats(10) &&
    f <= COMPARE_AUDIO_END + scaleBeats(10)
      ? interpolate(
          f,
          [
            COMPARE_AUDIO_START - scaleBeats(10),
            COMPARE_AUDIO_START + scaleBeats(5),
            COMPARE_AUDIO_END - scaleBeats(5),
            COMPARE_AUDIO_END + scaleBeats(10),
          ],
          [1, 0.2, 0.2, 1],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
        )
      : 1;

  return master * Math.min(inVo, inReader, inCompare);
}
