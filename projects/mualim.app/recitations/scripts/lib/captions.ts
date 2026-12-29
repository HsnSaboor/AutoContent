/**
 * Caption templates for the recitations group. Pure functions: the same text
 * is used by the render manifest and the posting workflow.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SurahMeta } from "../../remotion/scripts/lib/quran";

export type CaptionJob = {
  kind: "short" | "long";
  surah: number;
  from: number;
  to: number;
  reciterName: string;
  translationName: string;
  language: string;
};

type Platform = "youtube" | "instagram" | "tiktok" | "facebook" | "threads" | "pinterest";

/** 3-5 tags: one broad, one specific, one format, one brand. */
const TAGS: Record<Platform, string[]> = {
  youtube: ["#Quran", "#QuranRecitation", "#Tilawat", "#Tajweed", "#Mualim"],
  instagram: ["#Quran", "#QuranRecitation", "#Tilawat", "#Hifz", "#Mualim"],
  tiktok: ["#Quran", "#QuranRecitation", "#Tilawat", "#QuranVerse"],
  facebook: ["#Quran", "#QuranRecitation", "#Tilawat"],
  threads: ["#Quran"],
  pinterest: ["#Quran", "#QuranRecitation"],
};

/** Native-language discovery tags so platform classifiers route clips to native speakers. */
const LANGUAGE_TAGS: Record<string, string[]> = {
  English: ["#QuranTranslation"],
  Urdu: ["#QuranUrdu", "#اردو_ترجمہ"],
  Indonesian: ["#QuranTerjemahan", "#Tilawah"],
  Bengali: ["#BanglaQuran", "#বাংলা_কোরআন"],
  French: ["#Coran", "#CoranTraduit"],
  German: ["#Koran", "#KoranDeutsch"],
  Persian: ["#قرآن", "#ترجمه_قرآن"],
  Pashto: ["#پښتو_قرآن", "#PashtoQuran"],
  Punjabi: ["#PunjabiQuran", "#پنجابی_قرآن"],
  Sindhi: ["#SindhiQuran", "#سنڌي_قرآن"],
  Saraiki: ["#SaraikiQuran", "#سرائیکی_قرآن"],
  Russian: ["#Коран", "#КоранНаРусском"],
  Bosnian: ["#Kuran", "#KuranBosanski"],
  Azerbaijani: ["#QuranAz", "#QuranTərcümə"],
  Portuguese: ["#Alcorao", "#Corao"],
  Italian: ["#Corano", "#CoranoItaliano"],
  Chinese: ["#古兰经", "#QuranChinese"],
  Korean: ["#쿠란", "#QuranKorean"],
  Marathi: ["#MarathiQuran", "#मराठी_कुराण"],
  Kashmiri: ["#KashmiriQuran"],
  Gojri: ["#GojriQuran"],
};

const rangeLabel = (job: CaptionJob) =>
  job.from === job.to ? `${job.from}` : `${job.from}-${job.to}`;

export function captionFor(job: CaptionJob, surah: SurahMeta): Record<Platform, string> {
  const head = `Surah ${surah.transliteration} ${rangeLabel(job)} · ${job.reciterName} · ${job.translationName}`;
  const native = `${surah.arabic} · ${rangeLabel(job)}`;
  const cta = "Read, listen, memorize at Mualim.app";
  const base = [head, native, cta];
  const title = `${head} | Mualim.app`;
  const langTags = LANGUAGE_TAGS[job.language] ?? [];
  const tagsFor = (p: Platform) => [...TAGS[p], ...langTags].join(" ");
  return {
    youtube: `${base.join("\n")}\n${tagsFor("youtube")}`,
    instagram: `${base.join("\n")}\n${tagsFor("instagram")}`,
    tiktok: `${base.join("\n")}\n${tagsFor("tiktok")}`,
    facebook: `${base.join("\n")}\n${tagsFor("facebook")}`,
    threads: `${head}\n${cta}\n${[...TAGS.threads, ...langTags.slice(0, 1)].join(" ")}`,
    // Pinterest is search-first: keywords in the title, tags are just words.
    pinterest: `${title}\n${tagsFor("pinterest")}`,
  };
}

export function captionTitle(job: CaptionJob, surah: SurahMeta): string {
  const suffix = " | Mualim.app";
  const full = `${surah.transliteration} ${rangeLabel(job)} · ${job.reciterName} · ${job.translationName}${suffix}`;
  if (full.length <= 100) return full;
  const compact = `${surah.transliteration} ${rangeLabel(job)} · ${job.reciterName}${suffix}`;
  if (compact.length <= 100) return compact;
  return `${compact.slice(0, 99 - suffix.length).trimEnd()}…${suffix}`;
}

/** The platform caption sets, generated ahead of time for the posting step. */
export function captionsFile() {
  return join(import.meta.dir, "../../state/captions.json");
}

export function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(file, "utf8")) as T;
}
