import React from "react";
import { AbsoluteFill, Interactive } from "remotion";
import { MARK_PATH } from "../brand/markPath";
import { color, font, layout, radius, space, type as scale } from "./tokens";

const MARK_TRANSFORM = "translate(230,237.5) scale(3.8271604938)";
const MARK_INNER = "translate(0,158) scale(0.1,-0.1)";

/** The 1920x1080 frame on paper, safe area applied. */
export const Canvas: React.FC<{
  children: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ children, style }) => (
  <AbsoluteFill
    style={{
      padding: `${layout.safeY}px ${layout.safeX}px`,
      color: color.ink,
      ...style,
    }}
  >
    {children}
  </AbsoluteFill>
);

/**
 * Paper ground with a fine grid, fading out toward the edges.
 * `pattern` adds the eight-fold lattice on top.
 */
export const GridBackdrop: React.FC<{
  cell?: number;
  strength?: number;
  lattice?: boolean;
}> = ({ cell = 60, strength = 0.5, lattice = false }) => (
  <AbsoluteFill style={{ backgroundColor: color.paper, overflow: "hidden" }}>
    <AbsoluteFill
      style={{
        opacity: strength,
        backgroundImage: `linear-gradient(to right, ${color.line} 1px, transparent 1px), linear-gradient(to bottom, ${color.line} 1px, transparent 1px)`,
        backgroundSize: `${cell}px ${cell}px`,
        maskImage:
          "radial-gradient(120% 100% at 50% 40%, black 20%, transparent 85%)",
      }}
    />
    {lattice ? (
      <AbsoluteFill style={{ opacity: 0.5 }}>
        <svg width="100%" height="100%" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice">
          <defs>
            <pattern id="ds-girih" width="180" height="180" patternUnits="userSpaceOnUse">
              <g stroke={color.green} strokeWidth="1" fill="none" opacity="0.10">
                <rect x="18" y="18" width="144" height="144" />
                <rect x="18" y="18" width="144" height="144" transform="rotate(45 90 90)" />
                <circle cx="90" cy="90" r="44" />
              </g>
            </pattern>
          </defs>
          <rect width="1920" height="1080" fill="url(#ds-girih)" />
        </svg>
      </AbsoluteFill>
    ) : null}
    <AbsoluteFill
      style={{
        background: `radial-gradient(120% 90% at 50% 0%, transparent 40%, ${color.paperSunken} 100%)`,
        opacity: 0.55,
      }}
    />
  </AbsoluteFill>
);

export const Eyebrow: React.FC<{
  children: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ children, style }) => (
  <Interactive.Div name="Eyebrow" style={{ ...scale.eyebrow, color: color.green, ...style }}>
    {children}
  </Interactive.Div>
);

export const Display: React.FC<{
  children: React.ReactNode;
  size?: "xl" | "l" | "m";
  style?: React.CSSProperties;
}> = ({ children, size = "l", style }) => {
  const preset = size === "xl" ? scale.displayXl : size === "m" ? scale.displayM : scale.displayL;
  return (
    <Interactive.Div name="Display" style={{ ...preset, color: color.ink, ...style }}>
      {children}
    </Interactive.Div>
  );
};

/** A special word inside a headline: serif, in green or gold. */
export const Highlight: React.FC<{
  children: React.ReactNode;
  tone?: "green" | "gold";
  size?: "l" | "m";
  style?: React.CSSProperties;
}> = ({ children, tone = "green", size = "m", style }) => (
  <Interactive.Div
    name="Highlight word"
    style={{
      display: "inline-block",
      ...(size === "l" ? scale.serifL : scale.serifM),
      color: tone === "green" ? color.green : color.gold,
      paddingRight: "0.06em",
      ...style,
    }}
  >
    {children}
  </Interactive.Div>
);

export const Body: React.FC<{
  children: React.ReactNode;
  small?: boolean;
  style?: React.CSSProperties;
}> = ({ children, small = false, style }) => (
  <Interactive.Div
    name="Body"
    style={{
      ...(small ? scale.bodyM : scale.bodyL),
      color: color.inkSoft,
      maxWidth: 860,
      ...style,
    }}
  >
    {children}
  </Interactive.Div>
);

export const Meta: React.FC<{
  children: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ children, style }) => (
  <Interactive.Div name="Meta" style={{ ...scale.meta, color: color.muted, ...style }}>
    {children}
  </Interactive.Div>
);

export const GoldRule: React.FC<{
  progress?: number;
  width?: number;
  colorOverride?: string;
  style?: React.CSSProperties;
}> = ({ progress = 1, width = 420, colorOverride = color.gold, style }) => (
  <div
    style={{
      width: width * progress,
      height: 2,
      background: `linear-gradient(90deg, ${colorOverride}, ${colorOverride}00)`,
      ...style,
    }}
  />
);

export const GlassCard: React.FC<{
  children: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ children, style }) => (
  <div
    style={{
      borderRadius: radius.card,
      border: `1px solid ${color.line}`,
      background: color.paperHigh,
      boxShadow: "0 24px 60px rgba(18,19,15,0.08), inset 0 1px 0 rgba(255,255,255,0.9)",
      padding: space[4],
      ...style,
    }}
  >
    {children}
  </div>
);

export const Pill: React.FC<{
  children: React.ReactNode;
  solid?: boolean;
  style?: React.CSSProperties;
}> = ({ children, solid = false, style }) => (
  <div
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 12,
      padding: "14px 30px",
      borderRadius: radius.pill,
      border: solid ? "none" : `1px solid ${color.lineStrong}`,
      background: solid ? color.green : "transparent",
      color: solid ? color.paper : color.ink,
      fontFamily: font.sans,
      fontSize: 22,
      fontWeight: 500,
      ...style,
    }}
  >
    {children}
  </div>
);

export const StatBlock: React.FC<{
  value: string;
  label: string;
  sub?: string;
  style?: React.CSSProperties;
}> = ({ value, label, sub, style }) => (
  <div style={{ display: "flex", alignItems: "baseline", gap: space[3], ...style }}>
    <Interactive.Div
      name="Stat value"
      style={{
        fontFamily: font.sans,
        fontSize: 132,
        fontWeight: 600,
        letterSpacing: "-0.04em",
        lineHeight: 0.9,
        color: color.ink,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {value}
    </Interactive.Div>
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ fontFamily: font.sans, fontSize: 24, fontWeight: 600, letterSpacing: "0.2em", textTransform: "uppercase", color: color.green }}>
        {label}
      </div>
      {sub ? <div style={{ fontFamily: font.sans, fontSize: 21, color: color.muted }}>{sub}</div> : null}
    </div>
  </div>
);

export const QuranLine: React.FC<{
  words: string[];
  active?: number;
  fontSize?: number;
  reference?: string;
  style?: React.CSSProperties;
}> = ({ words, active = -1, fontSize = 112, reference, style }) => (
  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, ...style }}>
    <div
      dir="rtl"
      style={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        gap: fontSize * 0.18,
        fontFamily: font.quran,
        fontSize,
        lineHeight: 1.55,
        color: color.ink,
      }}
    >
      {words.map((w, i) => (
        <span key={i} style={{ color: i === active ? color.green : color.ink }}>
          {w}
        </span>
      ))}
    </div>
    {reference ? (
      <div style={{ fontFamily: font.sans, fontSize: 20, letterSpacing: "0.24em", textTransform: "uppercase", color: color.gold }}>
        {reference}
      </div>
    ) : null}
  </div>
);

export const LogoLockup: React.FC<{
  markSize?: number;
  wordSize?: number;
  tone?: "ink" | "paper";
  style?: React.CSSProperties;
}> = ({ markSize = 220, wordSize = 90, tone = "ink", style }) => (
  <div style={{ display: "flex", alignItems: "center", gap: space[4], ...style }}>
    <svg width={markSize} height={markSize} viewBox="0 0 1080 1080">
      <g transform={MARK_TRANSFORM}>
        <g transform={MARK_INNER}>
          <path fill={tone === "ink" ? color.green : color.gold} fillRule="evenodd" d={MARK_PATH} />
        </g>
      </g>
    </svg>
    <Interactive.Div
      name="Wordmark"
      style={{
        fontFamily: font.sans,
        fontSize: wordSize,
        fontWeight: 600,
        letterSpacing: "-0.03em",
        color: tone === "ink" ? color.ink : color.darkCream,
        lineHeight: 1,
      }}
    >
      Mualim
    </Interactive.Div>
  </div>
);

export const CaptionBar: React.FC<{
  children: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ children, style }) => (
  <div
    style={{
      position: "absolute",
      left: 0,
      right: 0,
      bottom: space[5],
      display: "flex",
      justifyContent: "center",
      pointerEvents: "none",
      ...style,
    }}
  >
    <div
      style={{
        maxWidth: 1280,
        padding: "16px 28px",
        borderRadius: radius.chip,
        backgroundColor: "rgba(18,19,15,0.82)",
        fontFamily: font.sans,
        fontSize: 30,
        lineHeight: 1.35,
        color: color.paper,
        textAlign: "center",
      }}
    >
      {children}
    </div>
  </div>
);

/**
 * iPhone frame for screen recordings. Pass the recording (or any React node)
 * as children and it fills the screen. Proportions follow the 1179 x 2556
 * iPhone display, with a dynamic island and a titanium body.
 */
export const PhoneFrame: React.FC<{
  width?: number;
  children?: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ width = 400, children, style }) => {
  const height = width * (2556 / 1179);
  const bezel = width * 0.028;
  return (
    <div
      style={{
        width,
        height,
        borderRadius: width * 0.145,
        padding: bezel,
        background: "linear-gradient(150deg, #4a4d46, #14150f 38%, #2b2d28 70%, #3a3d36)",
        boxShadow: "0 50px 120px rgba(18,19,15,0.35)",
        ...style,
      }}
    >
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          borderRadius: width * 0.125,
          overflow: "hidden",
          backgroundColor: color.paperHigh,
        }}
      >
        {children}
        <div
          style={{
            position: "absolute",
            top: width * 0.032,
            left: "50%",
            translate: "-50% 0",
            width: width * 0.3,
            height: width * 0.086,
            borderRadius: radius.pill,
            backgroundColor: "#0b0c0a",
          }}
        />
      </div>
    </div>
  );
};
