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
import { BlackStage, ReciterChip, activeWord, cleanArabic } from "./ParticleStage";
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
    ? { ayah: 104, ayahHero: 76, ayahLong: 104, trans: 54, transHero: 56, transLong: 52, brand: 28, name: 24, meta: 18, footer: 21 }
    : { ayah: 104, ayahHero: 76, ayahLong: 112, trans: 56, transHero: 58, transLong: 54, brand: 26, name: 26, meta: 19, footer: 21 };

/** Multi-layer crisp shadows so text stays legible over any bright or dark scenic footage. */
export const TEXT_SHADOW_STRONG =
  "0 2px 10px rgba(0, 0, 0, 0.92), 0 4px 26px rgba(0, 0, 0, 0.76), 0 0 2px rgba(0, 0, 0, 0.95)";
export const TEXT_SHADOW_SUBTLE =
  "0 1px 6px rgba(0, 0, 0, 0.90), 0 3px 16px rgba(0, 0, 0, 0.68)";

/** App emerald (lit for dark glass), luminous gold highlight, warm cream ink. */
const EMERALD_LIT = "#38c993";
const YELLOW = "#ffd57a";
const CREAM = "#f8f4ec";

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
  reciterStyle?: string;
  reciterAvatarUrl?: string;
  translationName?: string;
  /** "ayah": the verse as one sentence. "wbw": the current word gloss. */
  translationMode?: "ayah" | "wbw";
  fullTranslation?: string;
  languageId: string;
  countryCode?: string;
  vertical: boolean;
}> = ({ reciterName, reciterStyle = "Murattal", reciterAvatarUrl, translationName, languageId, countryCode, vertical }) => {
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
      <div style={{ display: "flex", alignItems: "center", gap: 12 * scale, flexShrink: 0 }}>
        <MualimMark size={52 * scale} />
        <span
          style={{
            fontFamily: font.sans,
            fontSize: TYPE(vertical).brand * scale,
            fontWeight: 700,
            letterSpacing: "-0.02em",
            color: CREAM,
            textShadow: TEXT_SHADOW_SUBTLE,
            whiteSpace: "nowrap",
          }}
        >
          Mualim
        </span>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14 * scale,
          minWidth: 0,
          maxWidth: vertical ? 410 : 640,
        }}
      >
        <div style={{ flexShrink: 0 }}>
          <Avatar src={reciterAvatarUrl} name={reciterName} size={54 * scale} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
          <span
            style={{
              fontFamily: font.sans,
              fontSize: TYPE(vertical).name * scale,
              fontWeight: 700,
              color: CREAM,
              textShadow: TEXT_SHADOW_SUBTLE,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {reciterName}
          </span>
          <span
            style={{
              fontFamily: font.sans,
              fontSize: TYPE(vertical).meta * scale,
              fontWeight: 600,
              letterSpacing: "0.16em",
              textTransform: "uppercase",
              color: "rgba(248,244,236,0.86)",
              textShadow: TEXT_SHADOW_SUBTLE,
              whiteSpace: "nowrap",
            }}
          >
            {reciterStyle}
          </span>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10 * scale,
          padding: `${9 * scale}px ${18 * scale}px`,
          borderRadius: 999,
          border: "1px solid rgba(255,224,150,0.34)",
          backgroundColor: "rgba(6,13,11,0.68)",
          boxShadow: "0 8px 24px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.20)",
          backdropFilter: "blur(14px) saturate(150%)",
          minWidth: 0,
          maxWidth: vertical ? 410 : 640,
        }}
      >
        {countryCode ? (
          <span
            style={{
              fontSize: 22 * scale,
              flexShrink: 0,
              fontFamily: '"Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif',
            }}
          >
            {flag(countryCode)}
          </span>
        ) : null}
        <span
          style={{
            fontFamily: font.sans,
            fontSize: TYPE(vertical).meta * scale,
            fontWeight: 700,
            color: CREAM,
            textShadow: TEXT_SHADOW_SUBTLE,
            whiteSpace: "nowrap",
            flexShrink: 0,
          }}
        >
          {lang.label}
        </span>
        {translationName ? (
          <span
            style={{
              fontFamily: font.sans,
              fontSize: TYPE(vertical).meta * scale - 1,
              fontWeight: 600,
              color: "rgba(248,244,236,0.86)",
              textShadow: TEXT_SHADOW_SUBTLE,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              minWidth: 0,
            }}
          >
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
  /** Word start times in ms, for the pill's spring clock. */
  wordStarts?: number[];
}> = ({ words, active, fontSize, pastColor, ayahNumber, wordStarts }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // Tighter, sculpted height so the liquid-glass capsule frames the active word cleanly.
  const pillHeight = fontSize * 1.48;
  // Deterministic spring clock: time since the active word started.
  const activeStart = active >= 0 ? ((wordStarts?.[active] ?? 0) / 1000) * fps : 0;
  const pill = spring({
    frame: frame - activeStart,
    fps,
    config: { damping: 20, stiffness: 185, mass: 0.45 },
    durationInFrames: 12,
  });

  return (
    <div
      dir="rtl"
      className="mualim-quran"
      style={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        gap: fontSize * 0.34,
        fontFamily: font.quran,
        fontSize,
        lineHeight: 1.62,
        padding: "12px 0",
      }}
    >
      {words.map((w, i) => {
        const on = i === active;
        const clean = cleanArabic(w);
        return (
          <span
            key={i}
            style={{
              position: "relative",
              display: "inline-block",
              color: on ? YELLOW : i < active ? pastColor : CREAM,
              textShadow: on
                ? "0 2px 6px rgba(0,0,0,0.95), 0 4px 18px rgba(0,0,0,0.85), 0 0 22px rgba(255,213,122,0.58)"
                : TEXT_SHADOW_STRONG,
            }}
          >
            {on ? (
              <span
                className="squircle-pill"
                style={{
                  position: "absolute",
                  left: "-0.26em",
                  right: "-0.26em",
                  top: "50%",
                  height: pillHeight,
                  translate: "0 -50%",
                  borderRadius: Math.round(fontSize * 0.38),
                  overflow: "hidden",
                  // True translucent liquid glass: frosted clarity letting scenic colors
                  // refract through, razor-thin top/bottom glass speculars, and a soft
                  // dark center tint so the gold Arabic glyph stays crisp on any frame.
                  background:
                    "radial-gradient(110% 55% at 24% 0%, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.08) 38%, rgba(255,255,255,0) 68%), radial-gradient(90% 55% at 80% 100%, rgba(255,213,122,0.24) 0%, rgba(255,213,122,0.04) 55%, rgba(0,0,0,0) 80%), linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(10,18,16,0.44) 26%, rgba(8,15,13,0.52) 74%, rgba(255,218,138,0.18) 100%)",
                  border: "1.5px solid rgba(255,244,218,0.52)",
                  boxShadow:
                    "0 12px 34px rgba(0,0,0,0.44), 0 0 28px rgba(220,165,76,0.24), inset 0 1.5px 1px rgba(255,255,255,0.68), inset 0 -1.5px 1px rgba(255,218,138,0.38), inset 0 10px 22px rgba(255,255,255,0.08)",
                  backdropFilter: "blur(20px) saturate(185%) brightness(1.06)",
                  scale: `${0.82 + pill * 0.18}`,
                  opacity: pill,
                }}
              >
                {/* Liquid glass sheen sweep on word change. */}
                <span
                  style={{
                    position: "absolute",
                    top: "-25%",
                    bottom: "-25%",
                    width: "46%",
                    rotate: "12deg",
                    translate: `${-90 + pill * 230}% 0`,
                    background:
                      "linear-gradient(100deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.22) 42%, rgba(255,255,255,0.48) 50%, rgba(255,255,255,0.22) 58%, rgba(255,255,255,0) 100%)",
                  }}
                />
              </span>
            ) : null}
            <span style={{ position: "relative" }}>{clean}</span>
          </span>
        );
      })}
      {ayahNumber ? (
        // One marker, monochrome gold: a smoked-glass ring around the ayah number.
        <span
          className="ayah-badge"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: fontSize * 0.64,
            height: fontSize * 0.64,
            borderRadius: "50%",
            backgroundColor: "rgba(6, 13, 11, 0.72)",
            border: "1.5px solid rgba(255,218,138,0.72)",
            boxShadow: "0 6px 18px rgba(0,0,0,0.55), inset 0 0 18px rgba(220,165,76,0.22)",
            color: YELLOW,
            fontFamily: font.sans,
            fontSize: fontSize * 0.31,
            fontWeight: 700,
            textShadow: TEXT_SHADOW_SUBTLE,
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
          fontWeight: 700,
          letterSpacing: "-0.03em",
          color: CREAM,
          textAlign: "center",
          textShadow: TEXT_SHADOW_STRONG,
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
            fontWeight: 700,
            boxShadow: "0 12px 32px rgba(0,0,0,0.45)",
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
            boxShadow: "0 12px 32px rgba(0,0,0,0.45)",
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
          fontWeight: 600,
          letterSpacing: "0.2em",
          textTransform: "uppercase",
          color: "rgba(248,244,236,0.88)",
          textShadow: TEXT_SHADOW_SUBTLE,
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
