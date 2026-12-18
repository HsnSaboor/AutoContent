/**
 * Build one recitation clip: fetch and cut media, emit the props JSON the
 * RecitationClip compositions render.
 *
 *   bun scripts/build-clip.ts --surah=2 --from=255 --to=255 \
 *     --reciter=mishari-rashid-al-afasy-murattal \
 *     --translation=english-saheeh-international --audio=text
 *
 * Output: out/clips/<key>.props.json (render with --props= that file).
 * Media is cached under public/cache (gitignored).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  CACHE,
  PROJECT,
  aaa,
  catalog,
  cut,
  download,
  parsePack,
  probe,
  round,
  sss,
  surahMeta,
  translationVerses,
  type Seg,
} from "./lib/quran";

const args: Record<string, string> = {};
for (const arg of process.argv.slice(2)) {
  const match = arg.match(/^--([^=]+)=(.*)$/);
  if (match) args[match[1]!] = match[2]!;
}

const surah = Number(args.surah ?? "1");
const meta = surahMeta(surah);
const from = Number(args.from ?? "1");
const to = Number(args.to ?? String(meta.verses));
if (from < 1 || to > meta.verses || from > to) {
  throw new Error(`invalid range ${surah}:${from}-${to} (surah has ${meta.verses} verses)`);
}
const reciterSlug = args.reciter ?? "mishari-rashid-al-afasy-murattal";
const translationSlug = args.translation ?? "english-saheeh-international";
const audioMode = args.audio === "audio" ? "audio" : "text";
const variant = (args.variant ?? "bilingual") as "recitation" | "translation" | "bilingual" | "arabic";

const reciter = catalog("reciters").find((r) => r.cdnSlug === reciterSlug);
const translation = catalog("translations").find((t) => t.slug === translationSlug);
if (!reciter) throw new Error(`unknown reciter ${reciterSlug}`);
if (!translation) throw new Error(`unknown translation ${translationSlug}`);

const voice = catalog("translationAudio").find((v) => v.textResourceId === translation.id);
const key = `s${sss(surah)}-${aaa(from)}-${aaa(to)}-${reciterSlug}-${translationSlug}-${audioMode}`;
const clipDir = join(CACHE, "clips", key);
const outDir = join(PROJECT, "out/clips");
mkdirSync(clipDir, { recursive: true });
mkdirSync(outDir, { recursive: true });

// ---- Recitation -----------------------------------------------------------
const pbPath = join(CACHE, `recitation/${reciterSlug}/${sss(surah)}.pb`);
await download(`${reciterSlug}/${sss(surah)}.pb`, pbPath);
const recPack = parsePack(readFileSync(pbPath));

// ---- Translation text -----------------------------------------------------
const texts = await translationVerses(translationSlug, surah, from, to);

// ---- Translation audio pack ----------------------------------------------
let transPack: ReturnType<typeof parsePack> | null = null;
let transOpus = "";
if (audioMode === "audio" && voice) {
  const dir = join(CACHE, `translation/${String(voice.cdnSlug)}`);
  await download(`translation/${String(voice.cdnSlug)}/${sss(surah)}.opus`, join(dir, `${sss(surah)}.opus`));
  await download(`translation/${String(voice.cdnSlug)}/${sss(surah)}.pb`, join(dir, `${sss(surah)}.pb`));
  transPack = parsePack(readFileSync(join(dir, `${sss(surah)}.pb`)));
  transOpus = join(dir, `${sss(surah)}.opus`);
}

/** Per-verse windows of the translation pack; short windows hold no audio. */
const spans: Record<string, { first: number; last: number; words: number; silent: boolean }> = {};
if (transPack) {
  for (const [verseKey, segs] of Object.entries(transPack.verses)) {
    const first = segs[0]?.start ?? 0;
    const last = segs[segs.length - 1]?.end ?? 0;
    spans[verseKey] = { first, last, words: segs.length, silent: segs.length > 0 && (last - first) / segs.length < 100 };
  }
}

const verses: Array<Record<string, unknown>> = [];
for (let ayah = from; ayah <= to; ayah++) {
  const verseKey = `${surah}:${ayah}`;
  const segs: Seg[] = recPack.verses[verseKey] ?? [];
  if (!segs.length) {
    console.warn(`no recitation timings for ${verseKey}, skipped`);
    continue;
  }
  const rel = `${reciterSlug}/Verses/${sss(surah)}/${sss(surah)}${aaa(ayah)}.opus`;
  const audioPath = join(CACHE, rel);
  await download(`https://cdn.mualim.app/${rel}`, audioPath);

  const verse: Record<string, unknown> = {
    ayah,
    arabicWords: segs.map((s) => s.text),
    words: segs.map((s) => ({ w: s.w, start: s.start, end: s.end })),
    recitationAudio: `cache/${rel}`,
    recitationDurationSec: round(probe(audioPath)),
    translationText: texts[verseKey] ?? "",
  };

  const span = spans[verseKey];
  if (transPack && transOpus && span && !span.silent) {
    const prev = spans[`${surah}:${ayah - 1}`];
    const cutStart = prev?.silent ? prev.first : span.first;
    let nextKey: string | null = null;
    for (let n = ayah + 1; n <= meta.verses; n++) {
      const candidate = spans[`${surah}:${n}`];
      if (candidate && !candidate.silent) {
        nextKey = `${surah}:${n}`;
        break;
      }
    }
    const cutEnd = nextKey
      ? spans[nextKey]!.first
      : ayah === meta.verses
        ? span.last + 120
        : transPack.totalMs;
    const dest = join(clipDir, `t${aaa(ayah)}.opus`);
    const duration = cut(transOpus, dest, cutStart / 1000, (cutEnd - cutStart) / 1000);
    verse.translationAudio = `cache/clips/${key}/t${aaa(ayah)}.opus`;
    verse.translationDurationSec = round(duration);
    verse.translationTimings = transPack.verses[verseKey]!.map((s) => ({
      w: s.w,
      start: Math.max(0, Math.min(duration, round((s.start - span.first) / 1000))),
      end: Math.max(0, Math.min(duration, round((s.end - span.first) / 1000))),
    }));
  } else if (audioMode === "audio") {
    console.warn(`no translation audio for ${verseKey} (${translationSlug})`);
  }
  verses.push(verse);
}

// ---- Language metadata ----------------------------------------------------
const LANG_ID: Record<string, string> = {
  English: "en", Urdu: "ur", Hindi: "hi", Indonesian: "id", Arabic: "ar", Bengali: "bn",
  Turkish: "tr", Persian: "fa", Pashto: "ps", Punjabi: "pa", Sindhi: "sd", French: "fr",
  German: "de", Russian: "ru", Chinese: "zh", Korean: "ko", Italian: "it", Portuguese: "pt",
  Bosnian: "bs", Azerbaijani: "az", Marathi: "mr", Malay: "ms", Hausa: "ha", Swahili: "sw",
  Tamil: "ta", Kurdish: "ku", Somali: "so", Uzbek: "uz", Spanish: "es", Dutch: "nl",
};
const COUNTRY: Record<string, string> = {
  English: "US", Urdu: "PK", Hindi: "IN", Indonesian: "ID", Arabic: "SA", Bengali: "BD",
  Turkish: "TR", Persian: "IR", Pashto: "AF", Punjabi: "PK", Sindhi: "PK", French: "FR",
  German: "DE", Russian: "RU", Chinese: "CN", Korean: "KR", Italian: "IT", Portuguese: "BR",
  Bosnian: "BA", Azerbaijani: "AZ", Marathi: "IN", Malay: "MY", Hausa: "NG", Swahili: "KE",
  Tamil: "IN", Kurdish: "IQ", Somali: "SO", Uzbek: "UZ", Spanish: "ES", Dutch: "NL",
};
const language = String(translation.language);

const props = {
  variant,
  surahTitle: `Surah ${meta.transliteration}`,
  reference: `${meta.transliteration} ${surah}:${from}${to !== from ? `-${to}` : ""}`,
  reciterName: String(reciter.name),
  reciterAvatarUrl: "",
  translationName: String(translation.name),
  languageId: LANG_ID[language] ?? "en",
  countryCode: COUNTRY[language] ?? "",
  verses,
};

const propsPath = join(outDir, `${key}.props.json`);
writeFileSync(propsPath, `${JSON.stringify(props, null, 2)}\n`);
console.log(
  JSON.stringify({
    key,
    props: propsPath,
    verses: verses.length,
    translationAudioVerses: verses.filter((v) => v.translationAudio).length,
  }),
);
