import React from "react";
import { useGsapTimeline } from "@remotion/gsap";
import { Circle, Underline } from "@remotion/rough-notation";
import {
  AbsoluteFill,
  Img,
  Interactive,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Glow, Rule } from "../components/Atmosphere";
import {
  ALAQ,
  ArabicVerse,
  GlossLine,
  LiveAudioVisualizer,
} from "../components/Bits";
import { Card, Eyebrow, LineReveal, LogoMark, Meta } from "../components/Brand";
import { Drift } from "../components/remocn/drift";
import { FirstLight } from "../components/remocn/first-light";
import { RollingNumber } from "../components/remocn/rolling-number";
import { TrimBurst } from "../components/remocn/trim-burst";
import { activeWordAtMs, type RecitationTrack } from "../data/recitation";
import { FRAUNCES_FAMILY } from "../fonts";
import { EASE_OUT, EASE_SNAP, keyframes } from "../lib/keyframes";
import { READER_AUDIO_OFFSET } from "../timeline";
import { cream, display, gold, goldLight, mono, muted, ui } from "../theme";

/** Scene 1: remocn FirstLight cold open with subtle calligraphic mark crest. */
export const ColdOpen: React.FC<{ accent?: string }> = ({ accent = gold }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = fps / 30;
  const markOpacity = interpolate(frame, [26 * k, 54 * k], [0, 0.92], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const markScale = spring({
    frame: frame - 24 * k,
    fps,
    config: { damping: 20, mass: 0.9 },
    durationInFrames: Math.round(32 * k),
  });
  const exit = interpolate(frame, [162 * k, 184 * k], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return (
    <AbsoluteFill style={{ opacity: exit }}>
      <Glow size={1080} color={accent} opacity={0.16} />
      <FirstLight
        name="Mualim"
        tagline="Read, memorize, and understand the Quran"
        accent={accent}
        ink={cream}
        background="transparent"
        fontFamily={FRAUNCES_FAMILY}
        ticks
        theme="dark"
      />
      <div
        className="absolute inset-x-0 flex justify-center pointer-events-none"
        style={{
          top: 148,
          opacity: markOpacity,
          scale: `${0.84 + markScale * 0.16}`,
        }}
      >
        <LogoMark size={136} color={accent} sheen={frame / (90 * k)} />
      </div>
    </AbsoluteFill>
  );
};

/**
 * Scene 2: Word-by-word Quran study powered by REAL cdn.mualim.app
 * Al-Alaq 96:1 Opus recitation and binary protobuf (.pb) word timings.
 */
export const Reader: React.FC<{
  track: RecitationTrack;
  accent?: string;
}> = ({ track, accent = gold }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = fps / 30;

  // GSAP choreographs the left-column feature chips + live CDN recitation badge.
  const scope = useGsapTimeline<HTMLDivElement>(({ timeline, selector }) => {
    timeline
      .from(selector("[data-reader-badge]"), {
        y: 18,
        opacity: 0,
        duration: 0.45,
        delay: 0.25,
        ease: "power3.out",
      })
      .from(
        selector("[data-reader-chip]"),
        {
          y: 16,
          opacity: 0,
          duration: 0.35,
          stagger: 0.12,
          ease: "power2.out",
        },
        "-=0.15",
      );
  });

  const audioLocalFrame = frame - READER_AUDIO_OFFSET;
  const playbackMs = audioLocalFrame >= 0 ? (audioLocalFrame / fps) * 1000 : -1;
  const active = activeWordAtMs(track.words, playbackMs);
  const progress = interpolate(
    audioLocalFrame,
    [0, Math.round(track.durationSec * fps)],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  // Keyframed overshoot + settle on the Mushaf card entrance.
  const card = {
    opacity: keyframes(frame / k, [
      { at: 2, value: 0 },
      { at: 16, value: 1, ease: EASE_OUT },
    ]),
    translate: `0 ${keyframes(frame / k, [
      { at: 2, value: 110 },
      { at: 22, value: -8, ease: EASE_SNAP },
      { at: 34, value: 0, ease: EASE_OUT },
    ])}px`,
    rotate: `${keyframes(frame / k, [
      { at: 2, value: -3.2 },
      { at: 26, value: 0.35, ease: EASE_OUT },
      { at: 38, value: 0, ease: EASE_OUT },
    ])}deg`,
    scale: keyframes(frame / k, [
      { at: 2, value: 0.93 },
      { at: 26, value: 1.015, ease: EASE_OUT },
      { at: 38, value: 1, ease: EASE_OUT },
    ]),
  };

  const rule = interpolate(frame, [28 * k, 200 * k], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const underlineProgress = interpolate(frame, [26 * k, 52 * k], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const words =
    ALAQ.words.length === track.words.length
      ? ALAQ.words
      : track.words.map((w, idx) => w.text ?? ALAQ.words[idx] ?? "");
  const activeTiming = active >= 0 ? track.words[active] : undefined;

  return (
    <Drift grow={0.032}>
      <AbsoluteFill
        ref={scope}
        className="flex flex-row items-center px-[110px] gap-16"
      >
        <div className="w-[620px] flex flex-col gap-7">
          <Eyebrow delay={6} color={accent}>
            Word study
          </Eyebrow>
          <LineReveal delay={12}>
            <Interactive.Div
              name="Reader headline"
              style={{
                fontFamily: display,
                fontSize: 82,
                lineHeight: 1.04,
                color: cream,
                letterSpacing: "-0.02em",
              }}
            >
              <Underline
                color={accent}
                strokeWidth={4}
                padding={{ top: 6 }}
                progress={underlineProgress}
              >
                Words first
              </Underline>
              , then sentences
            </Interactive.Div>
          </LineReveal>
          <LineReveal delay={24}>
            <div
              style={{
                fontFamily: ui,
                fontSize: 25,
                lineHeight: 1.55,
                color: muted,
                maxWidth: 540,
              }}
            >
              Each Arabic word carries its own gloss, root, and exact audio
              timestamp from{" "}
              <span
                style={{ color: goldLight, fontFamily: mono, fontSize: 21 }}
              >
                cdn.mualim.app
              </span>
              .
            </div>
          </LineReveal>

          <div
            data-reader-badge
            className="flex items-center gap-4 px-5 py-3 rounded-2xl border border-[#dca54c]/25 bg-[#071a16]/75 w-fit"
          >
            <Img
              src={staticFile(track.avatar)}
              className="w-11 h-11 rounded-full object-cover border border-[#dca54c]/40"
            />
            <div className="flex flex-col">
              <span
                style={{
                  fontFamily: ui,
                  fontSize: 19,
                  fontWeight: 600,
                  color: cream,
                }}
              >
                {track.reciter}
              </span>
              <span
                style={{
                  fontFamily: mono,
                  fontSize: 15,
                  color: muted,
                }}
              >
                {activeTiming
                  ? `Word ${activeTiming.w} · ${activeTiming.start}ms – ${activeTiming.end}ms`
                  : "096001.opus · 096.pb"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            {["Uthmani V4", "Root morphology", "Word-by-word sync"].map(
              (chip) => (
                <div
                  key={chip}
                  data-reader-chip
                  className="px-4 py-2 rounded-full border border-[#efe7d8]/15 bg-[#efe7d8]/[0.04]"
                  style={{ fontFamily: ui, fontSize: 18, color: cream }}
                >
                  {chip}
                </div>
              ),
            )}
          </div>

          <Rule progress={rule} width={380} />
        </div>

        {/* Fixed normalized TrimBurst coordinates (0..1) behind the Mushaf card */}
        <TrimBurst
          x={0.68}
          y={0.5}
          count={16}
          innerRadius={110}
          reach={320}
          strokeLength={66}
          weight={2.2}
          color={accent}
          dots
          jitter={0.55}
          seed={7}
          delay={Math.round(READER_AUDIO_OFFSET / k)}
          speed={1}
        />

        <Card
          className="relative z-10 w-[940px] px-14 pt-12 pb-10 flex flex-col"
          style={card}
        >
          <div className="flex justify-between items-center">
            <Meta>{ALAQ.reference}</Meta>
            <div className="flex items-center gap-2">
              {words.map((_, i) => (
                <div
                  key={i}
                  style={{
                    width: i === active ? 30 : 9,
                    height: 9,
                    borderRadius: 999,
                    backgroundColor:
                      i <= active ? accent : "rgba(239,231,216,0.18)",
                  }}
                />
              ))}
            </div>
          </div>

          <div className="h-12" />
          <ArabicVerse
            words={words}
            fontSize={78}
            active={active}
          />
          <div className="h-8" />
          <GlossLine glosses={ALAQ.glosses} active={active} delay={18} />

          <div className="mt-8 pt-6 border-t border-[#efe7d8]/10 flex items-center justify-between gap-6">
            <span
              style={{
                fontFamily: mono,
                fontSize: 16,
                color: muted,
                minWidth: 165,
              }}
            >
              {audioLocalFrame >= 0
                ? `${(audioLocalFrame / fps).toFixed(2)}s / ${track.durationSec.toFixed(2)}s`
                : "Synced .pb"}
            </span>
            <LiveAudioVisualizer
              audioSrc={track.audioUrl}
              audioFrame={audioLocalFrame}
              width={620}
              height={46}
              bars={44}
              progress={progress}
              accent={accent}
              showRibbon={false}
            />
          </div>
        </Card>
      </AbsoluteFill>
    </Drift>
  );
};

/** Scene 3: The library numbers counted out via remocn RollingNumber + GSAP. */
export const Numbers: React.FC<{ accent?: string }> = ({ accent = gold }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = fps / 30;

  const scope = useGsapTimeline<HTMLDivElement>(({ timeline, selector }) => {
    timeline.from(selector("[data-lib-row]"), {
      y: 36,
      opacity: 0,
      duration: 0.55,
      stagger: 0.28,
      delay: 0.15,
      ease: "power3.out",
    });
  });

  const drift = keyframes(frame / k, [
    { at: 0, value: 30 },
    { at: 210, value: -24 },
  ]);

  const circleProgress = interpolate(frame, [215 * k, 255 * k], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const rows = [
    {
      value: 312,
      label: "Translations",
      sub: "Parallel compare, translator bios, 80+ languages",
    },
    {
      value: 135,
      label: "Tafsirs",
      sub: "Classical and contemporary exegesis",
    },
    {
      value: 127,
      label: "Reciters",
      sub: "Plus 32 translation audios with word sync",
    },
  ];

  return (
    <Drift grow={0.03}>
      <AbsoluteFill
        ref={scope}
        className="px-[165px] flex flex-col justify-center"
      >
        <div
          className="absolute right-[-50px] top-[30px] pointer-events-none select-none"
          style={{
            fontFamily: display,
            fontSize: 640,
            lineHeight: 1,
            color: "rgba(220,165,76,0.045)",
            letterSpacing: "-0.04em",
            translate: `${drift}px 0`,
          }}
        >
          312
        </div>

        <div className="flex flex-col gap-12 relative z-10">
          <Eyebrow color={accent}>The library</Eyebrow>
          <div className="flex flex-col gap-7">
            {rows.map((r, i) => (
              <div
                key={r.label}
                data-lib-row
                className="flex items-center gap-10"
              >
                <div
                  className="relative"
                  style={{ width: 320, height: 150, flexShrink: 0 }}
                >
                  <RollingNumber
                    from={0}
                    to={r.value}
                    fontSize={132}
                    fontFamily={display}
                    fontWeight={400}
                    align="left"
                    color={cream}
                    speed={1.25}
                    timing={{
                      count: { start: 8 + i * 42, length: 68 },
                    }}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <div
                    style={{
                      fontFamily: ui,
                      fontSize: 28,
                      letterSpacing: "0.22em",
                      textTransform: "uppercase",
                      color: accent,
                      fontWeight: 500,
                    }}
                  >
                    {r.label}
                  </div>
                  <div style={{ fontFamily: ui, fontSize: 22, color: muted }}>
                    {r.sub}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div
          className="absolute right-[165px] bottom-[136px] text-right max-w-[660px]"
          style={{
            fontFamily: ui,
            fontSize: 24,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            color: "rgba(239,231,216,0.88)",
            lineHeight: 1.6,
          }}
        >
          Every translation, tafsir, word-by-word edition, and reciter stream{" "}
          <Circle
            color={accent}
            strokeWidth={3}
            padding={{ top: 6, bottom: 6, left: 14, right: 14 }}
            progress={circleProgress}
          >
            free for everyone
          </Circle>
        </div>
      </AbsoluteFill>
    </Drift>
  );
};
