import React from "react";
import {
  AbsoluteFill,
  Easing,
  Sequence,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  Body,
  Canvas,
  CaptionBar,
  Display,
  Eyebrow,
  GlassCard,
  GoldRule,
  GridBackdrop,
  Highlight,
  LogoLockup,
  Meta,
  PhoneFrame,
  Pill,
  QuranLine,
  StatBlock,
} from "../ds/components";
import { color, font, motion, radius, space, vertical } from "../ds/tokens";
import { BISMILLAH_WORDS, juzIcon, surahIcon } from "../ds/samples";
import { TruchetFlip } from "../components/remocn/truchet-flip";
import { TopoLines } from "../components/remocn/topo-lines";
import "../fonts";

const bezier = (c: readonly number[]) => Easing.bezier(c[0], c[1], c[2], c[3]);

const Section: React.FC<{
  index: string;
  title: string;
  children: React.ReactNode;
  total?: number;
}> = ({ index, title, children, total = 7 }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [0, 18], [0, 1], {
    extrapolateRight: "clamp",
    easing: bezier(motion.ease.out),
  });
  return (
    <Canvas style={{ flexDirection: "column", gap: space[4] }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", opacity: p }}>
        <Eyebrow>{title}</Eyebrow>
        <Meta>
          {index} / {String(total).padStart(2, "0")}
        </Meta>
      </div>
      <GoldRule progress={p} width={1680} />
      <div style={{ flex: 1, display: "flex", opacity: p, translate: `0 ${(1 - p) * 24}px` }}>{children}</div>
      <div style={{ display: "flex", justifyContent: "space-between", opacity: 0.7 }}>
        <Meta>Mualim video design system · v1</Meta>
        <Meta>1920 x 1080 · 30 fps</Meta>
      </div>
    </Canvas>
  );
};

const Swatch: React.FC<{ name: string; hex: string; ink: string }> = ({ name, hex, ink }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
    <div
      style={{
        width: 168,
        height: 104,
        borderRadius: radius.chip,
        backgroundColor: hex,
        border: `1px solid ${color.line}`,
        display: "flex",
        alignItems: "flex-end",
        padding: 12,
        color: ink,
        fontFamily: font.sans,
        fontSize: 17,
      }}
    >
      {name}
    </div>
    <div style={{ fontFamily: font.sans, fontSize: 16, color: color.muted }}>{hex}</div>
  </div>
);

const Cover: React.FC = () => (
  <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: space[5] }}>
    <LogoLockup markSize={280} wordSize={116} />
    <GoldRule width={820} />
    <Display size="m">Video design system</Display>
    <Body small style={{ textAlign: "center", maxWidth: 900 }}>
      Paper ground, ink type, one green and one gold. Every Mualim video starts here.
    </Body>
  </AbsoluteFill>
);

const ColorSection: React.FC = () => {
  const swatches: Array<[string, string, string]> = [
    ["paper", color.paper, color.ink],
    ["paperHigh", color.paperHigh, color.ink],
    ["paperSunken", color.paperSunken, color.ink],
    ["ink", color.ink, color.paper],
    ["inkSoft", color.inkSoft, color.paper],
    ["muted", color.muted, color.paper],
    ["green", color.green, color.paper],
    ["greenMid", color.greenMid, color.paper],
    ["gold", color.gold, color.paper],
    ["goldLight", color.goldLight, color.ink],
    ["goldSoft", color.goldSoft, color.ink],
    ["greenSoft", color.greenSoft, color.ink],
  ];
  return (
    <Section index="02" title="Color">
      <div style={{ display: "flex", flexDirection: "column", gap: space[4], flex: 1 }}>
        <div style={{ display: "flex", gap: space[3], flexWrap: "wrap" }}>
          {swatches.map(([name, hex, ink]) => (
            <Swatch key={name} name={name} hex={hex} ink={ink} />
          ))}
        </div>
        <Body small style={{ marginTop: "auto" }}>
          The ground is a warm off-white, never pure white. Green carries the brand, gold marks one
          thing per frame, ink does the reading.
        </Body>
      </div>
    </Section>
  );
};

const TypeRow: React.FC<{
  name: string;
  children: React.ReactNode;
  meta: string;
}> = ({ name, children, meta }) => (
  <div
    style={{
      display: "flex",
      alignItems: "baseline",
      gap: space[4],
      borderTop: `1px solid ${color.line}`,
      paddingTop: 12,
    }}
  >
    <div style={{ width: 200, fontFamily: font.sans, fontSize: 17, letterSpacing: "0.2em", textTransform: "uppercase", color: color.green }}>
      {name}
    </div>
    <div style={{ flex: 1, display: "flex", alignItems: "baseline", gap: 14 }}>{children}</div>
    <div style={{ width: 230, textAlign: "right", fontFamily: font.sans, fontSize: 16, color: color.muted }}>
      {meta}
    </div>
  </div>
);

const TypeSection: React.FC = () => (
  <Section index="03" title="Type">
    <div style={{ display: "flex", flexDirection: "column", gap: 14, flex: 1, justifyContent: "center" }}>
      <TypeRow name="Display" meta="Inter 600 · 96">
        <Display size="l">Read, memorize, understand</Display>
      </TypeRow>
      <TypeRow name="Mixed" meta="Inter 600 + Fraunces italic">
        <Display size="l" style={{ display: "flex", alignItems: "baseline", gap: 16 }}>
          <span>The Quran,</span>
          <Highlight size="m" tone="green">
            beautifully
          </Highlight>
          <span>readable</span>
        </Display>
      </TypeRow>
      <TypeRow name="Serif" meta="Fraunces 400 italic · 64">
        <Highlight size="m" tone="gold">
          Mualim
        </Highlight>
      </TypeRow>
      <TypeRow name="Body" meta="Inter 400 · 30">
        <Body style={{ maxWidth: 1100 }}>
          Read, listen and memorize, with the same page on every device.
        </Body>
      </TypeRow>
      <TypeRow name="Eyebrow" meta="Inter 600 · 20 · .42em">
        <Eyebrow>Word study</Eyebrow>
      </TypeRow>
      <TypeRow name="Quran" meta="Uthmani-Hafs · 84">
        <QuranLine words={BISMILLAH_WORDS} active={2} fontSize={84} reference="Al-Fatihah 1:1" style={{ alignItems: "flex-start" }} />
      </TypeRow>
      <TypeRow name="Surah / Juz" meta="app fonts">
        <div style={{ display: "flex", gap: 40, alignItems: "baseline" }}>
          <span style={{ fontFamily: font.surah, fontSize: 56, color: color.green }}>{surahIcon(1)}</span>
          <span style={{ fontFamily: font.juz, fontSize: 56, color: color.gold }}>{juzIcon(1)}</span>
        </div>
      </TypeRow>
    </div>
  </Section>
);

const ComponentsSection: React.FC = () => (
  <Section index="04" title="Components">
    <div style={{ display: "flex", gap: space[4], flex: 1 }}>
      <GlassCard style={{ width: 560, display: "flex", flexDirection: "column", gap: space[3] }}>
        <Meta>Card</Meta>
        <Display size="m">One book, every voice.</Display>
        <Body small>Radius 30, hairline border, soft warm shadow.</Body>
        <div style={{ display: "flex", gap: 12, marginTop: "auto" }}>
          <Pill solid>Start now</Pill>
          <Pill>Free. No install.</Pill>
        </div>
      </GlassCard>
      <GlassCard style={{ width: 470, display: "flex", flexDirection: "column", gap: space[3] }}>
        <Meta>Stat</Meta>
        <StatBlock value="312" label="Translations" sub="parallel compare" />
        <StatBlock value="127" label="Reciters" sub="plus 32 translation audios" />
      </GlassCard>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: space[3] }}>
        <GlassCard style={{ display: "flex", flexDirection: "column", gap: 14, flex: 1, justifyContent: "center" }}>
          <Meta>Verse</Meta>
          <QuranLine words={BISMILLAH_WORDS} active={1} fontSize={72} reference="Al-Fatihah 1:1" />
        </GlassCard>
        <GlassCard style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Meta>Lockup</Meta>
          <LogoLockup markSize={90} wordSize={44} />
        </GlassCard>
      </div>
    </div>
    <CaptionBar>Captions stay on the paper: Inter 30, ink at 82 percent.</CaptionBar>
  </Section>
);

const TILE_W = 760;
const TILE_H = 428;

/**
 * A pattern component draws for the full 1920x1080 frame, so a specimen
 * renders it at frame size and scales the whole thing down into the tile.
 */
const Specimen: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div style={{ width: TILE_W, height: TILE_H, position: "relative", borderRadius: radius.card, overflow: "hidden", border: `1px solid ${color.line}` }}>
    <div style={{ position: "absolute", width: 1920, height: 1080, transformOrigin: "top left", transform: `scale(${TILE_W / 1920})` }}>
      {children}
    </div>
    <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "flex-end", padding: space[2], background: "linear-gradient(to top, rgba(246,242,234,0.92), transparent 38%)" }}>
      <Meta style={{ color: color.ink }}>{label}</Meta>
    </div>
  </div>
);

const BackgroundsSection: React.FC = () => (
  <Section index="05" title="Grounds">
    <div style={{ display: "flex", flexWrap: "wrap", gap: space[3], flex: 1, alignContent: "center", justifyContent: "center" }}>
      <Specimen label="Grid · standard 60">
        <GridBackdrop cell={60} strength={0.5} />
      </Specimen>
      <Specimen label="Grid + lattice">
        <GridBackdrop cell={90} lattice strength={0.55} />
      </Specimen>
      <Specimen label="Truchet">
        <TruchetFlip color={color.green} secondaryColor={color.gold} tiles={16} speed={0.6} />
      </Specimen>
      <Specimen label="Topo lines">
        <TopoLines levels={14} peaks={2} background={color.paper} color={color.green} accent={color.gold} resolution={70} speed={0.5} />
      </Specimen>
    </div>
  </Section>
);

const ScreensSection: React.FC = () => (
  <Section index="06" title="Screens">
    <div style={{ display: "flex", gap: space[6], flex: 1, alignItems: "center" }}>
      <PhoneFrame width={380}>
        <div style={{ padding: 26, display: "flex", flexDirection: "column", gap: 16, height: "100%" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontFamily: font.surah, fontSize: 40, color: color.green }}>{surahIcon(1)}</span>
            <Meta style={{ fontSize: 14 }}>Juz 1</Meta>
          </div>
          <QuranLine words={BISMILLAH_WORDS} active={0} fontSize={36} reference="Al-Fatihah 1:1" />
          <div style={{ marginTop: "auto", height: 4, background: color.paperSunken, borderRadius: 2 }}>
            <div style={{ width: "42%", height: "100%", background: color.green, borderRadius: 2 }} />
          </div>
        </div>
      </PhoneFrame>
      <div style={{ display: "flex", flexDirection: "column", gap: space[4], flex: 1 }}>
        <Meta>Screen recording slot</Meta>
        <Display size="m">Put the app inside the frame.</Display>
        <Body small style={{ maxWidth: 760 }}>
          Record at 1179 x 2556. The frame crops to the screen and keeps the island clear.
        </Body>
        <GoldRule width={420} />
        <Meta>Quran furniture</Meta>
        <div style={{ display: "flex", gap: 40, alignItems: "baseline" }}>
          <span style={{ fontFamily: font.surah, fontSize: 132, color: color.green }}>{surahIcon(1)}</span>
          <span style={{ fontFamily: font.juz, fontSize: 132, color: color.gold }}>{juzIcon(1)}</span>
        </div>
        <Body small style={{ maxWidth: 760 }}>
          Surah ornament in chapter-icons, juz ornament in juz-icons, verse always in Uthmani-Hafs.
        </Body>
      </div>
    </div>
  </Section>
);

const MotionSection: React.FC = () => {
  const frame = useCurrentFrame();
  const lanes = [
    ["out", motion.ease.out],
    ["inOut", motion.ease.inOut],
    ["snap", motion.ease.snap],
  ] as const;
  return (
    <Section index="06" title="Motion">
      <div style={{ display: "flex", flexDirection: "column", gap: space[5], flex: 1, justifyContent: "center" }}>
        {lanes.map(([name, curve]) => {
          const cycle = (frame % 90) / 90;
          const x = interpolate(cycle, [0, 0.45, 1], [0, 1, 0], { easing: bezier(curve) });
          return (
            <div key={name} style={{ display: "flex", alignItems: "center", gap: space[4] }}>
              <div style={{ width: 150, fontFamily: font.sans, fontSize: 19, letterSpacing: "0.2em", textTransform: "uppercase", color: color.green }}>
                {name}
              </div>
              <div style={{ position: "relative", height: 44, flex: 1, borderBottom: `1px solid ${color.line}` }}>
                <div
                  style={{
                    position: "absolute",
                    left: x * 1380,
                    top: 4,
                    width: 32,
                    height: 32,
                    borderRadius: 8,
                    backgroundColor: color.green,
                  }}
                />
              </div>
            </div>
          );
        })}
        <Body small>Transform and opacity only. Every scene settles by its midpoint.</Body>
      </div>
    </Section>
  );
};

/** Styleguide composition: 1180 frames, seven sections on paper. */
export const DesignSystem: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: color.paper }}>
    <GridBackdrop cell={60} strength={0.45} />
    <Sequence durationInFrames={120} name="Cover">
      <Cover />
    </Sequence>
    <Sequence from={120} durationInFrames={180} name="Color">
      <ColorSection />
    </Sequence>
    <Sequence from={300} durationInFrames={220} name="Type">
      <TypeSection />
    </Sequence>
    <Sequence from={520} durationInFrames={220} name="Components">
      <ComponentsSection />
    </Sequence>
    <Sequence from={740} durationInFrames={160} name="Grounds">
      <BackgroundsSection />
    </Sequence>
    <Sequence from={900} durationInFrames={160} name="Screens">
      <ScreensSection />
    </Sequence>
    <Sequence from={1060} durationInFrames={120} name="Motion">
      <MotionSection />
    </Sequence>
  </AbsoluteFill>
);

/**
 * 9:16 styleguide: the platform chrome of Instagram Reels, TikTok and YouTube
 * Shorts is drawn as a keep-out zone, and the content box sits inside all three.
 */
export const DesignSystemVertical: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const p = interpolate(frame, [0, 24], [0, 1], {
    extrapolateRight: "clamp",
    easing: bezier(motion.ease.out),
  });
  const { width, height } = vertical;
  const box = {
    left: vertical.safeLeft,
    right: width - vertical.safeRight,
    top: vertical.safeTop,
    bottom: height - vertical.safeBottom,
  };
  const out = interpolate(frame, [durationInFrames - 20, durationInFrames - 1], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return (
    <AbsoluteFill style={{ backgroundColor: color.paper, opacity: out }}>
      <GridBackdrop cell={48} strength={0.4} />
      {/* keep-out zones */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: vertical.safeTop, backgroundColor: "rgba(18,58,49,0.10)", borderBottom: `1px dashed ${color.green}` }} />
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: vertical.safeBottom, backgroundColor: "rgba(18,58,49,0.10)", borderTop: `1px dashed ${color.green}` }} />
      <div style={{ position: "absolute", right: 0, top: vertical.safeTop, bottom: vertical.safeBottom, width: vertical.safeRight, backgroundColor: "rgba(18,58,49,0.10)", borderLeft: `1px dashed ${color.green}` }} />
      <div style={{ position: "absolute", left: 0, top: vertical.safeTop, bottom: vertical.safeBottom, width: vertical.safeLeft }} />
      {/* content box */}
      <div
        style={{
          position: "absolute",
          left: box.left,
          width: box.right - box.left,
          top: box.top,
          height: box.bottom - box.top,
          border: `1px solid ${color.gold}`,
          borderRadius: radius.panel,
          padding: 36,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          opacity: p,
          translate: `0 ${(1 - p) * 30}px`,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Eyebrow>9:16 · 1080 x 1920</Eyebrow>
          <Display size="m" style={{ fontSize: 64 }}>
            Keep everything inside the gold box
          </Display>
          <Body small style={{ fontSize: 23 }}>
            Instagram Reels, TikTok and YouTube Shorts all overlay their own buttons here.
          </Body>
        </div>
        <GlassCard style={{ padding: 24, display: "flex", flexDirection: "column", gap: 12 }}>
          <Meta>Safe area</Meta>
          <div style={{ fontFamily: font.sans, fontSize: 22, color: color.inkSoft, lineHeight: 1.5 }}>
            x 60 to 930 · y 250 to 1420
            <br />
            870 x 1170 content box
          </div>
        </GlassCard>
        <QuranLine words={BISMILLAH_WORDS} active={1} fontSize={54} reference="Al-Fatihah 1:1" />
      </div>
      <div style={{ position: "absolute", left: 24, top: vertical.safeTop + 12 }}>
        <Meta style={{ writingMode: "vertical-rl" }}>IG / YT / TikTok chrome</Meta>
      </div>
    </AbsoluteFill>
  );
};
