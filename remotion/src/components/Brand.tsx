import React from "react";
import {
  Interactive,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { MARK_PATH } from "../brand/markPath";
import { cream, display, gold, ui } from "../theme";

const MARK_TRANSFORM = "translate(230,237.5) scale(3.8271604938)";
const MARK_INNER = "translate(0,158) scale(0.1,-0.1)";

/**
 * Calligraphic Mualim mark without the rounded icon frame.
 * `sheen` is a 0..1 sweep position; pass a negative number for none.
 */
export const LogoMark: React.FC<{
  size: number;
  opacity?: number;
  sheen?: number;
  blur?: number;
  color?: string;
}> = ({ size, opacity = 1, sheen = -1, blur = 0, color = gold }) => {
  const raw = React.useId();
  const id = raw.replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 1080 1080"
      style={{
        opacity,
        filter: blur ? `blur(${blur}px)` : undefined,
        overflow: "visible",
      }}
    >
      <defs>
        <linearGradient
          id={`sheen-${id}`}
          gradientUnits="userSpaceOnUse"
          x1={-500 + sheen * 2200}
          y1={0}
          x2={-100 + sheen * 2200}
          y2={1080}
        >
          <stop offset="0" stopColor="rgba(255,255,255,0)" />
          <stop offset="0.5" stopColor="rgba(255,248,230,0.95)" />
          <stop offset="1" stopColor="rgba(255,255,255,0)" />
        </linearGradient>
        <mask id={`mask-${id}`}>
          <g transform={MARK_TRANSFORM}>
            <g transform={MARK_INNER}>
              <path fill="#fff" fillRule="evenodd" d={MARK_PATH} />
            </g>
          </g>
        </mask>
      </defs>
      <g transform={MARK_TRANSFORM}>
        <g transform={MARK_INNER}>
          <path fill={color} fillRule="evenodd" d={MARK_PATH} />
        </g>
      </g>
      {sheen >= 0 ? (
        <rect
          width={1080}
          height={1080}
          fill={`url(#sheen-${id})`}
          mask={`url(#mask-${id})`}
        />
      ) : null}
    </svg>
  );
};

/** Text that slides up out of its own overflow mask. `delay`/`duration` in 30fps beats, auto-scaled to fps. */
export const LineReveal: React.FC<{
  children: React.ReactNode;
  delay?: number;
  duration?: number;
  distance?: number;
  style?: React.CSSProperties;
}> = ({ children, delay = 0, duration = 26, distance = 110, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = fps / 30;
  const p = spring({
    frame: frame - delay * k,
    fps,
    config: { damping: 200, mass: 0.7 },
    durationInFrames: Math.round(duration * k),
  });
  return (
    <div style={{ overflow: "hidden", paddingBottom: "0.14em", ...style }}>
      <div
        style={{
          translate: `0 ${(1 - p) * distance}%`,
          opacity: interpolate(p, [0, 0.35], [0, 1], {
            extrapolateRight: "clamp",
          }),
        }}
      >
        {children}
      </div>
    </div>
  );
};

export const Eyebrow: React.FC<{
  children: React.ReactNode;
  delay?: number;
  color?: string;
}> = ({ children, delay = 0, color = gold }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = fps / 30;
  const p = spring({
    frame: frame - delay * k,
    fps,
    config: { damping: 200 },
    durationInFrames: Math.round(22 * k),
  });
  return (
    <div
      className="flex items-center gap-4"
      style={{
        opacity: p,
        translate: `0 ${(1 - p) * 16}px`,
      }}
    >
      <div
        style={{
          width: 46 * p,
          height: 1,
          backgroundColor: color,
          opacity: 0.85,
        }}
      />
      <Interactive.Div
        name="Eyebrow"
        style={{
          fontFamily: ui,
          fontSize: 20,
          letterSpacing: "0.28em",
          textTransform: "uppercase",
          color,
          fontWeight: 500,
        }}
      >
        {children}
      </Interactive.Div>
    </div>
  );
};

/** Glass card used by the product scenes. */
export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}> = ({ children, className = "", style }) => (
  <div
    className={`rounded-[30px] border border-[#dca54c]/20 ${className}`}
    style={{
      background:
        "linear-gradient(160deg, rgba(239,231,216,0.075) 0%, rgba(18,58,49,0.34) 48%, rgba(4,16,13,0.48) 100%)",
      boxShadow:
        "0 36px 90px rgba(0,0,0,0.46), inset 0 1px 0 rgba(255,255,255,0.10)",
      ...style,
    }}
  >
    {children}
  </div>
);

export const Pill: React.FC<{
  children: React.ReactNode;
  delay?: number;
  solid?: boolean;
  accent?: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({
  children,
  delay = 0,
  solid = false,
  accent = gold,
  className = "",
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = fps / 30;
  const p = spring({
    frame: frame - delay * k,
    fps,
    config: { damping: 16, mass: 0.6 },
  });
  return (
    <div
      className={`inline-flex items-center gap-3 px-7 py-3.5 rounded-full font-medium ${className}`}
      style={{
        border: solid ? "none" : "1px solid rgba(220,165,76,0.38)",
        background: solid ? accent : "rgba(220,165,76,0.08)",
        color: solid ? "#1a1206" : cream,
        fontFamily: ui,
        fontSize: 22,
        letterSpacing: "0.01em",
        scale: `${p}`,
        opacity: p,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

export const Wordmark: React.FC<{
  size?: number;
  delay?: number;
  tracking?: number;
  style?: React.CSSProperties;
}> = ({ size = 150, delay = 0, tracking = 0.08, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = fps / 30;
  const p = spring({
    frame: frame - delay * k,
    fps,
    config: { damping: 200, mass: 0.8 },
    durationInFrames: Math.round(34 * k),
  });
  return (
    <Interactive.Div
      name="Wordmark"
      style={{
        fontFamily: display,
        fontSize: size,
        fontWeight: 400,
        letterSpacing: `${tracking + (1 - p) * 0.25}em`,
        color: cream,
        lineHeight: 1,
        opacity: p,
        ...style,
      }}
    >
      Mualim
    </Interactive.Div>
  );
};

/** Small labelled value used in card headers and badges. */
export const Meta: React.FC<{
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}> = ({ children, className = "", style }) => (
  <div
    className={className}
    style={{
      fontFamily: ui,
      fontSize: 20,
      letterSpacing: "0.18em",
      textTransform: "uppercase",
      color: "rgba(157,179,171,0.92)",
      ...style,
    }}
  >
    {children}
  </div>
);
