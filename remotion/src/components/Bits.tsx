import React from "react";
import {
  createSmoothSvgPath,
  useWindowedAudioData,
  visualizeAudio,
  visualizeAudioWaveform,
} from "@remotion/media-utils";
import {
  Interactive,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { MUSHAF_V4_PAGE_1, MUSHAF_V4_PAGE_597 } from "../fonts";
import { cream, gold, goldLight, quran, ui } from "../theme";

/**
 * Verse 96:1 and verse 1:1, straight from static/quran/{pages,tajweed_glyphs}/{597,1}.toon
 * and Mualim's QPC V4 (Uthmani V4) page glyph fonts p597 / p1.
 */
export const ALAQ: Verse = {
  reference: "Al-Alaq 96:1",
  words: ["ٱقْرَأْ", "بِٱسْمِ", "رَبِّكَ", "ٱلَّذِى", "خَلَقَ"],
  v4Font: MUSHAF_V4_PAGE_597,
  v4Words: ["\uFC85", "\uFC86", "\uFC87", "\uFC88", "\uFC89"],
  endGlyph: "\uFC8A",
  glosses: [
    "Read",
    "in (the) name",
    "(of) your Lord",
    "the One Who",
    "created",
  ],
};

export const FATIHA: Verse = {
  reference: "Al-Fatihah 1:1",
  words: ["بِسْمِ", "ٱللَّهِ", "ٱلرَّحْمَـٰنِ", "ٱلرَّحِيمِ"],
  v4Font: MUSHAF_V4_PAGE_1,
  v4Words: ["\uFC41", "\uFC42", "\uFC43", "\uFC44"],
  endGlyph: "\uFC45",
  glosses: [
    "In (the) name",
    "(of) Allah",
    "the Most Gracious",
    "the Most Merciful",
  ],
};

export type Verse = {
  reference: string;
  words: string[];
  v4Font: string;
  v4Words: string[];
  endGlyph: string;
  glosses: string[];
};

/**
 * Arabic Quran verse rendered with Mualim's QPC Uthmani V4 page glyph font (p1/p597)
 * when v4Font is provided, falling back cleanly to COLRv1 Uthmani-Hafs.
 */
export const ArabicVerse: React.FC<{
  words: string[];
  fontSize: number;
  v4Font?: string;
  endGlyph?: string;
  active?: number;
  reveal?: number;
  blanked?: number[];
  opacity?: number;
  style?: React.CSSProperties;
}> = ({
  words,
  fontSize,
  v4Font,
  endGlyph,
  active = -1,
  reveal = 1,
  blanked = [],
  opacity = 1,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = (frame * 30) / fps;
  // The QCF V4 page fonts are glyph-coded per mushaf page, so arbitrary words
  // come out as the wrong glyphs. Always draw Quran text with the Unicode face.
  const isV4 = false;
  const baseClass = isV4 ? "v4-words" : "quran-script";
  const activeClass = isV4
    ? "v4-words v4-words-active"
    : "quran-script quran-script-active";

  return (
    <div
      dir="rtl"
      lang="ar"
      className={`${baseClass} flex flex-wrap justify-center items-baseline`}
      style={{
        gap: `${fontSize * (isV4 ? 0.14 : 0.24)}px`,
        fontFamily: quran,
        fontSize,
        lineHeight: isV4 ? 1.85 : 1.7,
        color: cream,
        opacity,
        ...style,
      }}
    >
      {words.map((w, i) => {
        const on = i === active;
        const blank = blanked.includes(i);
        const appear = interpolate(reveal * words.length - i, [0, 1], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
        if (blank) {
          const blink = 0.55 + 0.45 * Math.sin(t * 0.14 + i);
          return (
            <span
              key={i}
              style={{
                display: "inline-block",
                width: `${fontSize * 0.72}px`,
                height: 4,
                marginBottom: fontSize * 0.28,
                borderRadius: 999,
                backgroundColor: gold,
                opacity: 0.4 + blink * 0.45,
                alignSelf: "center",
              }}
            />
          );
        }
        return (
          <span
            key={i}
            className={on ? activeClass : baseClass}
            style={{
              opacity: appear,
              fontFamily: quran,
              color: on ? gold : cream,
              scale: on ? "1.08" : "1",
              translate: on ? "0px -4px" : "0px 0px",
              filter: on
                ? "drop-shadow(0 0 18px rgba(220,165,76,0.45))"
                : undefined,
              display: "inline-block",
              padding: "0 0.04em",
            }}
          >
            {w}
          </span>
        );
      })}
      {endGlyph ? (
        <span
          className={baseClass}
          style={{
            fontFamily: quran,
            color: goldLight,
            display: "inline-block",
            padding: "0 0.04em",
          }}
        >
          {endGlyph}
        </span>
      ) : null}
    </div>
  );
};

/** Active word's English gloss, animated cleanly at any fps. */
export const GlossLine: React.FC<{
  glosses: string[];
  active: number;
  delay?: number;
}> = ({ glosses, active, delay = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = fps / 30;
  const idx = Math.max(0, Math.min(glosses.length - 1, active));
  const p = spring({
    frame: frame - delay * k,
    fps,
    config: { damping: 200 },
    durationInFrames: Math.round(16 * k),
  });
  return (
    <div
      className="flex justify-center items-center gap-5"
      style={{
        opacity: p,
        minHeight: 54,
      }}
    >
      <div
        style={{
          width: 34,
          height: 1,
          backgroundColor: "rgba(220,165,76,0.65)",
        }}
      />
      <Interactive.Div
        name="Word gloss"
        style={{
          fontFamily: ui,
          fontSize: 30,
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          color: goldLight,
          fontWeight: 500,
        }}
      >
        {active < 0 ? "Listening…" : glosses[idx]}
      </Interactive.Div>
      <div
        style={{
          width: 34,
          height: 1,
          backgroundColor: "rgba(220,165,76,0.65)",
        }}
      />
    </div>
  );
};

/** Deterministic fallback bar silhouette when audio buffer is still decoding. */
const fallbackAmp = (i: number, t: number) => {
  const v = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
  const w = 0.55 + 0.45 * Math.sin(t * 0.16 + i * 0.42);
  return 0.14 + 0.72 * v * w;
};

/**
 * Real @remotion/media-utils audio-reactive visualizer driven by live
 * cdn.mualim.app Opus audio (`useWindowedAudioData` + `visualizeAudio` +
 * `visualizeAudioWaveform` + `createSmoothSvgPath`).
 */
export const LiveAudioVisualizer: React.FC<{
  audioSrc: string;
  audioFrame: number;
  width?: number;
  height?: number;
  bars?: number;
  progress?: number;
  accent?: string;
  showRibbon?: boolean;
}> = ({
  audioSrc,
  audioFrame,
  width = 1180,
  height = 190,
  bars = 64,
  progress = 0.5,
  accent = gold,
  showRibbon = true,
}) => {
  const { fps } = useVideoConfig();
  const safeFrame = Math.max(0, audioFrame);
  const { audioData, dataOffsetInSeconds } = useWindowedAudioData({
    src: audioSrc,
    frame: safeFrame,
    fps,
    windowInSeconds: 12,
  });

  const gap = 6;
  const bw = (width - gap * (bars - 1)) / bars;

  let barValues: number[];
  let ribbonPath = "";

  if (audioData) {
    const freqs = visualizeAudio({
      fps,
      frame: safeFrame,
      audioData,
      numberOfSamples: 128,
      optimizeFor: "speed",
      dataOffsetInSeconds,
    });
    // Use the vocal-energy bins (0..64) and boost softly for clean readability.
    barValues = Array.from({ length: bars }, (_, i) => {
      const bin =
        freqs[Math.min(freqs.length - 1, Math.floor((i / bars) * 56))] ?? 0;
      const dbBoost = Math.pow(Math.min(1, bin * 2.8), 0.72);
      return Math.max(0.08, dbBoost);
    });

    if (showRibbon) {
      const wave = visualizeAudioWaveform({
        fps,
        frame: safeFrame,
        audioData,
        numberOfSamples: 128,
        windowInSeconds: 0.22,
        dataOffsetInSeconds,
      });
      ribbonPath = createSmoothSvgPath({
        points: wave.map((y, idx) => ({
          x: (idx / (wave.length - 1)) * width,
          y: height / 2 + y * (height * 0.42),
        })),
      });
    }
  } else {
    const t = (safeFrame * 30) / fps;
    barValues = Array.from({ length: bars }, (_, i) => fallbackAmp(i, t));
  }

  return (
    <div style={{ position: "relative", width, height }}>
      <div
        className="flex items-center"
        style={{ gap, width, height, position: "relative", zIndex: 1 }}
      >
        {barValues.map((amp, i) => {
          const h = Math.max(8, amp * height * 0.9);
          const pos = i / bars;
          const played = pos <= progress;
          const near = Math.abs(pos - progress) < 0.055;
          return (
            <div
              key={i}
              style={{
                width: bw,
                height: h,
                borderRadius: bw,
                backgroundColor: near
                  ? goldLight
                  : played
                    ? accent
                    : "rgba(239,231,216,0.20)",
                opacity: played ? 0.95 : 0.55,
                boxShadow: near ? "0 0 18px rgba(242,210,154,0.65)" : undefined,
              }}
            />
          );
        })}
      </div>
      {showRibbon && ribbonPath ? (
        <svg
          width={width}
          height={height}
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            opacity: 0.55,
          }}
        >
          <path
            d={ribbonPath}
            fill="none"
            stroke={goldLight}
            strokeWidth={2}
            strokeLinecap="round"
          />
        </svg>
      ) : null}
    </div>
  );
};

/** Checklist row with a hand-drawn tick, fps-aware. */
export const CheckRow: React.FC<{
  children: React.ReactNode;
  delay?: number;
  checked?: number;
}> = ({ children, delay = 0, checked = 1 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = fps / 30;
  const p = spring({
    frame: frame - delay * k,
    fps,
    config: { damping: 200 },
    durationInFrames: Math.round(20 * k),
  });
  const tick = interpolate(frame - delay * k, [4 * k, 18 * k], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return (
    <div
      className="flex items-center gap-6"
      style={{
        opacity: p,
        translate: `0 ${(1 - p) * 18}px`,
      }}
    >
      <div className="w-10 h-10 rounded-xl border border-[#dca54c]/50 flex items-center justify-center bg-[#dca54c]/10">
        <svg
          width={24}
          height={24}
          viewBox="0 0 24 24"
          style={{ opacity: checked }}
        >
          <path
            d="M4 12.5 L9.5 18 L20 6.5"
            fill="none"
            stroke={gold}
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={30}
            strokeDashoffset={30 * (1 - tick)}
          />
        </svg>
      </div>
      <div
        style={{
          fontFamily: ui,
          fontSize: 30,
          color: cream,
          letterSpacing: "0.01em",
        }}
      >
        {children}
      </div>
    </div>
  );
};
