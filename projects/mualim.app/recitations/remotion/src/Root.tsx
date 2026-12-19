import React from "react";
import { Composition, type CalculateMetadataFunction } from "remotion";
import { DEFAULT_RECITATIONS, fetchLiveRecitations } from "./data/recitation";
import { Launch, LaunchSchema, type LaunchProps } from "./Launch";
import { DesignSystem, DesignSystemVertical } from "./scenes/DesignSystem";
import { END_CARD, RecitationLong, RecitationShort, shortDuration, verseSpan, type ShortProps } from "./recitation/variants";
import { TRANSLATION_EN_96_1 } from "./recitation/data/translationEn";
import { Surah1Video, surah1Duration, type Surah1Variant } from "./recitation/surah1Video";
import { RecitationClip, clipDuration, type ClipProps } from "./recitation/RecitationClip";
import { DEFAULT_CLIP } from "./recitation/data/defaultClip";
import { LANGUAGE_META, SURAH1, SURAH1_FULL, SURAH1_GLOSSES } from "./recitation/data/surah1";
import { staticFile } from "remotion";
import { FPS, TOTAL_FRAMES } from "./timeline";
import { gold } from "./theme";

const calculateClipMetadata: CalculateMetadataFunction<ClipProps> = ({ props }) => ({
  durationInFrames: clipDuration(props),
});

const calculateLaunchMetadata: CalculateMetadataFunction<LaunchProps> = async ({
  props,
}) => {
  const recitations = await fetchLiveRecitations(props.recitations);
  return {
    props: {
      ...props,
      recitations,
    },
  };
};


const REC = DEFAULT_RECITATIONS[1]!;
const REC_BASE: ShortProps = {
  variant: "recitation",
  reciterName: REC.reciter,
  reference: SURAH1.reference,
  audioUrl: REC.audioUrl,
  durationSec: REC.durationSec,
  arabicWords: REC.words.map((w) => w.text ?? ""),
  translationWords: [...SURAH1_GLOSSES.en],
  languageId: "en",
  translationName: LANGUAGE_META.en.name,
  translationMode: "ayah" as const,
  fullTranslation: SURAH1_FULL.en,
  countryCode: LANGUAGE_META.en.country,
  reciterAvatarUrl: "https://mualim.app/images/reciters/mishari-rashid-al-afasy.webp",
  words: REC.words.map((w) => ({ w: w.w, start: w.start, end: w.end })),
};
const REC_LONG_VERSES = DEFAULT_RECITATIONS.map((t) => ({
  variant: "recitation" as const,
  reciterName: t.reciter,
  reference: `Surah ${t.verseKey.split(":")[0]}`,
  audioUrl: t.audioUrl,
  durationSec: t.durationSec,
  arabicWords: t.words.map((w) => w.text ?? ""),
  translationWords: REC_BASE.translationWords,
  languageId: "en",
  translationName: LANGUAGE_META.en.name,
  translationMode: "ayah" as const,
  fullTranslation: SURAH1_FULL.en,
  countryCode: LANGUAGE_META.en.country,
  reciterAvatarUrl: "https://mualim.app/images/reciters/mishari-rashid-al-afasy.webp",
  words: t.words.map((w) => ({ w: w.w, start: w.start, end: w.end })),
}));
const REC_LONG_DURATION = REC_LONG_VERSES.reduce((n, v) => n + verseSpan(v.durationSec), 0) + END_CARD;
const REC_TRANS = {
  translationAudioUrl: staticFile("cache/translation/english-sahih/001-v1.opus"),
  translationDurationSec: 7.98,
  translationTimings: [],
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
    <Composition
      id="RecitationClip-916"
      component={RecitationClip}
      durationInFrames={clipDuration(DEFAULT_CLIP)}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={DEFAULT_CLIP}
      calculateMetadata={calculateClipMetadata}
    />
    <Composition
      id="RecitationClip-169"
      component={RecitationClip}
      durationInFrames={clipDuration(DEFAULT_CLIP)}
      fps={30}
      width={1920}
      height={1080}
      defaultProps={DEFAULT_CLIP}
      calculateMetadata={calculateClipMetadata}
    />
    <Composition
      id="MualimLaunch"
      component={Launch}
      durationInFrames={TOTAL_FRAMES}
      fps={FPS}
      width={1920}
      height={1080}
      schema={LaunchSchema}
      calculateMetadata={calculateLaunchMetadata}
      defaultProps={{
        title: "mualim.app",
        tagline: "Read, memorize, and understand the Quran",
        accentColor: gold,
        showCaptions: true,
        recitations: DEFAULT_RECITATIONS,
      }}
    />
    <Composition
      id="DesignSystem"
      component={DesignSystem}
      durationInFrames={1180}
      fps={30}
      width={1920}
      height={1080}
    />
    <Composition
      id="DesignSystemVertical"
      component={DesignSystemVertical}
      durationInFrames={450}
      fps={30}
      width={1080}
      height={1920}
    />


    {(["en-text", "en-audio", "ur-text", "ur-audio"] as Surah1Variant[]).map((variant) => (
      <React.Fragment key={variant}>
        <Composition
          id={`Surah1-${variant}-916`}
          component={Surah1Video}
          durationInFrames={surah1Duration(variant)}
          fps={30}
          width={1080}
          height={1920}
          defaultProps={{ variant }}
        />
        <Composition
          id={`Surah1-${variant}-169`}
          component={Surah1Video}
          durationInFrames={surah1Duration(variant)}
          fps={30}
          width={1920}
          height={1080}
          defaultProps={{ variant }}
        />
      </React.Fragment>
    ))}
    <Composition
      id="RecitationShort"
      component={RecitationShort}
      durationInFrames={shortDuration(REC.durationSec)}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{ ...REC_BASE, variant: "recitation" }}
    />
    <Composition
      id="RecitationTranslation"
      component={RecitationShort}
      durationInFrames={shortDuration(REC.durationSec, TRANSLATION_EN_96_1.durationSec)}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{ ...REC_BASE, ...REC_TRANS, variant: "translation" }}
    />
    <Composition
      id="RecitationBilingual"
      component={RecitationShort}
      durationInFrames={shortDuration(REC.durationSec, TRANSLATION_EN_96_1.durationSec)}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{ ...REC_BASE, ...REC_TRANS, variant: "bilingual" }}
    />
    <Composition
      id="RecitationArabic"
      component={RecitationShort}
      durationInFrames={shortDuration(REC.durationSec)}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{ ...REC_BASE, variant: "arabic" }}
    />
    <Composition
      id="RecitationLong"
      component={RecitationLong}
      durationInFrames={REC_LONG_DURATION}
      fps={30}
      width={1920}
      height={1080}
      defaultProps={{ surahTitle: "Mualim recitation", verses: REC_LONG_VERSES }}
    />
    <Composition
      id="RecitationShortUrdu"
      component={RecitationShort}
      durationInFrames={shortDuration(REC.durationSec)}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{ ...REC_BASE, variant: "bilingual", languageId: "ur", translationWords: [...SURAH1_GLOSSES.ur], translationName: LANGUAGE_META.ur.name, countryCode: LANGUAGE_META.ur.country, fullTranslation: SURAH1_FULL.ur }}
    />
    <Composition
      id="RecitationShortHindi"
      component={RecitationShort}
      durationInFrames={shortDuration(REC.durationSec)}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{ ...REC_BASE, variant: "bilingual", languageId: "hi", translationWords: [...SURAH1_GLOSSES.hi], translationName: LANGUAGE_META.hi.name, countryCode: LANGUAGE_META.hi.country, fullTranslation: SURAH1_FULL.hi }}
    />
    </>
  );
};
