import { loadFont as loadFraunces } from "@remotion/google-fonts/Fraunces";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadJetBrainsMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont } from "@remotion/fonts";
import { continueRender, delayRender, staticFile } from "remotion";

const frauncesNormal = loadFraunces("normal", {
  weights: ["300", "400", "600"],
  subsets: ["latin"],
});
const frauncesItalic = loadFraunces("italic", {
  weights: ["400", "600"],
  subsets: ["latin"],
});
const inter = loadInter("normal", {
  weights: ["400", "500", "600", "700"],
  subsets: ["latin", "latin-ext", "cyrillic", "cyrillic-ext", "greek", "vietnamese"],
});
const jetBrainsMono = loadJetBrainsMono("normal", {
  weights: ["400", "500", "700"],
  subsets: ["latin"],
});

export const FRAUNCES_FAMILY = frauncesNormal.fontFamily;
export const INTER_FAMILY = inter.fontFamily;
export const MONO_FAMILY = jetBrainsMono.fontFamily;
export const MUSHAF_V4_PAGE_1 = "p1";
export const MUSHAF_V4_PAGE_597 = "p597";

// Hold Remotion's first frame until both Google Fonts and local Arabic/Mushaf
// fonts have settled in document.fonts.
let fontsReady: Promise<void> | null = null;

export function ensureMualimFonts(): Promise<void> {
  if (fontsReady) return fontsReady;
  if (typeof window === "undefined") {
    fontsReady = Promise.resolve();
    return fontsReady;
  }

  const handle = delayRender("Loading Mualim Arabic and display fonts");
  fontsReady = Promise.all([
    frauncesNormal.waitUntilDone(),
    frauncesItalic.waitUntilDone(),
    inter.waitUntilDone(),
    jetBrainsMono.waitUntilDone(),
    loadFont({
      family: "Lateef",
      url: staticFile("fonts/Lateef-Regular.woff2"),
      weight: "400",
    }),
    loadFont({
      family: "Lateef",
      url: staticFile("fonts/Lateef-Bold.woff2"),
      weight: "700",
    }),
    loadFont({
      family: "Uthmani-Hafs",
      url: staticFile("fonts/Uthmani-Hafs.woff2"),
      weight: "400",
    }),
    loadFont({
      family: "Uthmani-Hafs-Bold",
      url: staticFile("fonts/Uthmani-Hafs-Bold.woff2"),
      weight: "400",
    }),
    loadFont({
      family: "Mehr Nastaliq Web",
      url: staticFile("fonts/MehrNastaliq.woff2"),
      weight: "400",
    }),
    loadFont({
      family: "Gulzar",
      url: staticFile("fonts/Gulzar-Arabic.woff2"),
      weight: "400",
    }),
    loadFont({
      family: "Nastaleeq-Hafs",
      url: staticFile("fonts/Nastaleeq-Hafs.woff2"),
      weight: "400",
    }),
    loadFont({
      family: "Surahs",
      url: staticFile("fonts/surahs_v4-Regular.woff2"),
      weight: "400",
    }),
    loadFont({
      family: "JuzNames",
      url: staticFile("fonts/juz_names-Regular.woff2"),
      weight: "400",
    }),
    loadFont({
      family: MUSHAF_V4_PAGE_1,
      url: staticFile("fonts/p1.woff2"),
      weight: "400",
    }),
    loadFont({
      family: MUSHAF_V4_PAGE_597,
      url: staticFile("fonts/p597.woff2"),
      weight: "400",
    }),
  ])
    .then(() => document.fonts.ready)
    .then(() => undefined)
    .catch((err) => {
      console.error("[fonts] Failed to load font:", err);
    })
    .finally(() => {
      continueRender(handle);
    });

  return fontsReady;
}

void ensureMualimFonts();
