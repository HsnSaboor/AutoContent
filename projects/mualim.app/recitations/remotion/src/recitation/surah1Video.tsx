import React from "react";
import { Audio, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { languageById } from "./recitationData";
import { BlackStage, activeWord } from "./ParticleStage";
import { font } from "../ds/tokens";
import "../fonts";
import { BottomRail, END_CARD, EndCard, GlassAyah, Header, TYPE } from "./variants";
import {
  SAHIH_INTERNATIONAL,
  URDU_MAUDUDI,
  YASSER_SURAH1,
  type TranslationVerse,
} from "./data/surah1Full";

export type Surah1Variant = "en-text" | "en-audio" | "ur-text" | "ur-audio";

export type Surah1Props = {
  variant: Surah1Variant;
};

const FPS = 30;
const INTRO = 45;
const VERSE_TAIL = 18;
const TRANS_GAP = 12;
const OUTRO = 30;
const RECITER = "Yasser Al-Dosari";
const RECITER_AVATAR = staticFile("brand/yasser-al-dosari.webp");

const translationOf = (variant: Surah1Variant) =>
  variant.startsWith("en") ? SAHIH_INTERNATIONAL : URDU_MAUDUDI;
const hasTranslationAudio = (variant: Surah1Variant) => variant.endsWith("audio");

const recFrames = (i: number) => Math.round(YASSER_SURAH1[i]!.recitationDurationSec * FPS);
const transFrames = (t: TranslationVerse | undefined) => Math.round((t?.audioDurationSec ?? 0) * FPS);

/** Frames from the start of verse `i` to the start of the next one. */
export const verseBlock = (variant: Surah1Variant, i: number) => {
  const trans = translationOf(variant)[i];
  const audio = hasTranslationAudio(variant) ? transFrames(trans) : 0;
  return recFrames(i) + (audio ? TRANS_GAP + audio : 0) + VERSE_TAIL;
};

export const surah1Starts = (variant: Surah1Variant) => {
  const starts: number[] = [];
  let at = INTRO;
  for (let i = 0; i < YASSER_SURAH1.length; i++) {
    starts.push(at);
    at += verseBlock(variant, i);
  }
  return starts;
};

export const surah1Duration = (variant: Surah1Variant) =>
  surah1Starts(variant)[YASSER_SURAH1.length - 1]! + verseBlock(variant, YASSER_SURAH1.length - 1) + OUTRO + END_CARD;

/** Spread the narration's word timings over the displayed translation words. */
const glossWindows = (text: string, timings: Array<{ start: number; end: number }>) => {
  const words = text.split(/\s+/).filter(Boolean);
  if (!timings.length || !words.length) return [];
  return words.map((_, i) => {
    const a = timings[Math.floor((i * timings.length) / words.length)];
    const b = timings[Math.min(timings.length - 1, Math.ceil(((i + 1) * timings.length) / words.length) - 1)];
    return { start: a?.start ?? 0, end: b?.end ?? 0 };
  });
};

const VerseBody: React.FC<{ variant: Surah1Variant; index: number; vertical: boolean }> = ({
  variant,
  index,
  vertical,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const verse = YASSER_SURAH1[index]!;
  const trans = translationOf(variant)[index];
  const lang = languageById(trans?.languageId ?? "en");
  const rec = recFrames(index);
  const audio = hasTranslationAudio(variant) ? transFrames(trans) : 0;
  const transFrom = rec + TRANS_GAP;
  const inTranslation = audio > 0 && frame >= transFrom;
  const active = inTranslation ? -1 : activeWord(verse.words, frame, fps, 0);
  const windows = glossWindows(trans?.text ?? "", trans?.timings ?? []);
  // Timings are in seconds; keep the last started word lit through pauses.
  const elapsed = (frame - transFrom) / fps;
  const activeGloss = inTranslation
    ? windows.reduce((best, w, i) => (elapsed >= w.start ? i : best), -1)
    : -1;
  const enter = spring({ frame, fps, config: { damping: 20 }, durationInFrames: 24 });

  const words = (trans?.text ?? "").split(/\s+/).filter(Boolean);

  // Fit the ayah and its translation between the header and the footer.
  const availW = width - (vertical ? 144 : 220);
  const availH = height - (vertical ? 90 + 120 : 70 + 90) - (vertical ? 180 : 160);
  const baseArabic = TYPE(vertical).ayah;
  const baseTrans = TYPE(vertical).trans * (lang.dir === "rtl" ? 1.25 : 1);
  const arabicChars = verse.arabicWords.join(" ").length;
  const transChars = trans ? (trans.text ?? "").length : 0;
  const scale = React.useMemo(() => {
    for (let s = 1; s >= 0.3; s -= 0.02) {
      const af = baseArabic * s;
      const tf = baseTrans * s;
      const arabicLines = Math.max(1, Math.ceil((arabicChars * 0.52 * af) / availW));
      const transLines = transChars ? Math.max(1, Math.ceil((transChars * 0.5 * tf) / availW)) : 0;
      const needed = arabicLines * af * 1.6 + (transChars ? 40 * s + transLines * tf * 1.7 : 0);
      if (needed <= availH * 0.95) return s;
    }
    return 0.3;
  }, [availW, availH, baseArabic, baseTrans, arabicChars, transChars]);

  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        // Top-anchored: the ayah must not move when the translation line
        // grows from one line to two.
        justifyContent: "flex-start",
        paddingTop: availH * 0.18,
        opacity: enter,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: (vertical ? 40 : 28) * scale,
          maxWidth: vertical ? 940 : 1600,
        }}
      >
        <GlassAyah
          words={verse.arabicWords}
          active={active}
          fontSize={baseArabic * scale}
          pastColor="#2f8f6f"
          ayahNumber={verse.ayah}
          wordStarts={verse.words.map((w) => w.start)}
        />
        {trans ? (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: "0.25em",
              maxWidth: vertical ? 880 : 1400,
              fontFamily: lang.font,
              fontSize: baseTrans * scale,
              lineHeight: 1.7,
              color: "rgba(244,239,228,0.72)",
              textAlign: "center",
              direction: lang.dir,
            }}
          >
            {words.map((w, i) => (
              <span
                key={i}
                style={{
                  color: i === activeGloss ? "#dca54c" : undefined,
                }}
              >
                {w}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
};

/**
 * Full Surah 1, one verse at a time, recited by Yasser Al-Dosari, with the
 * Sahih International or Urdu Maududi translation, optionally narrated by the
 * matching translation audio pack.
 */
export const Surah1Video: React.FC<Surah1Props> = ({ variant }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const vertical = height > width;
  const trans = translationOf(variant);
  const starts = surah1Starts(variant);
  const total = starts[starts.length - 1]! + verseBlock(variant, YASSER_SURAH1.length - 1);
  const current = starts.reduce((best, s, i) => (frame >= s ? i : best), 0);
  const lang = languageById(trans[0]?.languageId ?? "en");
  const meta = trans[0];

  return (
    <BlackStage particles={vertical ? 110 : 150}>
      <div
        style={{
          position: "absolute",
          inset: vertical ? "90px 72px 120px" : "70px 110px 90px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          opacity: frame >= total + OUTRO ? 0 : 1,
        }}
      >
        <Header
          reciterName={RECITER}
          reciterAvatarUrl={RECITER_AVATAR}
          translationName={meta?.name}
          languageId={lang.id}
          countryCode={meta?.countryCode}
          vertical={vertical}
        />
        {YASSER_SURAH1.map((v, i) => (
          <Sequence key={v.key} from={starts[i]} durationInFrames={verseBlock(variant, i)} layout="none">
            <VerseBody variant={variant} index={i} vertical={vertical} />
          </Sequence>
        ))}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            gap: 18,
            fontFamily: font.sans,
            fontSize: TYPE(vertical).footer,
            letterSpacing: "0.3em",
            textTransform: "uppercase",
            color: "rgba(244,239,228,0.35)",
          }}
        >
          <span>Al-Fatihah 1:{current + 1}</span>
          <span style={{ width: 4, height: 4, borderRadius: 4, backgroundColor: "rgba(220,165,76,0.7)" }} />
          <span style={{ color: "rgba(220,165,76,0.85)" }}>www.mualim.app</span>
        </div>
      </div>
      <BottomRail progress={frame / total} />
      {YASSER_SURAH1.map((v, i) => (
        <Sequence key={`a-${v.key}`} from={starts[i]} durationInFrames={verseBlock(variant, i)}>
          <Audio src={staticFile(v.recitationAudio)} />
          {hasTranslationAudio(variant) && trans[i]?.audioUrl ? (
            <Sequence from={recFrames(i) + TRANS_GAP}>
              <Audio src={staticFile(trans[i]!.audioUrl)} />
            </Sequence>
          ) : null}
        </Sequence>
      ))}
      <Sequence from={total + OUTRO} durationInFrames={END_CARD}>
        <EndCard />
      </Sequence>
    </BlackStage>
  );
};
