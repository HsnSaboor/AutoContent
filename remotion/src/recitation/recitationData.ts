/**
 * Recitation family data: languages, fonts and the tracks we ship.
 * Sources: the app's translation/reciter registries and cdn.mualim.app.
 */
export type Language = {
  id: string;
  label: string;
  /** CSS font stack for translation text in this language. */
  font: string;
  dir: "ltr" | "rtl";
};

/**
 * Ordered by speakers in the Muslim world. Fonts are the faces the app
 * actually ships; languages without one fall back to Inter and are flagged.
 */
export const LANGUAGES: Language[] = [
  { id: "id", label: "Indonesian", font: "Inter, system-ui, sans-serif", dir: "ltr" },
  { id: "ar", label: "Arabic", font: 'Lateef, "Noto Naskh Arabic", serif', dir: "rtl" },
  { id: "bn", label: "Bengali", font: "Inter, system-ui, sans-serif", dir: "ltr" },
  { id: "ur", label: "Urdu", font: '"Mehr Nastaliq Web", "Gulzar", "Lateef", serif', dir: "rtl" },
  { id: "tr", label: "Turkish", font: "Inter, system-ui, sans-serif", dir: "ltr" },
  { id: "fa", label: "Persian", font: 'Lateef, "Noto Naskh Arabic", serif', dir: "rtl" },
  { id: "en", label: "English", font: "Inter, system-ui, sans-serif", dir: "ltr" },
  { id: "hi", label: "Hindi", font: "Inter, system-ui, sans-serif", dir: "ltr" },
  { id: "ms", label: "Malay", font: "Inter, system-ui, sans-serif", dir: "ltr" },
  { id: "ha", label: "Hausa", font: "Inter, system-ui, sans-serif", dir: "ltr" },
  { id: "sw", label: "Swahili", font: "Inter, system-ui, sans-serif", dir: "ltr" },
  { id: "ps", label: "Pashto", font: '"Mehr Nastaliq Web", "Gulzar", "Lateef", serif', dir: "rtl" },
  { id: "ta", label: "Tamil", font: "Inter, system-ui, sans-serif", dir: "ltr" },
  { id: "sd", label: "Sindhi", font: '"Lateef", serif', dir: "rtl" },
  { id: "ku", label: "Kurdish", font: "Inter, system-ui, sans-serif", dir: "ltr" },
  { id: "so", label: "Somali", font: "Inter, system-ui, sans-serif", dir: "ltr" },
  { id: "uz", label: "Uzbek", font: "Inter, system-ui, sans-serif", dir: "ltr" },
  { id: "pa", label: "Punjabi", font: '"Mehr Nastaliq Web", "Gulzar", "Lateef", serif', dir: "rtl" },
];

export const languageById = (id: string): Language =>
  LANGUAGES.find((l) => l.id === id) ?? LANGUAGES[6]!;

/**
 * Popular ayah ranges. Seeded from the app's own `mostRead` list
 * (src/data/quranMeta.ts) plus the short surahs people memorize first.
 */
export type PopularRange = {
  id: string;
  surah: number;
  from: number;
  to: number;
  title: string;
  note: string;
};

export const POPULAR_RANGES: PopularRange[] = [
  { id: "fatihah", surah: 1, from: 1, to: 7, title: "Al-Fatihah", note: "read in every prayer" },
  { id: "kursi", surah: 2, from: 255, to: 255, title: "Ayat al-Kursi", note: "the verse of the Throne" },
  { id: "baqarah-end", surah: 2, from: 285, to: 286, title: "Al-Baqarah 285-286", note: "the last two verses" },
  { id: "kahf-open", surah: 18, from: 1, to: 10, title: "Al-Kahf 1-10", note: "protection from the Dajjal" },
  { id: "yaseen", surah: 36, from: 1, to: 12, title: "Yaseen", note: "the heart of the Quran" },
  { id: "rahman", surah: 55, from: 1, to: 13, title: "Ar-Rahman", note: "the adornment of the Quran" },
  { id: "waqiah", surah: 56, from: 1, to: 12, title: "Al-Waqiah", note: "recited every night" },
  { id: "mulk", surah: 67, from: 1, to: 11, title: "Al-Mulk", note: "protection in the grave" },
  { id: "ikhlas", surah: 112, from: 1, to: 4, title: "Al-Ikhlas", note: "equals a third of the Quran" },
  { id: "falaq", surah: 113, from: 1, to: 5, title: "Al-Falaq", note: "seeking refuge" },
  { id: "nas", surah: 114, from: 1, to: 6, title: "An-Nas", note: "seeking refuge" },
];

/**
 * Translation audio is a signable pack (`translation/<slug>/<surah>.opus|.pb`),
 * so it needs a signed URL from the app. These are the shipped reciters.
 */
export type TranslationAudio = { slug: string; language: string; label: string };

export const TRANSLATION_AUDIOS: TranslationAudio[] = [
  { slug: "english-sahih", language: "en", label: "English · Sahih International" },
  { slug: "french-hamidullah", language: "fr", label: "French · Hamidullah" },
  { slug: "indonesian-the-sabiq-company", language: "id", label: "Indonesian · Sabiq" },
  { slug: "german-amir-zaidan", language: "de", label: "German · Amir Zaidan" },
];
