/**
 * Design tokens for every Mualim video. Documented in videos/design.md.
 * Light is the default surface. `dark` holds the tokens for full-bleed dark
 * moments such as logo stings and end cards.
 */
export const color = {
  // light surfaces
  paper: "#f6f2ea",
  paperHigh: "#fbf8f2",
  paperSunken: "#ece6da",
  // ink
  ink: "#12130f",
  inkSoft: "#3a3d36",
  muted: "#6b6f66",
  line: "rgba(18,19,15,0.12)",
  lineStrong: "rgba(18,19,15,0.22)",
  // brand
  green: "#123a31",
  greenMid: "#1d5a4a",
  greenSoft: "#e3ece6",
  gold: "#b07a22",
  goldLight: "#e3b45e",
  goldSoft: "#f3e8d2",
  // dark moments
  dark: "#04100d",
  darkDeep: "#071a16",
  darkGreen: "#123a31",
  darkCream: "#efe7d8",
  darkMuted: "#9db3ab",
} as const;

export const font = {
  /** Main voice: sans. */
  sans: "Inter, system-ui, sans-serif",
  /** Highlight words only: serif. */
  serif: "Fraunces, Georgia, serif",
  /** Quran text. */
  quran: 'Uthmani-Hafs, Lateef, "Noto Naskh Arabic", serif',
  /** Arabic UI and general Arabic. */
  arabic: 'Lateef, "Noto Naskh Arabic", "Traditional Arabic", serif',
  /** Surah names set by the app's surah font. */
  surah: "chapter-icons, Lateef, serif",
  /** Juz names set by the app's juz font. */
  juz: "juz-icons, Lateef, serif",
} as const;

export const type = {
  displayXl: { fontFamily: font.sans, fontSize: 132, fontWeight: 600, lineHeight: 1.02, letterSpacing: "-0.035em" },
  displayL: { fontFamily: font.sans, fontSize: 96, fontWeight: 600, lineHeight: 1.04, letterSpacing: "-0.03em" },
  displayM: { fontFamily: font.sans, fontSize: 72, fontWeight: 600, lineHeight: 1.06, letterSpacing: "-0.025em" },
  serifL: { fontFamily: font.serif, fontSize: 96, fontWeight: 400, lineHeight: 1.08, letterSpacing: "-0.02em", fontStyle: "italic" as const },
  serifM: { fontFamily: font.serif, fontSize: 64, fontWeight: 400, lineHeight: 1.1, letterSpacing: "-0.01em", fontStyle: "italic" as const },
  bodyL: { fontFamily: font.sans, fontSize: 30, fontWeight: 400, lineHeight: 1.5 },
  bodyM: { fontFamily: font.sans, fontSize: 26, fontWeight: 400, lineHeight: 1.55 },
  meta: { fontFamily: font.sans, fontSize: 22, fontWeight: 500, letterSpacing: "0.26em", textTransform: "uppercase" as const },
  eyebrow: { fontFamily: font.sans, fontSize: 20, fontWeight: 600, letterSpacing: "0.42em", textTransform: "uppercase" as const },
  quran: { fontFamily: font.quran, fontSize: 112, fontWeight: 400, lineHeight: 1.55 },
} as const;

export const space = { 1: 8, 2: 16, 3: 24, 4: 32, 5: 48, 6: 64, 7: 96, 8: 128 } as const;

export const radius = { chip: 12, panel: 22, card: 30, pill: 999 } as const;

export const motion = {
  ease: {
    out: [0.22, 1, 0.36, 1],
    inOut: [0.65, 0, 0.35, 1],
    snap: [0.16, 1, 0.3, 1],
  },
  duration: { fast: 12, base: 24, slow: 40, hold: 60 },
} as const;

export const layout = {
  width: 1920,
  height: 1080,
  fps: 30,
  safeX: 120,
  safeY: 96,
} as const;

/**
 * 9:16 (1080x1920) safe area, the union of the Instagram Reels, TikTok and
 * YouTube Shorts chrome. Content stays inside x 60..930, y 250..1420.
 */
export const vertical = {
  width: 1080,
  height: 1920,
  safeLeft: 60,
  safeRight: 150,
  safeTop: 250,
  safeBottom: 500,
} as const;
