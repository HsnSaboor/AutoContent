import { DEFAULT_RECITATIONS } from "../../data/recitation";

/** Al-Fatihah 1:1 with the app's own word glosses. */
const TRACK = DEFAULT_RECITATIONS[1]!;

export const SURAH1 = {
  audioUrl: TRACK.audioUrl,
  durationSec: TRACK.durationSec,
  arabic: TRACK.words.map((w) => w.text ?? ""),
  words: TRACK.words.map((w) => ({ w: w.w, start: w.start, end: w.end })),
  reference: "Al-Fatihah 1:1",
  reciter: TRACK.reciter,
} as const;

/** Word glosses from static/data/words-data/translations/<lang>.json */
export const SURAH1_GLOSSES = {
  en: ["In (the) name", "(of) Allah", "the Most Gracious", "the Most Merciful"],
  hi: ["साथ नाम", "अल्लाह के", "जो बहुत मेहरबान", "निहायत रहम करने वाला है"],
  ur: ["ساتھ نام", "اللہ کے", "جو بے حد مہربان ہے", "بار بار رحم فرمانے والا ہے"],
} as const;

export const LANGUAGE_META = {
  en: { name: "Sahih International", country: "US" },
  hi: { name: "Hindi", country: "IN" },
  ur: { name: "Urdu", country: "PK" },
} as const;

/** Full-ayah translations, one verse read as a sentence rather than word by word. */
export const SURAH1_FULL = {
  en: "In the name of Allah, the Entirely Merciful, the Especially Merciful.",
  ur: "اللہ کے نام سے جو بڑا مہربان نہایت رحم والا ہے",
  hi: "अल्लाह के नाम से जो बड़ा मेहरबान निहायत रहम करने वाला है",
  id: "Dengan nama Allah Yang Maha Pengasih, Maha Penyayang.",
} as const;
