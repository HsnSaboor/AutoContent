import React from "react";
import { useGsapTimeline } from "@remotion/gsap";
import { Highlight } from "@remotion/rough-notation";
import {
  AbsoluteFill,
  Interactive,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { CheckRow } from "../components/Bits";
import { Card, Eyebrow, LineReveal, Meta } from "../components/Brand";
import { Drift } from "../components/remocn/drift";
import { RollingNumber } from "../components/remocn/rolling-number";
import { SimulatedCursor } from "../components/remocn/simulated-cursor";
import { cream, display, gold, muted, ui } from "../theme";

const QUERY = "mercy";
const SCOPES = ["Translations", "Transliteration", "Tafsir", "Topics", "Roots"];

/** Scene 7: Search across every form of a verse + Hadith shelf with RollingNumber. */
export const SearchHadith: React.FC<{ accent?: string }> = ({
  accent = gold,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = fps / 30;

  const typed = Math.max(
    0,
    Math.min(QUERY.length, Math.floor((frame - 22 * k) / (6 * k))),
  );
  const field = spring({
    frame: frame - 10 * k,
    fps,
    config: { damping: 200 },
    durationInFrames: Math.round(24 * k),
  });
  const caret = Math.floor(frame / (8 * k)) % 2 === 0;
  const highlightP = interpolate(frame, [26 * k, 50 * k], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <Drift grow={0.03}>
      <AbsoluteFill className="px-[145px] flex flex-row items-center gap-20">
        <div className="w-[880px] flex flex-col gap-8">
          <Eyebrow color={accent}>Search</Eyebrow>
          <LineReveal delay={8}>
            <Interactive.Div
              name="Search headline"
              style={{
                fontFamily: display,
                fontSize: 82,
                lineHeight: 1.06,
                color: cream,
                letterSpacing: "-0.02em",
              }}
            >
              Find any verse by{" "}
              <Highlight
                color="rgba(220,165,76,0.28)"
                padding={{ top: 4, bottom: 4, left: 10, right: 10 }}
                progress={highlightP}
              >
                meaning
              </Highlight>
            </Interactive.Div>
          </LineReveal>

          <div
            className="flex items-center gap-5 px-9 py-6 rounded-full"
            style={{
              border: "1px solid rgba(220,165,76,0.45)",
              background: "rgba(239,231,216,0.05)",
              opacity: field,
              scale: `${0.96 + field * 0.04}`,
              boxShadow: "0 0 42px rgba(220,165,76,0.12)",
            }}
          >
            <svg width={30} height={30} viewBox="0 0 24 24">
              <circle
                cx={10.5}
                cy={10.5}
                r={7}
                fill="none"
                stroke={accent}
                strokeWidth={2}
              />
              <path
                d="M16 16 L22 22"
                stroke={accent}
                strokeWidth={2}
                strokeLinecap="round"
              />
            </svg>
            <div
              style={{
                fontFamily: ui,
                fontSize: 38,
                color: cream,
                letterSpacing: "0.01em",
              }}
            >
              {QUERY.slice(0, typed)}
            </div>
            <div
              style={{
                width: 2,
                height: 40,
                backgroundColor: accent,
                opacity: typed < QUERY.length || caret ? 1 : 0,
              }}
            />
          </div>

          <div className="flex gap-3 flex-wrap">
            {SCOPES.map((s, i) => {
              const p = spring({
                frame: frame - (46 + i * 7) * k,
                fps,
                config: { damping: 200 },
                durationInFrames: Math.round(18 * k),
              });
              return (
                <div
                  key={s}
                  className="px-5 py-2.5 rounded-full border border-[#efe7d8]/16"
                  style={{
                    fontFamily: ui,
                    fontSize: 21,
                    color: p > 0.5 ? cream : muted,
                    background:
                      p > 0.5 ? "rgba(220,165,76,0.11)" : "transparent",
                    opacity: p,
                    translate: `0 ${(1 - p) * 12}px`,
                  }}
                >
                  {s}
                </div>
              );
            })}
          </div>
        </div>

        <Card
          className="flex-1 px-14 py-12"
          style={{
            translate: `0 ${(1 - field) * 60}px`,
            opacity: field,
          }}
        >
          <Meta>Hadith library</Meta>
          <div className="h-5" />
          <div className="relative w-full h-[132px]">
            <RollingNumber
              from={0}
              to={45}
              fontSize={122}
              fontFamily={display}
              fontWeight={400}
              align="left"
              color={cream}
              speed={1.3}
              timing={{ count: { start: 10, length: 70 } }}
            />
          </div>
          <div className="h-3" />
          <div
            style={{
              fontFamily: ui,
              fontSize: 27,
              color: muted,
              lineHeight: 1.5,
              maxWidth: 430,
            }}
          >
            books free to read in Arabic plus translations
          </div>
          <div className="h-9" />
          <div
            style={{ height: 1, backgroundColor: "rgba(220,165,76,0.32)" }}
          />
          <div className="h-7" />
          <div className="flex items-baseline gap-4">
            <div className="relative w-[360px] h-[82px]">
              <RollingNumber
                from={0}
                to={325072}
                fontSize={72}
                fontFamily={display}
                fontWeight={400}
                align="left"
                color={cream}
                speed={1.2}
                timing={{ count: { start: 22, length: 90 } }}
              />
            </div>
            <div
              style={{
                fontFamily: ui,
                fontSize: 22,
                letterSpacing: "0.2em",
                textTransform: "uppercase",
                color: accent,
              }}
            >
              hadith
            </div>
          </div>
        </Card>

        <SimulatedCursor
          color={cream}
          size={30}
          points={[
            { x: 460, y: 560, hold: 30, click: true },
            { x: 240, y: 690, hold: 45, click: true },
          ]}
        />
      </AbsoluteFill>
    </Drift>
  );
};

/** Scene 8: Offline mode with GSAP signal drop & Madinah pack progress. */
export const Offline: React.FC<{ accent?: string }> = ({ accent = gold }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = fps / 30;

  const scope = useGsapTimeline<HTMLDivElement>(({ timeline, selector }) => {
    timeline.from(selector("[data-offline-panel]"), {
      x: 34,
      opacity: 0,
      duration: 0.55,
      delay: 0.35,
      ease: "power3.out",
    });
  });

  const bars = [0, 1, 2, 3].map((i) =>
    interpolate(frame, [(16 + i * 6) * k, (28 + i * 6) * k], [1, 0.12], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }),
  );
  const pack = interpolate(frame, [40 * k, 128 * k], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <Drift grow={0.03}>
      <AbsoluteFill
        ref={scope}
        className="px-[165px] flex flex-col justify-center gap-11"
      >
        <div className="flex items-center gap-10">
          <div className="flex items-end gap-2 h-16">
            {bars.map((b, i) => (
              <div
                key={i}
                style={{
                  width: 12,
                  height: 18 + i * 15,
                  borderRadius: 3,
                  backgroundColor: i === 0 ? accent : cream,
                  opacity: b,
                }}
              />
            ))}
          </div>
          <Eyebrow delay={4} color={accent}>
            Offline
          </Eyebrow>
        </div>

        <LineReveal delay={6}>
          <Interactive.Div
            name="Offline headline"
            style={{
              fontFamily: display,
              fontSize: 94,
              color: cream,
              letterSpacing: "-0.02em",
              lineHeight: 1.02,
            }}
          >
            The app works with no signal
          </Interactive.Div>
        </LineReveal>

        <div className="flex gap-24 items-center mt-2">
          <div className="flex flex-col gap-5 w-[640px]">
            <CheckRow delay={26}>Chapter data</CheckRow>
            <CheckRow delay={38}>Mushaf pages</CheckRow>
            <CheckRow delay={50}>Translations</CheckRow>
            <CheckRow delay={62}>Reciter audio</CheckRow>
          </div>

          <div
            data-offline-panel
            className="flex-1 flex flex-col gap-5 px-9 py-8 rounded-3xl border border-[#dca54c]/25 bg-[#071a16]/70"
          >
            <div className="flex justify-between items-center">
              <Meta>Madinah offline pack</Meta>
              <Meta style={{ color: accent }}>{Math.round(pack * 100)}%</Meta>
            </div>
            <div className="h-2 rounded-full bg-[#efe7d8]/15 overflow-hidden">
              <div
                style={{
                  width: `${pack * 100}%`,
                  height: "100%",
                  borderRadius: 999,
                  background: `linear-gradient(90deg, rgba(220,165,76,0.45), ${accent})`,
                  boxShadow: `0 0 18px ${accent}`,
                }}
              />
            </div>
            <div
              style={{
                fontFamily: ui,
                fontSize: 23,
                color: muted,
                lineHeight: 1.5,
              }}
            >
              Offline packs with Opus recitations and word-sync protobufs cached
              locally.
            </div>
          </div>
        </div>
      </AbsoluteFill>
    </Drift>
  );
};
