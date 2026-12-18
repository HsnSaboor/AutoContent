import React from "react";
import { useGsapTimeline } from "@remotion/gsap";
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
import { Glow } from "../components/Atmosphere";
import { ArabicVerse, FATIHA, LiveAudioVisualizer } from "../components/Bits";
import { Card, Eyebrow, LineReveal, Meta, Pill } from "../components/Brand";
import { Drift } from "../components/remocn/drift";
import { FlowField } from "../components/remocn/flow-field";
import { PerWordCrossfade } from "../components/remocn/per-word-crossfade";
import { SimulatedCursor } from "../components/remocn/simulated-cursor";
import { TrimBurst } from "../components/remocn/trim-burst";
import { activeWordAtMs, type RecitationTrack } from "../data/recitation";
import { AUDIO_RECITER_OFFSETS } from "../timeline";
import { cream, display, gold, goldLight, mono, muted, ui } from "../theme";

/**
 * Scene 4: Real 3-reciter comparison powered by live cdn.mualim.app audio,
 * real .pb timings per reciter, FlowField background, SimulatedCursor, and
 * @remotion/media-utils frequency spectrum + waveform visualization.
 */
export const Audio: React.FC<{
  reciters: RecitationTrack[];
  accent?: string;
}> = ({ reciters, accent = gold }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = fps / 30;

  const scope = useGsapTimeline<HTMLDivElement>(({ timeline, selector }) => {
    timeline.from(selector("[data-reciter-card]"), {
      y: 28,
      opacity: 0,
      duration: 0.45,
      stagger: 0.14,
      delay: 0.25,
      ease: "power3.out",
    });
  });

  // Determine which of the 3 reciters is currently playing from cdn.mualim.app.
  let activeIdx = 0;
  for (let i = 0; i < AUDIO_RECITER_OFFSETS.length; i++) {
    const seg = AUDIO_RECITER_OFFSETS[i];
    if (seg && frame >= seg.localFrom) activeIdx = i;
  }
  const activeSeg =
    AUDIO_RECITER_OFFSETS[activeIdx] ?? AUDIO_RECITER_OFFSETS[0];
  const activeTrack = reciters[activeIdx] ?? reciters[0];

  const audioLocalFrame = frame - activeSeg.localFrom;
  const playbackMs = audioLocalFrame >= 0 ? (audioLocalFrame / fps) * 1000 : -1;
  const activeWord = activeTrack
    ? activeWordAtMs(activeTrack.words, playbackMs)
    : -1;
  const progress = interpolate(
    audioLocalFrame,
    [0, activeSeg.durationInFrames],
    [0.02, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  const ring = interpolate(
    frame,
    [
      AUDIO_RECITER_OFFSETS[0].localFrom,
      AUDIO_RECITER_OFFSETS[2].localFrom +
        AUDIO_RECITER_OFFSETS[2].durationInFrames,
    ],
    [0, 1],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );

  const enter = spring({
    frame,
    fps,
    config: { damping: 200 },
    durationInFrames: Math.round(24 * k),
  });

  const words = FATIHA.words;

  return (
    <AbsoluteFill
      ref={scope}
      className="flex flex-col items-center justify-center gap-8"
    >
      <div className="absolute inset-0 opacity-45">
        <FlowField
          particles={220}
          speed={0.45}
          background="transparent"
          color="rgba(239,231,216,0.38)"
          accent={accent}
          accentRatio={0.22}
          strokeWidth={1.3}
          seed={4}
        />
      </div>
      <Glow size={1150} color={accent} opacity={0.13} />

      <Eyebrow color={accent}>Audio · cdn.mualim.app</Eyebrow>

      {/* Remocn PerWordCrossfade headline */}
      <div className="relative h-[96px] w-[1400px]">
        <PerWordCrossfade
          fromText="Play one ayah on repeat"
          toText="Compare up to three reciters"
          fontSize={70}
          fontWeight={400}
          fontFamily={display}
          color={cream}
          speed={0.62}
        />
      </div>

      {/* Three real reciters selectable strip */}
      <div className="grid grid-cols-3 gap-6 w-[1440px] relative z-10">
        {reciters.slice(0, 3).map((rec, i) => {
          const isSelected = i === activeIdx;
          return (
            <div
              key={rec.id}
              data-reciter-card
              className="rounded-2xl px-6 py-4 flex items-center gap-4 border"
              style={{
                borderColor: isSelected ? accent : "rgba(239,231,216,0.14)",
                background: isSelected
                  ? "rgba(220,165,76,0.13)"
                  : "rgba(7,26,22,0.72)",
                boxShadow: isSelected
                  ? "0 18px 46px rgba(220,165,76,0.16)"
                  : "none",
              }}
            >
              <Img
                src={staticFile(rec.avatar)}
                className="w-16 h-16 rounded-full object-cover border-2"
                style={{
                  borderColor: isSelected ? accent : "rgba(239,231,216,0.22)",
                }}
              />
              <div className="flex flex-col gap-1 min-w-0">
                <div
                  className="truncate"
                  style={{
                    fontFamily: ui,
                    fontSize: 22,
                    fontWeight: 600,
                    color: isSelected ? goldLight : cream,
                  }}
                >
                  {rec.reciter}
                </div>
                <div
                  style={{
                    fontFamily: mono,
                    fontSize: 15,
                    color: isSelected ? accent : muted,
                  }}
                >
                  {isSelected
                    ? `Playing 1:1 · ${rec.durationSec.toFixed(2)}s`
                    : `${rec.style} · ${rec.durationSec.toFixed(2)}s`}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Real Quran verse synced to active reciter's .pb word timing */}
      <div className="relative z-10 px-10 py-3 rounded-2xl border border-[#dca54c]/20 bg-[#04100d]/60">
        <ArabicVerse
          words={words}
          fontSize={82}
          active={activeWord}
        />
      </div>

      {/* Live audio-reactive waveform driven by @remotion/media-utils */}
      <div
        className="flex items-center gap-12 relative z-10"
        style={{
          opacity: enter,
          translate: `0 ${(1 - enter) * 32}px`,
        }}
      >
        <svg width={96} height={96} viewBox="0 0 104 104">
          <circle
            cx={52}
            cy={52}
            r={50}
            fill="none"
            stroke="rgba(220,165,76,0.22)"
            strokeWidth={2}
          />
          <circle
            cx={52}
            cy={52}
            r={50}
            fill="none"
            stroke={accent}
            strokeWidth={3}
            strokeLinecap="round"
            strokeDasharray={314}
            strokeDashoffset={314 * (1 - ring)}
            transform="rotate(-90 52 52)"
          />
          <path d="M42 34 L70 52 L42 70 Z" fill={accent} />
        </svg>
        <LiveAudioVisualizer
          audioSrc={activeTrack?.audioUrl ?? ""}
          audioFrame={audioLocalFrame}
          width={1220}
          height={170}
          bars={72}
          progress={progress}
          accent={accent}
          showRibbon
        />
      </div>

      <div className="flex gap-5 relative z-10">
        <Pill delay={32} accent={accent}>
          127 reciters + 32 translation audios
        </Pill>
        <Pill delay={44} accent={accent}>
          Unlimited streaming on every voice
        </Pill>
      </div>

      {/* Remocn SimulatedCursor clicking reciter 1 -> 2 -> 3 synchronized with cdn.mualim.app stems */}
      <SimulatedCursor
        color={cream}
        size={34}
        points={[
          { x: 220, y: 520, hold: 105 },
          { x: 505, y: 428, hold: 59, click: true },
          { x: 1060, y: 428, hold: 54, click: true },
          { x: 1585, y: 428, hold: 80, click: true },
        ]}
        timing={{
          "leg:0": { start: 105, length: 95 },
          "leg:1": { start: 187, length: 90 },
          "leg:2": { start: 265, length: 120 },
        }}
      />
    </AbsoluteFill>
  );
};

/** Scene 5: Hifz memorization with GSAP blanking reveal + TrimBurst + SimulatedCursor. */
export const Hifz: React.FC<{ accent?: string }> = ({ accent = gold }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = fps / 30;

  const card = spring({
    frame: frame - 6 * k,
    fps,
    config: { damping: 18 },
    durationInFrames: Math.round(36 * k),
  });

  const blankCount = Math.max(
    0,
    Math.min(4, Math.floor((frame - 48 * k) / (20 * k))),
  );
  const blanked = [0, 1, 2, 3].slice(0, blankCount);
  const revealed = frame > 146 * k;
  const ring = interpolate(frame, [118 * k, 188 * k], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <Drift grow={0.03}>
      <AbsoluteFill className="flex flex-col items-center justify-center gap-10">
        <Eyebrow color={accent}>Hifz</Eyebrow>
        <LineReveal delay={8}>
          <Interactive.Div
            name="Hifz headline"
            style={{
              fontFamily: display,
              fontSize: 74,
              color: cream,
              letterSpacing: "-0.01em",
            }}
          >
            Cover the words, keep the markers
          </Interactive.Div>
        </LineReveal>

        <TrimBurst
          x={0.5}
          y={0.48}
          count={16}
          innerRadius={130}
          reach={360}
          strokeLength={62}
          weight={2}
          color={accent}
          dots
          jitter={0.6}
          seed={11}
          delay={146}
        />

        <Card
          className="relative z-10 w-[1180px] px-16 pt-12 pb-10"
          style={{
            opacity: card,
            translate: `0 ${(1 - card) * 70}px`,
          }}
        >
          <div className="flex justify-between items-center">
            <Meta>{FATIHA.reference}</Meta>
            <div className="flex items-center gap-4">
              <Meta style={{ color: revealed ? accent : undefined }}>
                {revealed ? "Revealed" : `Blanks ${blankCount} of 4`}
              </Meta>
              <div
                className="px-5 py-2 rounded-full font-medium"
                style={{
                  fontFamily: ui,
                  fontSize: 18,
                  backgroundColor: revealed ? accent : "rgba(220,165,76,0.14)",
                  color: revealed ? "#1a1206" : goldLight,
                  border: "1px solid rgba(220,165,76,0.45)",
                }}
              >
                {revealed ? "Mastered" : "Reveal"}
              </div>
            </div>
          </div>
          <div className="h-8" />
          <ArabicVerse
            words={FATIHA.words}
            fontSize={122}
            blanked={revealed ? [] : blanked}
            active={revealed ? -1 : -2}
          />
        </Card>

        <div className="flex items-center gap-8 mt-2">
          <svg width={86} height={86} viewBox="0 0 86 86">
            <circle
              cx={43}
              cy={43}
              r={38}
              fill="none"
              stroke="rgba(220,165,76,0.2)"
              strokeWidth={2}
            />
            <circle
              cx={43}
              cy={43}
              r={38}
              fill="none"
              stroke={accent}
              strokeWidth={3}
              strokeLinecap="round"
              strokeDasharray={239}
              strokeDashoffset={239 * (1 - ring)}
              transform="rotate(-90 43 43)"
            />
          </svg>
          <div className="flex flex-col gap-1.5">
            <div
              style={{
                fontFamily: ui,
                fontSize: 26,
                letterSpacing: "0.22em",
                textTransform: "uppercase",
                color: accent,
              }}
            >
              Spaced review
            </div>
            <div style={{ fontFamily: ui, fontSize: 23, color: muted }}>
              Hifz practice is free forever and runs offline on your device.
            </div>
          </div>
        </div>

        <SimulatedCursor
          color={cream}
          size={32}
          points={[
            { x: 1120, y: 660, hold: 0 },
            { x: 1120, y: 660, hold: 98 },
            { x: 1475, y: 400, hold: 60, click: true },
          ]}
        />
      </AbsoluteFill>
    </Drift>
  );
};
