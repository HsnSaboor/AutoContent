import React from "react";
import { Audio, interpolate, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { languageById } from "./recitationData";
import { activeWord } from "./ParticleStage";
import { ScenicStage } from "./ScenicStage";
import { EngagementPrompt } from "./EngagementPrompt";
import { font } from "../ds/tokens";
import "../fonts";
import {
  BottomRail,
  END_CARD,
  EndCard,
  GlassAyah,
  Header,
  TEXT_SHADOW_STRONG,
  TEXT_SHADOW_SUBTLE,
  TYPE,
} from "./variants";

export type WordTimingProp = { w: number; start: number; end: number };

export type ClipVerse = {
  ayah: number;
  arabicWords: string[];
  words: WordTimingProp[];
  recitationAudio: string;
  recitationDurationSec: number;
  translationText: string;
  translationAudio?: string;
  translationDurationSec?: number;
  translationTimings?: WordTimingProp[];
};

export type ClipProps = {
  variant: "recitation" | "translation" | "bilingual" | "arabic";
  surahTitle: string;
  reference: string;
  reciterName: string;
  reciterStyle?: string;
  reciterAvatarUrl?: string;
  translationName?: string;
  languageId: string;
  countryCode?: string;
  bgVideo?: string;
  scenicTheme?: string;
  scenicScrim?: number;
  verses: ClipVerse[];
};

const FPS = 30;
const INTRO = 12;
const TAIL = 4;
const TRANS_GAP = 6;
const OUTRO = 12;

const recFrames = (v: ClipVerse) => Math.round(v.recitationDurationSec * FPS);
const transFrames = (v: ClipVerse) => Math.round((v.translationDurationSec ?? 0) * FPS);

export const verseBlock = (v: ClipVerse) =>
  recFrames(v) + (v.translationAudio ? TRANS_GAP + transFrames(v) : 0) + TAIL;

export const clipStarts = (verses: ClipVerse[]) => {
  const starts: number[] = [];
  let at = INTRO;
  for (const verse of verses) {
    starts.push(at);
    at += verseBlock(verse);
  }
  return starts;
};

export const clipDuration = (props: ClipProps) => {
  const starts = clipStarts(props.verses);
  const last = props.verses[props.verses.length - 1];
  if (!last) return INTRO + OUTRO + END_CARD;
  return (starts[starts.length - 1] ?? INTRO) + verseBlock(last) + OUTRO + END_CARD;
};

const SPACE_LESS_LOCALES: Record<string, string> = {
  zh: "zh",
  japanese: "ja",
  thai: "th",
  khmer: "km",
  burmese: "my",
};

const CJK_LANGS = new Set(["zh", "japanese", "ko"]);
const TALL_INDIC_SEA_LANGS = new Set([
  "bn",
  "assamese",
  "hi",
  "mr",
  "nepali",
  "ta",
  "telugu",
  "gujarati",
  "gurmukhi",
  "kannada",
  "malayalam",
  "sinhala",
  "thai",
  "khmer",
  "burmese",
]);

/** Split translation text into display/highlight tokens, handling space-less scripts via Intl.Segmenter. */
const segmentTranslation = (text: string, languageId: string): string[] => {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const locale = SPACE_LESS_LOCALES[languageId];
  if (!locale) return trimmed.split(/\s+/).filter(Boolean);
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const seg = new Intl.Segmenter(locale, { granularity: "word" });
    const tokens: string[] = [];
    for (const part of seg.segment(trimmed)) {
      const piece = part.segment.trim();
      if (!piece) continue;
      if (!part.isWordLike && tokens.length > 0) {
        tokens[tokens.length - 1] += piece;
      } else {
        tokens.push(piece);
      }
    }
    if (tokens.length > 0) return tokens;
  }
  return trimmed.match(/.{1,3}/gu) ?? [trimmed];
};

/** Spread narration word timings over the displayed translation words. */
const glossWindows = (words: string[], timings: WordTimingProp[]) => {
  if (!timings.length || !words.length) return [];
  return words.map((_, i) => {
    const a = timings[Math.floor((i * timings.length) / words.length)];
    const b = timings[Math.min(timings.length - 1, Math.ceil(((i + 1) * timings.length) / words.length) - 1)];
    return { start: a?.start ?? 0, end: b?.end ?? 0 };
  });
};

const VerseBody: React.FC<{
  verse: ClipVerse;
  visible: boolean;
  vertical: boolean;
  languageId: string;
}> = ({ verse, visible, vertical, languageId }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const lang = languageById(languageId);
  const spaceLess = Boolean(SPACE_LESS_LOCALES[lang.id]);
  const isInter = lang.font.startsWith("Inter");
  const isNastaliq = lang.font.includes("Nastaliq");
  const transLineHeight = isNastaliq
    ? 2.05
    : lang.dir === "rtl" || TALL_INDIC_SEA_LANGS.has(lang.id)
      ? 1.75
      : 1.55;
  const charWidthFactor = CJK_LANGS.has(lang.id)
    ? 0.95
    : TALL_INDIC_SEA_LANGS.has(lang.id)
      ? 0.62
      : 0.5;
  const rec = recFrames(verse);
  const audio = verse.translationAudio ? transFrames(verse) : 0;
  const transFrom = rec + TRANS_GAP;
  const inTranslation = audio > 0 && frame >= transFrom;
  const active = inTranslation ? -1 : activeWord(verse.words, frame, fps, 0);
  const words = React.useMemo(
    () => segmentTranslation(verse.translationText, lang.id),
    [verse.translationText, lang.id],
  );
  const windows = glossWindows(words, verse.translationTimings ?? []);
  const elapsed = (frame - transFrom) / fps;
  const activeGloss = inTranslation
    ? windows.reduce((best, w, i) => (elapsed >= w.start ? i : best), -1)
    : -1;
  const blockFrames = verseBlock(verse);
  const enter = spring({ frame, fps, config: { damping: 20, stiffness: 170, mass: 0.7 }, durationInFrames: 16 });
  const exitStart = Math.max(0, blockFrames - 8);
  const exit = interpolate(frame, [exitStart, Math.max(exitStart + 1, blockFrames)], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const verseOpacity = enter * exit;
  const verseY = interpolate(enter, [0, 1], [16, 0]) + interpolate(exit, [0, 1], [-10, 0]);
  const verseScale = interpolate(enter, [0, 1], [0.985, 1]);

  // One line at a time: 5 words on 9:16, 10 on 16:9, for Arabic and translation.
  const perPage = vertical ? 5 : 10;
  const transPerPage = spaceLess ? (vertical ? 6 : 12) : perPage;
  const arabicPages = Math.max(1, Math.ceil(verse.arabicWords.length / perPage));
  const lastWordEndMs = verse.words[verse.words.length - 1]?.end ?? 0;
  const afterRecitation =
    inTranslation || (verse.words.length > 0 && (frame / fps) * 1000 > lastWordEndMs);
  const arabicPage =
    active >= 0
      ? Math.min(arabicPages - 1, Math.floor(active / perPage))
      : afterRecitation
        ? arabicPages - 1
        : 0;
  const arabicFrom = arabicPage * perPage;
  const pageArabic = verse.arabicWords.slice(arabicFrom, arabicFrom + perPage);
  const activeLocal = active >= 0 ? active - arabicFrom : -1;

  const transPages = Math.max(1, Math.ceil(words.length / transPerPage));
  const lastTransEndSec = verse.translationTimings?.[verse.translationTimings.length - 1]?.end ?? 0;
  const afterTranslation =
    inTranslation &&
    (verse.translationTimings?.length ?? 0) > 0 &&
    (frame - transFrom) / fps > lastTransEndSec;
  const transPage =
    inTranslation && activeGloss >= 0
      ? Math.min(transPages - 1, Math.floor(activeGloss / transPerPage))
      : inTranslation
        ? afterTranslation
          ? transPages - 1
          : 0
        : active >= 0
          ? Math.min(
              transPages - 1,
              Math.floor(
                (verse.arabicWords.length > 1
                  ? active / (verse.arabicWords.length - 1)
                  : Math.min(1, frame / Math.max(1, rec))) * transPages,
              ),
            )
          : afterRecitation
            ? transPages - 1
            : 0;
  const transFromIdx = transPage * transPerPage;
  const pageWords = words.slice(transFromIdx, transFromIdx + transPerPage);

  // Fit the page inside the space between the header and the elevated footer/engagement area.
  const { width, height } = useVideoConfig();
  const availW = width - (vertical ? 144 : 220);
  const availH = height - (vertical ? 90 + 300 : 68 + 140) - (vertical ? 180 : 150);
  const baseArabic = TYPE(vertical).ayah;
  const baseTrans = TYPE(vertical).trans * (lang.dir === "rtl" ? 1.18 : 1);
  const arabicChars = pageArabic.join(" ").length;
  const transChars = visible ? pageWords.join(spaceLess ? "" : " ").length : 0;
  const scale = React.useMemo(() => {
    for (let s = 1; s >= 0.3; s -= 0.02) {
      const af = baseArabic * s;
      const tf = baseTrans * s;
      const arabicLines = Math.max(1, Math.ceil((arabicChars * 0.52 * af) / availW));
      const transLines = transChars
        ? Math.max(1, Math.ceil((transChars * charWidthFactor * tf) / availW))
        : 0;
      const needed =
        arabicLines * af * 1.62 + (transChars ? 44 * s + transLines * tf * transLineHeight : 0);
      if (needed <= availH * 0.94) return s;
    }
    return 0.3;
  }, [availW, availH, baseArabic, baseTrans, arabicChars, transChars, charWidthFactor, transLineHeight]);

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
        paddingTop: availH * (vertical ? 0.16 : 0.12),
        opacity: verseOpacity,
        transform: `translateY(${verseY}px) scale(${verseScale})`,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: (vertical ? 44 : 32) * scale,
          maxWidth: vertical ? 940 : 1620,
        }}
      >
        <GlassAyah
          words={pageArabic}
          active={activeLocal}
          fontSize={baseArabic * scale}
          pastColor="#52e0aa"
          ayahNumber={arabicPage === arabicPages - 1 ? verse.ayah : undefined}
          wordStarts={verse.words.slice(arabicFrom, arabicFrom + perPage).map((w) => w.start)}
        />
        {visible && words.length ? (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: spaceLess ? 0 : "0.26em",
              maxWidth: vertical ? 900 : 1480,
              fontFamily: lang.font,
              fontSize: baseTrans * scale,
              fontWeight: isInter ? 600 : 400,
              fontSynthesis: isInter ? undefined : "none",
              lineHeight: transLineHeight,
              letterSpacing: isInter ? "-0.005em" : 0,
              color: "rgba(255, 252, 245, 0.96)",
              textAlign: "center",
              direction: lang.dir,
              textShadow: TEXT_SHADOW_STRONG,
            }}
          >
            {pageWords.map((w, i) => (
              <span
                key={i}
                style={{
                  // Color only: a weight change reflows the line and flickers.
                  color: i + transFromIdx === activeGloss ? "#ffd57a" : undefined,
                  maxWidth: "100%",
                  overflowWrap: "anywhere",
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

/** A full clip: one or more ayat, each recited (and optionally narrated). */
export const RecitationClip: React.FC<ClipProps> = (props) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const vertical = height > width;
  const starts = clipStarts(props.verses);
  const last = props.verses[props.verses.length - 1];
  const total = last ? (starts[starts.length - 1] ?? INTRO) + verseBlock(last) : INTRO;
  const lang = languageById(props.languageId);
  const showTranslation = props.variant !== "arabic";

  // Schedule the Follow + Like motion graphic cleanly for both Shorts and Longs.
  const ENGAGE_DURATION = 135;
  const isLongVideo = total > FPS * 180;
  const engageStarts = isLongVideo
    ? [Math.round(total * 0.15), Math.round(total * 0.75)]
    : total > INTRO + ENGAGE_DURATION + 30
      ? [Math.max(INTRO + 45, Math.round(total * 0.52))]
      : [];

  const stageOpacity = interpolate(frame, [total, total + OUTRO], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <ScenicStage
      bgVideo={props.bgVideo}
      scrim={props.scenicScrim}
      particles={vertical ? 110 : 150}
    >
      <div
        style={{
          position: "absolute",
          // Lifted bottom inset moves reference • www.mualim.app toward vertical center
          // and keeps it clear of Shorts/Reels/TikTok bottom overlays.
          inset: vertical ? "90px 72px 260px" : "68px 110px 96px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          opacity: stageOpacity,
        }}
      >
        <Header
          reciterName={props.reciterName}
          reciterStyle={props.reciterStyle}
          reciterAvatarUrl={props.reciterAvatarUrl ? staticFile(props.reciterAvatarUrl) : undefined}
          translationName={props.translationName}
          languageId={lang.id}
          countryCode={props.countryCode}
          vertical={vertical}
        />
        {props.verses.map((verse, i) => (
          <Sequence key={`${verse.ayah}-${i}`} from={starts[i]} durationInFrames={verseBlock(verse)} layout="none">
            <VerseBody
              verse={verse}
              visible={showTranslation}
              vertical={vertical}
              languageId={props.languageId}
            />
          </Sequence>
        ))}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: vertical ? 24 : 16,
          }}
        >
          <div
            style={{
              display: "inline-flex",
              justifyContent: "center",
              alignItems: "center",
              gap: 18,
              padding: vertical ? "12px 30px" : "10px 28px",
              borderRadius: 999,
              backgroundColor: "rgba(6, 13, 11, 0.66)",
              border: "1px solid rgba(255, 224, 150, 0.32)",
              boxShadow: "0 10px 28px rgba(0,0,0,0.48), inset 0 1px 0 rgba(255,255,255,0.18)",
              backdropFilter: "blur(14px) saturate(150%)",
              fontFamily: font.sans,
              fontSize: TYPE(vertical).footer,
              fontWeight: 700,
              letterSpacing: vertical ? "0.16em" : "0.22em",
              whiteSpace: "nowrap",
              maxWidth: "100%",
              textTransform: "uppercase",
              color: "#f8f4ec",
              textShadow: TEXT_SHADOW_SUBTLE,
            }}
          >
            <span>{props.reference}</span>
            <span style={{ width: 5, height: 5, borderRadius: 5, backgroundColor: "#ffd57a" }} />
            <span style={{ color: "#ffd57a" }}>www.mualim.app</span>
          </div>
          <div style={{ minHeight: vertical ? 72 : 64, display: "flex", alignItems: "center", justifyContent: "center" }}>
            {engageStarts.map((fromFrame, idx) => (
              <Sequence
                key={`engage-${idx}`}
                from={fromFrame}
                durationInFrames={ENGAGE_DURATION}
                layout="none"
              >
                <EngagementPrompt vertical={vertical} durationInFrames={ENGAGE_DURATION} />
              </Sequence>
            ))}
          </div>
        </div>
      </div>
      <BottomRail progress={frame / total} />
      {props.verses.map((verse, i) => {
        const rFrames = recFrames(verse);
        const tFrames = verse.translationAudio ? transFrames(verse) : 0;
        return (
          <Sequence key={`a-${verse.ayah}-${i}`} from={starts[i]} durationInFrames={verseBlock(verse)}>
            <Audio
              src={staticFile(verse.recitationAudio)}
              volume={(f) =>
                interpolate(f, [0, 2], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) *
                interpolate(f, [Math.max(2, rFrames - 3), Math.max(3, rFrames)], [1, 0], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                })
              }
            />
            {verse.translationAudio ? (
              <Sequence from={rFrames + TRANS_GAP}>
                <Audio
                  src={staticFile(verse.translationAudio)}
                  volume={(f) =>
                    interpolate(f, [0, 2], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) *
                    interpolate(f, [Math.max(2, tFrames - 3), Math.max(3, tFrames)], [1, 0], {
                      extrapolateLeft: "clamp",
                      extrapolateRight: "clamp",
                    })
                  }
                />
              </Sequence>
            ) : null}
          </Sequence>
        );
      })}
      <Sequence from={total + OUTRO} durationInFrames={END_CARD}>
        <EndCard />
      </Sequence>
    </ScenicStage>
  );
};
