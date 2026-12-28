import React from "react";
import { AbsoluteFill, interpolate, random, useCurrentFrame } from "remotion";
import type { WordTiming } from "../lib/protobufTimingParser";
import { font } from "../ds/tokens";
/**
 * Quranic marks that Uthmani-Hafs draws as standalone ornaments (dotted
 * circles, suns, rub-el-hizb). The PWA renders them with its page fonts; in
 * the video they read as artifacts, so they are dropped.
 */
// eslint-disable-next-line no-misleading-character-class -- Quranic standalone ornaments we strip (keep U+06E5/U+06E6 madd letters)
export const QURAN_ORNAMENTS = /[\u06DD\u06DE\u06DF\u06E0\u06E9]/g;

/**
 * Trim, drop bidi/zero-width controls that Uthmani-Hafs renders as boxes, and
 * strip legacy KFGQPC/Tanzil tanween-modifier meems (U+06ED / U+06E2) when they
 * follow tanween (U+064B–U+064D, with optional shadda U+0651) — Uthmanic_Neo-COLOR
 * lacks those GSUB ligatures and stamps the small meem straight through the base
 * letter. Genuine Iqlab on noon (e.g. ذَنۢبِكَ, مِنۢ) is preserved intact.
 */
export const cleanArabic = (word: string) =>
  word
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .replace(QURAN_ORNAMENTS, "")
    .replace(/([\u064B-\u064D]\u0651?)[\u06E2\u06ED]/g, "$1")
    .trim();


/** Pure black ground with a sparse field of white particles drifting up. */
export const BlackStage: React.FC<{
  particles?: number;
  children?: React.ReactNode;
  vignette?: number;
}> = ({ particles = 90, children, vignette = 0.5 }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ backgroundColor: "#000000" }}>
      <svg width="100%" height="100%" viewBox="0 0 1080 1920" preserveAspectRatio="xMidYMid slice">
        {Array.from({ length: particles }).map((_, i) => {
          const x = random(`px-${i}`) * 1080;
          const y0 = random(`py-${i}`) * 1920;
          const size = 0.8 + random(`ps-${i}`) * 2.6;
          const speed = 0.18 + random(`pv-${i}`) * 0.55;
          const opacity = 0.12 + random(`po-${i}`) * 0.45;
          const wobble = Math.sin(frame * 0.012 + i) * (6 + random(`pw-${i}`) * 14);
          const y = (((y0 - frame * speed) % 1920) + 1920) % 1920;
          const twinkle = 0.65 + 0.35 * Math.sin(frame * 0.05 + i * 1.7);
          return (
            <circle
              key={i}
              cx={x + wobble}
              cy={y}
              r={size}
              fill="#ffffff"
              opacity={opacity * twinkle}
            />
          );
        })}
      </svg>
      <AbsoluteFill
        style={{
          background: `radial-gradient(120% 80% at 50% 45%, transparent 45%, rgba(0,0,0,${vignette}) 100%)`,
          pointerEvents: "none",
        }}
      />
      {children}
    </AbsoluteFill>
  );
};

/** Index of the word that is being recited at this frame, -1 before and after. */
export const activeWord = (
  words: WordTiming[],
  frame: number,
  fps: number,
  offset = 0,
): number => {
  const ms = ((frame - offset) / fps) * 1000;
  if (ms < 0 || words.length === 0) return -1;
  // Hold the last started word through the gaps between words (and after its
  // own end) so the highlight never blinks off at a boundary.
  let current = -1;
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if (ms >= w.start) current = i;
    else break;
  }
  if (current === -1) return -1;
  const last = words[current]!;
  if (current === words.length - 1 && ms > last.end + 250) return -1;
  return current;
};

export const AyahBlock: React.FC<{
  words: string[];
  active: number;
  fontSize: number;
  accent?: string;
}> = ({ words, active, fontSize, accent = "#dca54c" }) => (
  <div
    dir="rtl"
    className="mualim-quran"
    style={{
      display: "flex",
      flexWrap: "wrap",
      justifyContent: "center",
      gap: fontSize * 0.2,
      fontFamily: font.quran,
      fontSize,
      lineHeight: 1.6,
      color: "#f4efe4",
      // Same mushaf settings the app uses for Uthmani-Hafs text.
      fontFeatureSettings: '"kern" 1, "liga" 1, "calt" 1',
      letterSpacing: "normal",
      wordSpacing: "normal",
      textRendering: "optimizeLegibility",
    }}
  >
    {words.map((w, i) => (
      <span
        key={i}
        style={{
          color: i === active ? accent : "#f4efe4",
          textShadow: i === active ? `0 0 40px ${accent}88` : "none",
          display: "inline-block",
        }}
      >
        {cleanArabic(w)}
      </span>
    ))}
  </div>
);

/** Translation words, highlighted in step with the audio. */
export const TranslationLine: React.FC<{
  words: string[];
  active: number;
  fontSize?: number;
  fontFamily?: string;
  dir?: "ltr" | "rtl";
  accent?: string;
}> = ({ words, active, fontSize = 40, fontFamily = "Inter, sans-serif", dir = "ltr", accent = "#8fb9a6" }) => (
  <div
    dir={dir}
    style={{
      display: "flex",
      flexWrap: "wrap",
      justifyContent: "center",
      gap: fontSize * 0.24,
      fontFamily,
      fontSize,
      lineHeight: 1.5,
      color: "rgba(244,239,228,0.62)",
      textAlign: "center",
    }}
  >
    {words.map((w, i) => (
      <span key={i} style={{ color: i === active ? accent : undefined, fontWeight: i === active ? 600 : 400 }}>
        {w.trim()}
      </span>
    ))}
  </div>
);

export const ReciterChip: React.FC<{ name: string; meta?: string; opacity?: number }> = ({
  name,
  meta,
  opacity = 1,
}) => (
  <div style={{ display: "flex", alignItems: "center", gap: 16, opacity }}>
    <div
      style={{
        width: 12,
        height: 12,
        borderRadius: 6,
        backgroundColor: "#dca54c",
        boxShadow: "0 0 18px #dca54c",
      }}
    />
    <div style={{ fontFamily: font.sans, fontSize: 26, color: "#f4efe4", letterSpacing: "0.02em" }}>{name}</div>
    {meta ? (
      <div style={{ fontFamily: font.sans, fontSize: 22, color: "rgba(244,239,228,0.5)" }}>{meta}</div>
    ) : null}
  </div>
);

export const ProgressRail: React.FC<{ progress: number; width?: number }> = ({ progress, width = 720 }) => (
  <div style={{ width, height: 3, borderRadius: 2, backgroundColor: "rgba(244,239,228,0.16)" }}>
    <div
      style={{
        width: `${Math.min(1, Math.max(0, progress)) * 100}%`,
        height: "100%",
        borderRadius: 2,
        backgroundColor: "#dca54c",
      }}
    />
  </div>
);

/** Soft gold glow behind the ayah. */
export const GoldHalo: React.FC<{ size?: number; opacity?: number }> = ({ size = 900, opacity = 0.16 }) => (
  <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: "radial-gradient(circle, rgba(220,165,76,0.9) 0%, transparent 66%)",
        opacity,
        filter: "blur(24px)",
        scale: `${interpolate(1, [0, 1], [1, 1])}`,
      }}
    />
  </AbsoluteFill>
);
