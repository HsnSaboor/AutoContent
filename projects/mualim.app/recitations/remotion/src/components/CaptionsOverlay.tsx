import React, { useMemo } from "react";
import { createTikTokStyleCaptions } from "@remotion/captions";
import {
  AbsoluteFill,
  Sequence,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { VOICEOVER_SCHEDULES, type ScheduledVoiceover } from "../timeline";
import { cream, goldLight, ui } from "../theme";

const CaptionSegment: React.FC<{ schedule: ScheduledVoiceover }> = ({
  schedule,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeMs = (frame / fps) * 1000;

  const pages = useMemo(
    () =>
      createTikTokStyleCaptions({
        captions: schedule.cue.captions,
        combineTokensWithinMilliseconds: 1850,
      }).pages,
    [schedule.cue.captions],
  );

  const activePage = pages.find((page, index) => {
    const next = pages[index + 1];
    const endMs = next ? next.startMs : schedule.cue.durationSec * 1000 + 200;
    return timeMs >= page.startMs && timeMs < endMs;
  });

  if (!activePage) return null;

  const k = fps / 30;
  const age = frame - (activePage.startMs / 1000) * fps;
  const fadeIn = interpolate(age, [0, Math.round(4 * k)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const fadeOut = interpolate(
    frame,
    [schedule.durationInFrames - Math.round(5 * k), schedule.durationInFrames],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  return (
    <AbsoluteFill className="pointer-events-none flex flex-col items-center justify-end pb-[34px]">
      <div
        className="px-7 py-2.5 rounded-full border border-[#dca54c]/25 bg-[#04100d]/85 backdrop-blur-md shadow-[0_8px_32px_rgba(0,0,0,0.45)] max-w-[1140px] text-center"
        style={{
          opacity: fadeIn * fadeOut,
          translate: `0 ${(1 - fadeIn) * 6}px`,
        }}
      >
        <div
          style={{
            fontFamily: ui,
            fontSize: 22,
            fontWeight: 500,
            letterSpacing: "0.005em",
            lineHeight: 1.35,
            whiteSpace: "pre-wrap",
          }}
        >
          {activePage.tokens.map((token, idx) => {
            const spoken = timeMs >= token.fromMs;
            const current = timeMs >= token.fromMs && timeMs < token.toMs;
            return (
              <span
                key={`${token.fromMs}-${idx}`}
                style={{
                  color: current
                    ? goldLight
                    : spoken
                      ? cream
                      : "rgba(239,231,216,0.52)",
                  fontWeight: current ? 600 : 500,
                }}
              >
                {token.text}
              </span>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/**
 * Synchronized lower-third word-by-word caption bar backed by Deepgram Nova-3
 * word timestamps and @remotion/captions paging. Renders only during English
 * voiceover segments and automatically steps aside for Quran recitations.
 */
export const CaptionsOverlay: React.FC<{ enabled?: boolean }> = ({
  enabled = true,
}) => {
  if (!enabled) return null;

  return (
    <AbsoluteFill className="pointer-events-none z-40">
      {VOICEOVER_SCHEDULES.map((sched) => (
        <Sequence
          key={sched.cue.id}
          from={sched.globalFrom}
          durationInFrames={sched.durationInFrames}
          name={`Captions ${sched.cue.id}`}
          layout="none"
        >
          <CaptionSegment schedule={sched} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
