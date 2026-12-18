import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { gold, greenMid, ink } from "../theme";

/** Faint eight-fold girih lattice, drifting smoothly across 60fps frames. */
export const Girih: React.FC<{ opacity?: number; scale?: number }> = ({
  opacity = 0.085,
  scale = 1,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = (frame * 30) / fps;
  return (
    <AbsoluteFill>
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 1920 1080"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <pattern
            id="girih"
            width={180 * scale}
            height={180 * scale}
            patternUnits="userSpaceOnUse"
            patternTransform={`translate(${(t * 0.12) % (180 * scale)} ${(t * 0.05) % (180 * scale)}) rotate(${t * 0.01})`}
          >
            <g stroke={gold} strokeWidth={1} fill="none" opacity={opacity}>
              <rect x={18} y={18} width={144} height={144} />
              <rect
                x={18}
                y={18}
                width={144}
                height={144}
                transform="rotate(45 90 90)"
              />
              <circle cx={90} cy={90} r={44} />
              <path d="M0 90 H180 M90 0 V180" />
              <path d="M18 18 L162 162 M162 18 L18 162" opacity={0.35} />
            </g>
          </pattern>
        </defs>
        <rect width="1920" height="1080" fill="url(#girih)" />
      </svg>
    </AbsoluteFill>
  );
};

const NOISE =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='320' height='320'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)' opacity='0.55'/></svg>\")";

/** Film grain, re-seeded on a short cycle so it flickers instead of sliding. */
export const Grain: React.FC<{ opacity?: number }> = ({ opacity = 0.14 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = (frame * 30) / fps;
  const seed = Math.floor(t / 2) % 4;
  const offsets = [
    [0, 0],
    [-37, 21],
    [19, -43],
    [-11, -17],
  ];
  const [x, y] = offsets[seed] ?? [0, 0];
  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        backgroundImage: NOISE,
        backgroundPosition: `${x}px ${y}px`,
        backgroundRepeat: "repeat",
        mixBlendMode: "overlay",
        opacity,
      }}
    />
  );
};

export const Vignette: React.FC<{ strength?: number }> = ({
  strength = 0.72,
}) => (
  <AbsoluteFill
    style={{
      pointerEvents: "none",
      background: `radial-gradient(115% 85% at 50% 48%, transparent 38%, rgba(2,8,6,${strength}) 100%)`,
    }}
  />
);

/** Full-frame emerald-and-gold field shared by every scene. */
export const Backdrop: React.FC<{ warmth?: number; opacity?: number }> = ({
  warmth = 0.12,
  opacity = 1,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = (frame * 30) / fps;
  const drift = Math.sin(t * 0.006) * 40;
  return (
    <AbsoluteFill style={{ backgroundColor: ink }}>
      <AbsoluteFill
        style={{
          opacity,
          background: `radial-gradient(130% 95% at ${50 + drift / 40}% -10%, rgba(29,90,74,0.62) 0%, rgba(12,42,36,0.86) 42%, ${ink} 100%)`,
        }}
      />
      <AbsoluteFill
        style={{
          background: `radial-gradient(48% 42% at 50% 54%, rgba(220,165,76,${warmth}), transparent 72%)`,
        }}
      />
      <Girih />
      <AbsoluteFill
        style={{
          background: `linear-gradient(to top, rgba(4,16,13,0.9), transparent 45%)`,
        }}
      />
      <Vignette />
      <Grain />
    </AbsoluteFill>
  );
};

/** Subtle golden bloom behind focal marks. */
export const Glow: React.FC<{
  size?: number;
  color?: string;
  opacity?: number;
}> = ({ size = 720, color = gold, opacity = 0.22 }) => (
  <AbsoluteFill
    style={{
      justifyContent: "center",
      alignItems: "center",
      pointerEvents: "none",
    }}
  >
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: `radial-gradient(circle, ${color} 0%, transparent 68%)`,
        opacity,
        filter: "blur(18px)",
      }}
    />
  </AbsoluteFill>
);

/**
 * Warm golden light leak for the closing card, painted with CSS gradients.
 * The WebGL version from @remotion/effects is prettier but needs a GL2 context
 * per tab, and the software renderer drops it mid-render on long timelines.
 */
export const GoldLightLeakOverlay: React.FC<{
  seed?: number;
  hueShift?: number;
}> = ({ seed = 2, hueShift = 18 }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const p = interpolate(frame, [0, Math.max(1, durationInFrames - 1)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const x = -20 + p * 150;
  const y = 30 + Math.sin(p * Math.PI) * 30;
  const hue = 34 + hueShift;
  return (
    <AbsoluteFill
      style={{ pointerEvents: "none", mixBlendMode: "screen", opacity: 0.55 }}
    >
      <div
        style={{
          position: "absolute",
          inset: "-25%",
          background: `radial-gradient(55% 45% at ${x}% ${y}%, hsla(${hue}, 92%, 62%, 0.55), transparent 70%)`,
          filter: "blur(70px)",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: "-25%",
          background: `linear-gradient(${100 + seed * 3}deg, transparent ${x - 20}%, hsla(${hue + 4}, 95%, 72%, 0.30) ${x}%, transparent ${x + 18}%)`,
          filter: "blur(46px)",
        }}
      />
    </AbsoluteFill>
  );
};

/** Thin gold rule that draws itself in. */
export const Rule: React.FC<{
  progress: number;
  width?: number;
  opacity?: number;
}> = ({ progress, width = 420, opacity = 0.8 }) => (
  <div
    style={{
      width: width * progress,
      height: 2,
      opacity,
      background: `linear-gradient(90deg, ${gold}, rgba(220,165,76,0.05))`,
    }}
  />
);

export const greenLine = `rgba(${parseInt(greenMid.slice(1, 3), 16)},${parseInt(greenMid.slice(3, 5), 16)},${parseInt(greenMid.slice(5, 7), 16)},0.45)`;
