import React, { useEffect } from "react";
import { preloadAudio } from "@remotion/preload";
import { AbsoluteFill } from "remotion";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { zColor } from "@remotion/zod-types";
import { z } from "zod";
import "./index.css";
import "./fonts";
import { Backdrop } from "./components/Atmosphere";
import { CaptionsOverlay } from "./components/CaptionsOverlay";
import { focusPull } from "./components/remocn/focus-pull";
import { lensZoom } from "./components/remocn/lens-zoom";
import { lightLeak } from "./components/remocn/light-leak";
import { pushThrough } from "./components/remocn/push-through";
import { whipPan } from "./components/remocn/whip-pan";
import { Soundtrack } from "./audio/Soundtrack";
import { DEFAULT_RECITATIONS, type RecitationTrack } from "./data/recitation";
import { Align } from "./scenes/Align";
import { EndCard } from "./scenes/Closing";
import { Audio, Hifz } from "./scenes/Library";
import { ColdOpen, Numbers, Reader } from "./scenes/Opening";
import { Offline, SearchHadith } from "./scenes/Study";
import { SCENES, TOTAL_FRAMES } from "./timeline";
import { gold, ink } from "./theme";

export { TOTAL_FRAMES };

export const LaunchSchema = z.object({
  title: z.string(),
  tagline: z.string(),
  accentColor: zColor(),
  showCaptions: z.boolean(),
  recitations: z.array(
    z.object({
      id: z.string(),
      reciter: z.string(),
      style: z.string(),
      cdnSlug: z.string(),
      avatar: z.string(),
      verseKey: z.string(),
      audioUrl: z.string(),
      pbUrl: z.string(),
      durationSec: z.number(),
      words: z.array(
        z.object({
          w: z.number(),
          start: z.number(),
          end: z.number(),
          text: z.string().optional(),
        }),
      ),
    }),
  ),
});

export type LaunchProps = z.infer<typeof LaunchSchema>;

export const DEFAULT_LAUNCH_PROPS: LaunchProps = {
  title: "mualim.app",
  tagline: "Read, memorize, and understand the Quran",
  accentColor: gold,
  showCaptions: true,
  recitations: DEFAULT_RECITATIONS,
};

export const Launch: React.FC<LaunchProps> = ({
  title = DEFAULT_LAUNCH_PROPS.title,
  tagline = DEFAULT_LAUNCH_PROPS.tagline,
  accentColor = DEFAULT_LAUNCH_PROPS.accentColor,
  showCaptions = DEFAULT_LAUNCH_PROPS.showCaptions,
  recitations = DEFAULT_LAUNCH_PROPS.recitations,
}) => {
  // Preload live cdn.mualim.app Opus clips so Studio playback & visualization are immediate.
  useEffect(() => {
    const cleanups = recitations.map((r) => preloadAudio(r.audioUrl));
    return () => {
      for (const fn of cleanups) fn();
    };
  }, [recitations]);

  const byId = new Map<string, RecitationTrack>(
    recitations.map((r) => [r.id, r]),
  );
  const readerTrack = byId.get("afasy-96-1") ?? DEFAULT_RECITATIONS[0]!;
  const compareReciters: RecitationTrack[] = [
    byId.get("afasy-1-1") ?? DEFAULT_RECITATIONS[1]!,
    byId.get("alnufais-1-1") ?? DEFAULT_RECITATIONS[2]!,
    byId.get("husary-1-1") ?? DEFAULT_RECITATIONS[3]!,
  ];

  return (
    <AbsoluteFill style={{ backgroundColor: ink }}>
      <Backdrop />
      <TransitionSeries>
        <TransitionSeries.Sequence
          durationInFrames={SCENES.coldOpen.duration}
          name="Cold open"
        >
          <ColdOpen accent={accentColor} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={focusPull({ blur: 18 })}
          timing={linearTiming({ durationInFrames: SCENES.coldOpen.cutOut })}
        />

        <TransitionSeries.Sequence
          durationInFrames={SCENES.reader.duration}
          name="Word by word · Al-Alaq 96:1"
        >
          <Reader track={readerTrack} accent={accentColor} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={whipPan({ direction: "left", blur: 24 })}
          timing={linearTiming({ durationInFrames: SCENES.reader.cutOut })}
        />

        <TransitionSeries.Sequence
          durationInFrames={SCENES.numbers.duration}
          name="Library"
        >
          <Numbers accent={accentColor} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={pushThrough({ zoom: 2.2, blur: 14 })}
          timing={linearTiming({ durationInFrames: SCENES.numbers.cutOut })}
        />

        <TransitionSeries.Sequence
          durationInFrames={SCENES.audio.duration}
          name="Audio · 3 Reciters"
        >
          <Audio reciters={compareReciters} accent={accentColor} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={lightLeak({
            colors: ["#dca54c", "#f2d29a", "#1d5a4a", "#fff7e6"],
            origin: "right",
            intensity: 0.9,
          })}
          timing={linearTiming({ durationInFrames: SCENES.audio.cutOut })}
        />

        <TransitionSeries.Sequence
          durationInFrames={SCENES.hifz.duration}
          name="Hifz"
        >
          <Hifz accent={accentColor} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={lensZoom({
            redScale: 1,
            greenScale: 1,
            blueScale: 1,
            blurSamples: 2,
            lensSteps: 2,
          })}
          timing={linearTiming({ durationInFrames: SCENES.hifz.cutOut })}
        />

        <TransitionSeries.Sequence
          durationInFrames={SCENES.align.duration}
          name="Align"
        >
          <Align accent={accentColor} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={whipPan({ direction: "right", blur: 22 })}
          timing={linearTiming({ durationInFrames: SCENES.align.cutOut })}
        />

        <TransitionSeries.Sequence
          durationInFrames={SCENES.search.duration}
          name="Search and hadith"
        >
          <SearchHadith accent={accentColor} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={focusPull({ blur: 16 })}
          timing={linearTiming({ durationInFrames: SCENES.search.cutOut })}
        />

        <TransitionSeries.Sequence
          durationInFrames={SCENES.offline.duration}
          name="Offline"
        >
          <Offline accent={accentColor} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={pushThrough({ zoom: 2.0, blur: 12 })}
          timing={linearTiming({ durationInFrames: SCENES.offline.cutOut })}
        />

        <TransitionSeries.Sequence
          durationInFrames={SCENES.endCard.duration}
          name="End card"
        >
          <EndCard title={title} tagline={tagline} accent={accentColor} />
        </TransitionSeries.Sequence>
      </TransitionSeries>

      <Soundtrack total={TOTAL_FRAMES} recitations={recitations} />
      <CaptionsOverlay enabled={showCaptions} />
    </AbsoluteFill>
  );
};
