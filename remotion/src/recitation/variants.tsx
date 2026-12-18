import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { languageById } from "./recitationData";
import { BlackStage, QURAN_ORNAMENTS, ReciterChip, activeWord } from "./ParticleStage";
import { font } from "../ds/tokens";
import "../fonts";
import {
  PLAY_STORE_QR_PATH,
  PLAY_STORE_QR_QUIET_ZONE,
  PLAY_STORE_QR_SIZE,
} from "../data/playstoreQr";
import { CTA_TTS } from "./data/ctaVoice";

export type WordTimingProp = { w: number; start: number; end: number };

export type ShortProps = {
  variant: "recitation" | "translation" | "bilingual" | "arabic";
  reciterName: string;
  reciterAvatarUrl?: string;
  reference: string;
  audioUrl: string;
  durationSec: number;
  arabicWords: string[];
  translationWords: string[];
  translationName?: string;
  /** "ayah": the verse as one sentence. "wbw": the current word gloss. */
  translationMode?: "ayah" | "wbw";
  fullTranslation?: string;
  countryCode?: string;
  languageId: string;
  words: WordTimingProp[];
  translationAudioUrl?: string;
  translationDurationSec?: number;
  translationTimings?: WordTimingProp[];
};

/**
 * Type scale, in px at 1080. Vertical frames are read on a phone (closer),
 * wide frames on a desktop (further), so the wide sizes are a touch larger.
 */
export const TYPE = (vertical: boolean) =>
  vertical
    ? { ayah: 104, ayahHero: 76, ayahLong: 104, trans: 38, transHero: 46, transLong: 40, brand: 26, name: 22, meta: 17, footer: 19 }
    : { ayah: 104, ayahHero: 76, ayahLong: 112, trans: 42, transHero: 50, transLong: 44, brand: 24, name: 24, meta: 18, footer: 18 };

/** App emerald (lit for black), gold highlight, paper ink. */
const EMERALD_LIT = "#2f8f6f";
const YELLOW = "#dca54c";
const CREAM = "#f4efe4";

const flag = (cc: string) =>
  cc.toUpperCase().replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));

const INTRO = 45;
const OUTRO = 30;
export const END_CARD = 120;
const TRANS_GAP = 12;

export const shortMain = (durationSec: number, translationDurationSec = 0) =>
  INTRO +
  Math.round(durationSec * 30) +
  (translationDurationSec ? TRANS_GAP + Math.round(translationDurationSec * 30) : 0);

export const shortDuration = (durationSec: number, translationDurationSec = 0) =>
  shortMain(durationSec, translationDurationSec) + OUTRO + END_CARD;

export const verseSpan = (durationSec: number) => shortMain(durationSec) + OUTRO;

/** Time windows for the app's glosses, spread over the narration's word timings. */
const glossWindows = (glosses: string[], stt: WordTimingProp[]) => {
  const n = stt.length;
  const g = glosses.length;
  if (n === 0 || g === 0) return [];
  return glosses.map((text, i) => {
    const a = stt[Math.floor((i * n) / g)];
    const b = stt[Math.min(n - 1, Math.ceil(((i + 1) * n) / g) - 1)];
    return { text, start: a?.start ?? 0, end: b?.end ?? 0 };
  });
};

const activeWindow = (windows: Array<{ start: number; end: number }>, ms: number) =>
  windows.findIndex((w) => ms >= w.start && ms < w.end);

/** The app icon from static/images/pwa: the green field with the mark. */
const MualimMark: React.FC<{ size: number; color?: string }> = ({ size }) => (
  <Img
    src={staticFile("brand/app-icon.png")}
    width={size}
    height={size}
    style={{ width: size, height: size, borderRadius: size * 0.24, display: "block" }}
  />
);

const Avatar: React.FC<{ src?: string; name: string; size: number }> = ({ src, name, size }) => {
  const [failed, setFailed] = React.useState(false);
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("");
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size,
        overflow: "hidden",
        backgroundColor: "rgba(244,239,228,0.10)",
        border: "1px solid rgba(220,165,76,0.45)",
        position: "relative",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <span style={{ fontFamily: font.sans, fontSize: size * 0.36, color: CREAM }}>{initials}</span>
      {src && !failed ? (
        <Img
          src={src}
          onError={() => setFailed(true)}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : null}
    </div>
  );
};

export const Header: React.FC<{
  reciterName: string;
  reciterAvatarUrl?: string;
  translationName?: string;
  /** "ayah": the verse as one sentence. "wbw": the current word gloss. */
  translationMode?: "ayah" | "wbw";
  fullTranslation?: string;
  languageId: string;
  countryCode?: string;
  vertical: boolean;
}> = ({ reciterName, reciterAvatarUrl, translationName, languageId, countryCode, vertical }) => {
  const lang = languageById(languageId);
  const scale = vertical ? 1 : 1.15;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 24 * scale,
        width: "100%",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12 * scale }}>
        <MualimMark size={52 * scale} />
        <span
          style={{
            fontFamily: font.sans,
            fontSize: TYPE(vertical).brand * scale,
            fontWeight: 600,
            letterSpacing: "-0.02em",
            color: CREAM,
          }}
        >
          Mualim
        </span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 14 * scale }}>
        <Avatar src={reciterAvatarUrl} name={reciterName} size={54 * scale} />
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ fontFamily: font.sans, fontSize: TYPE(vertical).name * scale, fontWeight: 600, color: CREAM }}>
            {reciterName}
          </span>
          <span
            style={{
              fontFamily: font.sans,
              fontSize: TYPE(vertical).meta * scale,
              letterSpacing: "0.16em",
              textTransform: "uppercase",
              color: "rgba(244,239,228,0.5)",
            }}
          >
            Murattal
          </span>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10 * scale,
          padding: `${8 * scale}px ${16 * scale}px`,
          borderRadius: 999,
          border: "1px solid rgba(244,239,228,0.18)",
          backgroundColor: "rgba(244,239,228,0.05)",
        }}
      >
        <span style={{ fontSize: 22 * scale }}>{countryCode ? flag(countryCode) : ""}</span>
        <span style={{ fontFamily: font.sans, fontSize: TYPE(vertical).meta * scale, fontWeight: 600, color: CREAM }}>
          {lang.label}
        </span>
        {translationName ? (
          <span style={{ fontFamily: font.sans, fontSize: TYPE(vertical).meta * scale - 1, color: "rgba(244,239,228,0.55)" }}>
            {translationName}
          </span>
        ) : null}
      </div>
    </div>
  );
};

/**
 * One ayah with a liquid glass pill over the current word. The pill lives
 * inside the active word, so its width always matches the word, and it
 * springs in on each change.
 */
export const GlassAyah: React.FC<{
  words: string[];
  active: number;
  fontSize: number;
  pastColor: string;
  ayahNumber?: number;
}> = ({ words, active, fontSize, pastColor, ayahNumber }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const refs = React.useRef<Array<HTMLSpanElement | null>>([]);
  const [maxH, setMaxH] = React.useState(0);

  // One measurement per verse: the tallest word sets the pill height.
  React.useLayoutEffect(() => {
    const heights = (refs.current ?? [])
      .filter((el): el is HTMLSpanElement => Boolean(el))
      .map((el) => el.offsetHeight);
    setMaxH(heights.length ? Math.max(...heights) : 0);
  }, [words, fontSize]);

  const pillHeight = maxH > 0 ? maxH + fontSize * 0.1 : fontSize * 1.7;

  return (
    <div
      dir="rtl"
      className="mualim-quran"
      style={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        gap: fontSize * 0.3,
        fontFamily: font.quran,
        fontSize,
        lineHeight: 1.6,
        padding: "10px 0",
      }}
    >
      {words.map((w, i) => {
        const on = i === active;
        const pill = spring({
          frame: frame - (on ? 0 : 1),
          fps,
          config: { damping: 22, stiffness: 160, mass: 0.5 },
          durationInFrames: 10,
        });
        const clean = w
          .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
          .replace(QURAN_ORNAMENTS, "")
          .trim();
        return (
          <span
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            style={{
              position: "relative",
              display: "inline-block",
              color: on ? YELLOW : i < active ? pastColor : CREAM,
              textShadow: on ? "0 0 34px rgba(220,165,76,0.55)" : "none",
            }}
          >
            {on ? (
              <span
                className="squircle-pill"
                style={{
                  position: "absolute",
                  left: "-0.22em",
                  right: "-0.22em",
                  top: "50%",
                  height: pillHeight,
                  translate: "0 -50%",
                  borderRadius: 999,
                  overflow: "hidden",
                  // Glass: a specular pool top-left over a warm tint, with a lit rim.
                  background:
                    "radial-gradient(120% 90% at 28% 4%, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.12) 36%, rgba(255,255,255,0.02) 62%), linear-gradient(180deg, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0.03) 22%, rgba(255,255,255,0.02) 78%, rgba(220,165,76,0.16) 100%), linear-gradient(140deg, rgba(220,165,76,0.20) 0%, rgba(255,255,255,0.06) 48%, rgba(220,165,76,0.14) 100%)",
                  border: "1px solid rgba(255,255,255,0.34)",
                  boxShadow:
                    "0 10px 34px rgba(0,0,0,0.35), 0 0 26px rgba(220,165,76,0.20), inset 0 1px 0 rgba(255,255,255,0.65), inset 0 -10px 18px rgba(255,255,255,0.06)",
                  backdropFilter: "blur(12px) saturate(150%)",
                  scale: `${0.7 + pill * 0.3}`,
                  opacity: pill,
                }}
              >
                {/* One sheen sweep per word change. Transform only, no repaint. */}
                <span
                  style={{
                    position: "absolute",
                    top: "-20%",
                    bottom: "-20%",
                    width: "52%",
                    rotate: "8deg",
                    translate: `${-70 + pill * 190}% 0`,
                    background:
                      "linear-gradient(100deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.30) 38%, rgba(255,255,255,0.62) 50%, rgba(255,255,255,0.30) 62%, rgba(255,255,255,0) 100%)",
                  }}
                />
              </span>
            ) : null}
            <span style={{ position: "relative" }}>{clean}</span>
          </span>
        );
      })}
      {ayahNumber ? (
        // One marker, monochrome gold: a ring around the ayah number. The mushaf
        // ۝ glyph is a color font (pink and teal), so it is not used here.
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: fontSize * 0.62,
            height: fontSize * 0.62,
            borderRadius: "50%",
            border: "1px solid rgba(220,165,76,0.55)",
            boxShadow: "inset 0 0 18px rgba(220,165,76,0.18)",
            color: YELLOW,
            fontFamily: font.sans,
            fontSize: fontSize * 0.3,
            marginInlineStart: fontSize * 0.16,
            alignSelf: "center",
          }}
        >
          {ayahNumber}
        </span>
      ) : null}
    </div>
  );
};

/** Full-bleed progress line, hugging the bottom edge. */
export const BottomRail: React.FC<{ progress: number }> = ({ progress }) => (
  <div
    style={{
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      height: 6,
      backgroundColor: "rgba(244,239,228,0.12)",
    }}
  >
    <div
      style={{
        width: `${Math.min(1, Math.max(0, progress)) * 100}%`,
        height: "100%",
        background: `linear-gradient(90deg, ${EMERALD_LIT}, ${YELLOW})`,
      }}
    />
  </div>
);

export const EndCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 200 }, durationInFrames: 24 });
  const qrViewBox = `${-PLAY_STORE_QR_QUIET_ZONE} ${-PLAY_STORE_QR_QUIET_ZONE} ${
    PLAY_STORE_QR_SIZE + PLAY_STORE_QR_QUIET_ZONE * 2
  } ${PLAY_STORE_QR_SIZE + PLAY_STORE_QR_QUIET_ZONE * 2}`;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 36, opacity: enter }}>
      <Audio src={staticFile(CTA_TTS.audioFile)} />
      <MualimMark size={150} />
      <div
        style={{
          fontFamily: font.sans,
          fontSize: 104,
          fontWeight: 600,
          letterSpacing: "-0.03em",
          color: CREAM,
          textAlign: "center",
        }}
      >
        Read, listen, memorize.
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 34 }}>
        <div
          style={{
            padding: "18px 40px",
            borderRadius: 999,
            backgroundColor: EMERALD_LIT,
            color: "#04120d",
            fontFamily: font.sans,
            fontSize: 32,
            fontWeight: 600,
          }}
        >
          Start reading free
        </div>
        <div
          style={{
            width: 168,
            height: 168,
            borderRadius: 18,
            backgroundColor: "#f7f2e7",
            padding: 12,
            display: "flex",
          }}
        >
          <svg viewBox={qrViewBox} width="100%" height="100%" shapeRendering="crispEdges">
            <path d={PLAY_STORE_QR_PATH} fill="#04100d" />
          </svg>
        </div>
      </div>
      <div
        style={{
          fontFamily: font.sans,
          fontSize: 26,
          letterSpacing: "0.2em",
          textTransform: "uppercase",
          color: "rgba(244,239,228,0.5)",
        }}
      >
        mualim.app · free on Google Play
      </div>
    </AbsoluteFill>
  );
};

/** One ayah short, 9:16, black stage with white particles. */
export const RecitationShort: React.FC<ShortProps> = ({
  variant,
  reciterName,
  reciterAvatarUrl,
  reference,
  audioUrl,
  durationSec,
  arabicWords,
  translationWords,
  translationName,
  translationMode = "ayah",
  fullTranslation,
  countryCode,
  languageId,
  words,
  translationAudioUrl,
  translationDurationSec = 0,
  translationTimings = [],
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const vertical = height > width;
  const lang = languageById(languageId);
  const recFrames = Math.round(durationSec * 30);
  const transFrom = INTRO + recFrames + TRANS_GAP;
  const transFrames = translationDurationSec ? Math.round(translationDurationSec * 30) : 0;
  const main = shortMain(durationSec, translationDurationSec);
  const inTranslation = transFrames > 0 && frame >= transFrom;
  const active = activeWord(words, frame, fps, INTRO);
  const windows = glossWindows(translationWords, translationTimings);
  const activeGloss = inTranslation
    ? activeWindow(windows, ((frame - transFrom) / fps) * 1000)
    : active;
  const showTranslation = variant !== "arabic";
  const translationHero = variant === "translation";
  const progress = (frame - INTRO) / (durationSec * fps + transFrames);
  const enter = spring({ frame: frame - 4, fps, config: { damping: 20 }, durationInFrames: 30 });

  return (
    <BlackStage particles={vertical ? 110 : 150}>
      <Sequence from={INTRO}>
        <Audio src={audioUrl} />
      </Sequence>
      {translationAudioUrl ? (
        <Sequence from={transFrom}>
          <Audio src={translationAudioUrl} />
        </Sequence>
      ) : null}
      <div
        style={{
          position: "absolute",
          inset: vertical ? "90px 72px 120px" : "70px 110px 90px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          opacity: frame >= main + OUTRO ? 0 : enter,
        }}
      >
        <Header
          reciterName={reciterName}
          reciterAvatarUrl={reciterAvatarUrl}
          translationName={translationName}
          languageId={languageId}
          countryCode={countryCode}
          vertical={vertical}
        />
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: vertical ? 44 : 30,
            paddingBottom: vertical ? 120 : 60,
          }}
        >
          <GlassAyah
            words={arabicWords}
            active={active}
            fontSize={translationHero ? TYPE(vertical).ayahHero : TYPE(vertical).ayah}
            pastColor={EMERALD_LIT}
            ayahNumber={Number(reference.split(":")[1]) || undefined}
          />
          {showTranslation && translationMode === "ayah" && fullTranslation ? (
            <div
              style={{
                // Flex-wrap, not spaces: removing the space characters keeps the
                // Urdu face happy, but inline spans then have no break opportunity.
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "center",
                gap: "0.25em",
                maxWidth: vertical ? 860 : 1300,
                fontFamily: lang.font,
                fontSize: translationHero ? TYPE(vertical).transHero : TYPE(vertical).trans,
                lineHeight: 1.6,
                color: "rgba(244,239,228,0.72)",
                textAlign: "center",
                direction: lang.dir,
              }}
            >
              {fullTranslation.split(/\s+/).map((w, i) => (
                <span key={i}>{w}</span>
              ))}
            </div>
          ) : null}
          {showTranslation && translationMode === "wbw" ? (
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "center",
                gap: 14,
                maxWidth: vertical ? 820 : 1300,
                fontFamily: lang.font,
                fontSize: translationHero ? TYPE(vertical).transHero : TYPE(vertical).trans,
                lineHeight: 1.5,
                color: "rgba(244,239,228,0.55)",
                textAlign: "center",
                direction: lang.dir,
              }}
            >
              {translationWords.map((w, i) => (
                <span
                  key={i}
                  style={{
                    color: i === (inTranslation ? activeGloss : active) ? YELLOW : undefined,
                    fontWeight: i === (inTranslation ? activeGloss : active) ? 600 : 400,
                  }}
                >
                  {w}
                </span>
              ))}
            </div>
          ) : null}
        </div>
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
          <span>{reference}</span>
          <span style={{ width: 4, height: 4, borderRadius: 4, backgroundColor: "rgba(220,165,76,0.7)" }} />
          <span style={{ color: "rgba(220,165,76,0.85)" }}>www.mualim.app</span>
        </div>
      </div>
      <BottomRail progress={progress} />
      <Sequence from={main + OUTRO} durationInFrames={END_CARD}>
        <EndCard />
      </Sequence>
    </BlackStage>
  );
};

export type LongProps = {
  surahTitle: string;
  verses: ShortProps[];
};

/** Long form, 16:9: ayat in order with a running header. */
export const RecitationLong: React.FC<LongProps> = ({ surahTitle, verses }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const vertical = height > width;
  const starts = verses.reduce<number[]>((acc, v, i) => {
    acc.push(i === 0 ? 0 : (acc[i - 1] ?? 0) + verseSpan(verses[i - 1]!.durationSec));
    return acc;
  }, []);
  const total = verses.reduce((n, v) => n + verseSpan(v.durationSec), 0);
  const index = starts.reduce((best, s, i) => (frame >= s ? i : best), 0);
  const verse = verses[index] ?? verses[0]!;
  const local = frame - (starts[index] ?? 0);
  const active = activeWord(verse.words, local, fps, INTRO);
  const lang = languageById(verse.languageId);
  const enter = spring({ frame: frame - 2, fps, config: { damping: 20 }, durationInFrames: 24 });
  return (
    <AbsoluteFill style={{ backgroundColor: "#000000" }}>
      <Sequence from={(starts[index] ?? 0) + INTRO}>
        <Audio src={verse.audioUrl} />
      </Sequence>
      <div
        style={{
          position: "absolute",
          inset: 0,
          padding: "64px 100px 90px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          opacity: frame >= total ? 0 : 1,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", opacity: enter }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <MualimMark size={44} />
            <span style={{ fontFamily: font.sans, fontSize: 30, fontWeight: 600, color: CREAM }}>
              {surahTitle}
            </span>
            <span
              style={{
                fontFamily: font.sans,
                fontSize: 20,
                letterSpacing: "0.24em",
                textTransform: "uppercase",
                color: YELLOW,
              }}
            >
              {verse.reference}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "8px 16px",
                borderRadius: 999,
                border: "1px solid rgba(244,239,228,0.18)",
              }}
            >
              <span style={{ fontSize: 20 }}>{verse.countryCode ? flag(verse.countryCode) : ""}</span>
              <span style={{ fontFamily: font.sans, fontSize: 17, color: CREAM }}>{lang.label}</span>
              {verse.translationName ? (
                <span style={{ fontFamily: font.sans, fontSize: 16, color: "rgba(244,239,228,0.55)" }}>
                  {verse.translationName}
                </span>
              ) : null}
            </div>
            <ReciterChip name={verse.reciterName} opacity={0.9} />
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 34 }}>
          <GlassAyah
            words={verse.arabicWords}
            active={active}
            fontSize={TYPE(vertical).ayahLong}
            pastColor={EMERALD_LIT}
            ayahNumber={Number(verse.reference.split(":")[1]) || undefined}
          />
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: 14,
              maxWidth: 1300,
              fontFamily: lang.font,
              fontSize: TYPE(vertical).transLong,
              lineHeight: 1.7,
              color: "rgba(244,239,228,0.55)",
              textAlign: "center",
              direction: lang.dir,
            }}
          >
            {verse.translationWords.map((w, i) => (
              <span key={i} style={{ color: i === active ? YELLOW : undefined, fontWeight: i === active ? 600 : 400 }}>
                {w}
              </span>
            ))}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            fontFamily: font.sans,
            fontSize: TYPE(vertical).footer,
            letterSpacing: "0.3em",
            textTransform: "uppercase",
            color: "rgba(220,165,76,0.8)",
          }}
        >
          www.mualim.app
        </div>
      </div>
      <BottomRail progress={(local - INTRO) / (verse.durationSec * fps)} />
      <Sequence from={total} durationInFrames={END_CARD}>
        <EndCard />
      </Sequence>
    </AbsoluteFill>
  );
};
