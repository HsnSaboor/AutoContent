import React from "react";
import { MacOSCursor } from "@remotion/mac-cursors";
import {
  AbsoluteFill,
  Easing,
  Interactive,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Glow, GoldLightLeakOverlay } from "../components/Atmosphere";
import { Card, LineReveal, LogoMark, Pill } from "../components/Brand";
import { TrimBurst } from "../components/remocn/trim-burst";
import {
  PLAY_STORE_DISPLAY_URL,
  PLAY_STORE_QR_PATH,
  PLAY_STORE_QR_QUIET_ZONE,
  PLAY_STORE_QR_SIZE,
} from "../data/playstoreQr";
import { cream, display, gold, goldLight, mono, muted, ui } from "../theme";

const PLAY_STORE_ICON_PATH =
  "M22.018 13.298l-3.919 2.218-3.515-3.493 3.543-3.521 3.891 2.202a1.49 1.49 0 0 1 0 2.594zM1.337.924a1.486 1.486 0 0 0-.112.568v21.017c0 .217.045.419.124.6l11.155-11.087L1.337.924zm12.207 10.065l3.258-3.238L3.45.195a1.466 1.466 0 0 0-.946-.179l11.04 10.973zm0 2.067l-11 10.933c.298.036.612-.016.906-.183l13.324-7.54-3.23-3.21z";

/** Scene 9: Closing lockup, CTA pill, Play Store QR card, TrimBurst, and macOS pointer cursor. */
export const EndCard: React.FC<{
  title?: string;
  tagline?: string;
  accent?: string;
}> = ({
  title = "mualim.app",
  tagline = "Read, memorize, and understand the Quran",
  accent = gold,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = fps / 30;

  const mark = spring({
    frame: frame - 4 * k,
    fps,
    config: { damping: 17, mass: 1 },
    durationInFrames: Math.round(40 * k),
  });
  const sheen = interpolate(frame, [48 * k, 96 * k], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const qrIn = spring({
    frame: frame - 34 * k,
    fps,
    config: { damping: 20, mass: 0.9 },
    durationInFrames: Math.round(32 * k),
  });

  // Glide the official MacOSCursor onto the "Start now" CTA pill and press.
  const cursorOpacity = interpolate(frame, [50 * k, 62 * k], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const cursorMove = spring({
    frame: frame - 52 * k,
    fps,
    config: { damping: 24, stiffness: 110 },
    durationInFrames: Math.round(30 * k),
  });
  const clickDip = interpolate(frame, [82 * k, 86 * k, 92 * k], [1, 0.88, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const qrViewBox = `${-PLAY_STORE_QR_QUIET_ZONE} ${-PLAY_STORE_QR_QUIET_ZONE} ${
    PLAY_STORE_QR_SIZE + PLAY_STORE_QR_QUIET_ZONE * 2
  } ${PLAY_STORE_QR_SIZE + PLAY_STORE_QR_QUIET_ZONE * 2}`;

  return (
    <AbsoluteFill className="flex items-center justify-center pb-[56px]">
      <Glow size={1080} color={accent} opacity={0.18 * mark} />

      {/* Normalized TrimBurst centered over the "Start now" pill */}
      <TrimBurst
        x={0.135}
        y={0.625}
        count={14}
        innerRadius={70}
        reach={200}
        strokeLength={42}
        weight={2}
        color={accent}
        dots
        jitter={0.65}
        seed={3}
        delay={82}
      />

      <div className="w-full px-[145px] flex items-center justify-between gap-16 relative z-10">
        <div className="flex-1 flex flex-col items-start min-w-0">
          <div
            style={{
              scale: `${0.86 + mark * 0.14}`,
              opacity: mark,
              marginBottom: -4,
              marginLeft: -8,
            }}
          >
            <LogoMark size={216} sheen={sheen} color={accent} />
          </div>

          <LineReveal delay={18} duration={30}>
            <Interactive.Div
              name="URL"
              style={{
                fontFamily: display,
                fontSize: 118,
                letterSpacing: "-0.025em",
                color: cream,
                lineHeight: 1.06,
                textAlign: "left",
              }}
            >
              {title}
            </Interactive.Div>
          </LineReveal>

          <LineReveal delay={34}>
            <Interactive.Div
              name="End tagline"
              style={{
                fontFamily: ui,
                fontSize: 23,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: muted,
                textAlign: "left",
                marginTop: 18,
              }}
            >
              {tagline}
            </Interactive.Div>
          </LineReveal>

          <div className="flex items-center gap-6 mt-10 relative z-20">
            <div style={{ scale: `${clickDip}` }}>
              <Pill delay={50} solid accent={accent}>
                Start now
              </Pill>
            </div>
            <div
              style={{
                fontFamily: ui,
                fontSize: 22,
                color: "rgba(157,179,171,0.92)",
                opacity: spring({
                  frame: frame - 60 * k,
                  fps,
                  config: { damping: 200 },
                }),
              }}
            >
              Free on Web &amp; Google Play
            </div>
          </div>

          <div
            style={{
              marginTop: 40,
              fontFamily: ui,
              fontSize: 18,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "rgba(210,224,218,0.88)",
              opacity: interpolate(frame, [56 * k, 84 * k], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              }),
            }}
          >
            No ads, no data sale
          </div>
        </div>

        {/* Google Play Store QR & link companion card */}
        <Interactive.Div
          name="Play Store QR card"
          className="w-[496px] shrink-0"
          style={{
            opacity: interpolate(frame, [34 * k, 52 * k], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
              easing: Easing.bezier(0.16, 1, 0.3, 1),
            }),
            translate: `0 ${(1 - qrIn) * 34}px`,
            scale: `${0.94 + qrIn * 0.06}`,
          }}
        >
          <Card
            className="w-full px-8 py-8 flex flex-col items-center gap-5"
            style={{
              borderColor: "rgba(220,165,76,0.34)",
              boxShadow:
                "0 36px 90px rgba(0,0,0,0.52), 0 0 60px rgba(220,165,76,0.10), inset 0 1px 0 rgba(255,255,255,0.12)",
            }}
          >
            <div className="flex items-center gap-3">
              <svg
                width={22}
                height={22}
                viewBox="0 0 24 24"
                fill={accent}
                aria-hidden="true"
              >
                <path d={PLAY_STORE_ICON_PATH} />
              </svg>
              <span
                style={{
                  fontFamily: ui,
                  fontSize: 16,
                  letterSpacing: "0.22em",
                  textTransform: "uppercase",
                  color: accent,
                  fontWeight: 600,
                }}
              >
                Google Play · Android
              </span>
            </div>

            <div
              className="rounded-[22px] p-5 flex items-center justify-center"
              style={{
                width: 276,
                height: 276,
                backgroundColor: "#f7f2e7",
                border: "1px solid rgba(220,165,76,0.45)",
                boxShadow: "0 14px 36px rgba(0,0,0,0.42)",
              }}
            >
              <svg
                viewBox={qrViewBox}
                width="100%"
                height="100%"
                shapeRendering="crispEdges"
                role="img"
                aria-label="QR code to install Mualim Quran on Google Play"
              >
                <path d={PLAY_STORE_QR_PATH} fill="#04100d" />
              </svg>
            </div>

            <div
              style={{
                fontFamily: display,
                fontSize: 28,
                color: cream,
                letterSpacing: "-0.01em",
                textAlign: "center",
              }}
            >
              Get Mualim on Android
            </div>

            <div
              className="w-full px-4 py-2.5 rounded-xl border text-center"
              style={{
                backgroundColor: "rgba(4,16,13,0.78)",
                borderColor: "rgba(220,165,76,0.28)",
                fontFamily: mono,
                fontSize: 13.5,
                color: goldLight,
                letterSpacing: "-0.01em",
                whiteSpace: "nowrap",
              }}
            >
              {PLAY_STORE_DISPLAY_URL}
            </div>
          </Card>
        </Interactive.Div>
      </div>

      {/* Official @remotion/mac-cursors pointer hovering over "Start now" */}
      <MacOSCursor
        name="CTA cursor"
        cursor="pointer"
        style={{
          position: "absolute",
          left: interpolate(cursorMove, [0, 1], [540, 232]),
          top: interpolate(cursorMove, [0, 1], [850, 680]),
          width: 44,
          height: 44,
          opacity: cursorOpacity,
          scale: `${clickDip}`,
          zIndex: 50,
          pointerEvents: "none",
        }}
      />

      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `linear-gradient(115deg, transparent ${30 + sheen * 40}%, rgba(242,210,154,0.06) ${38 + sheen * 40}%, transparent ${46 + sheen * 40}%)`,
        }}
      />
      <Sequence durationInFrames={Math.round(22 * k)} name="Gold light leak">
        <GoldLightLeakOverlay seed={5} hueShift={14} />
      </Sequence>
    </AbsoluteFill>
  );
};
