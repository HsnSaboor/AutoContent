import type { ClipProps } from "../RecitationClip";
import { SAHIH_INTERNATIONAL, YASSER_SURAH1 } from "./surah1Full";

/** Studio default: Surah 1 by Yasser Al-Dosari with the Sahih International text. */
export const DEFAULT_CLIP: ClipProps = {
  variant: "bilingual",
  surahTitle: "Surah Al Faatiha",
  reference: "Al Faatiha 1:1-7",
  reciterName: "Yasser Al-Dosari",
  reciterAvatarUrl: "reciters/yasser-al-dosari.webp",
  translationName: "Sahih International",
  languageId: "en",
  countryCode: "US",
  verses: YASSER_SURAH1.map((verse, i) => ({
    ayah: verse.ayah,
    arabicWords: verse.arabicWords,
    words: verse.words,
    recitationAudio: verse.recitationAudio,
    recitationDurationSec: verse.recitationDurationSec,
    translationText: SAHIH_INTERNATIONAL[i]?.text ?? "",
  })),
};
