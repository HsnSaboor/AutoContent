/**
 * Sample Quran text for specimens, read from the app's mushaf data
 * (static/quran/pages/1.toon, Al-Fatihah 1:1).
 */
export const BISMILLAH_WORDS = ["بِسْمِ", "ٱللَّهِ", "ٱلرَّحْمَـٰنِ", "ٱلرَّحِيمِ"];

/** Chapter and juz name glyphs are icon fonts: one glyph per index. */
export const surahIcon = (surah: number) =>
  String.fromCodePoint(0xe900 + surah);

export const juzIcon = (juz: number) => String.fromCodePoint(0xe000 + juz);
