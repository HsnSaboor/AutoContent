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
import { LANGUAGES_DATA } from "../src/recitation/data/languages";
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
import { buildScenicBackground, type AyahTiming } from "./lib/scenic";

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
const background = args.background === "black" ? "black" : "scenic";
const aspect: "9x16" | "16x9" = args.aspect === "16x9" ? "16x9" : "9x16";
const maxSeconds = args["max-seconds"] ? Number(args["max-seconds"]) : 0;
if (args["max-seconds"] && (!Number.isFinite(maxSeconds) || maxSeconds <= 0)) {
  throw new Error(`invalid --max-seconds=${args["max-seconds"]}`);
}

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

/**
 * Detect excess leading/trailing dead silence (< -42dB) in a verse audio file.
 * Returns { trimStartSec, trimEndSec } keeping a 60ms natural breath cushion.
 */
function detectAudioBounds(audioPath: string, totalDur: number): { trimStart: number; trimEnd: number } {
  const CUSHION = 0.06;
  const MIN_TRIM = 0.18;
  const proc = Bun.spawnSync([
    "ffmpeg",
    "-i",
    audioPath,
    "-af",
    "silencedetect=noise=-42dB:d=0.12",
    "-f",
    "null",
    "-",
  ]);
  const log = proc.stderr.toString();
  let trimStart = 0;
  let trimEnd = totalDur;

  // Leading silence: silence_start near 0 (including negative Opus pre-skip)
  const leadMatch = log.match(
    /silence_start:\s*(-?[0-9.]+(?:e[+-]?[0-9]+)?)\s*\n[^\n]*silence_end:\s*([0-9.]+(?:e[+-]?[0-9]+)?)/i,
  );
  if (leadMatch) {
    const s = Number(leadMatch[1]);
    const e = Number(leadMatch[2]);
    if (s <= 0.05 && e > MIN_TRIM) {
      trimStart = Math.max(0, e - CUSHION);
    }
  }

  // Trailing silence: last silence_start with no end or end near totalDur
  const starts = [...log.matchAll(/silence_start:\s*(-?[0-9.]+(?:e[+-]?[0-9]+)?)/gi)].map((m) =>
    Number(m[1]),
  );
  const ends = [...log.matchAll(/silence_end:\s*([0-9.]+(?:e[+-]?[0-9]+)?)/gi)].map((m) =>
    Number(m[1]),
  );
  if (starts.length > 0) {
    const lastStart = starts[starts.length - 1]!;
    const lastEnd = ends.length >= starts.length ? ends[starts.length - 1]! : totalDur;
    if (lastEnd >= totalDur - 0.08 && totalDur - lastStart > MIN_TRIM) {
      trimEnd = Math.min(totalDur, lastStart + CUSHION);
    }
  }

  if (trimEnd - trimStart < 0.4) {
    return { trimStart: 0, trimEnd: totalDur };
  }
  return { trimStart, trimEnd };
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

  const rawDur = probe(audioPath);
  const { trimStart, trimEnd } = detectAudioBounds(audioPath, rawDur);
  let recitationAudio = `cache/${rel}`;
  let recitationDurationSec = round(rawDur);
  let offsetMs = 0;

  if (trimStart > 0.05 || rawDur - trimEnd > 0.05) {
    const trimmedDest = join(clipDir, `r${aaa(ayah)}.opus`);
    const trimmedDur = cut(audioPath, trimmedDest, trimStart, trimEnd - trimStart);
    recitationAudio = `cache/clips/${key}/r${aaa(ayah)}.opus`;
    recitationDurationSec = round(trimmedDur);
    offsetMs = Math.round(trimStart * 1000);
  }

  const verse: Record<string, unknown> = {
    ayah,
    arabicWords: segs.map((s) => s.text),
    words: segs.map((s) => ({
      w: s.w,
      start: Math.max(0, s.start - offsetMs),
      end: Math.max(0, s.end - offsetMs),
    })),
    recitationAudio,
    recitationDurationSec,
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
    let cutEnd = nextKey
      ? spans[nextKey]!.first
      : ayah === meta.verses
        ? span.last + 120
        : transPack.totalMs;
    if (cutEnd <= cutStart + 50) cutEnd = Math.max(span.last + 120, cutStart + 250);
    const dest = join(clipDir, `t${aaa(ayah)}.opus`);
    const duration = cut(transOpus, dest, cutStart / 1000, (cutEnd - cutStart) / 1000);
    verse.translationAudio = `cache/clips/${key}/t${aaa(ayah)}.opus`;
    verse.translationDurationSec = round(duration);
    verse.translationTimings = transPack.verses[verseKey]!.map((s) => ({
      w: s.w,
      start: Math.max(0, Math.min(duration, round((s.start - cutStart) / 1000))),
      end: Math.max(0, Math.min(duration, round((s.end - cutStart) / 1000))),
    }));
  } else if (audioMode === "audio") {
    console.warn(`no translation audio for ${verseKey} (${translationSlug})`);
  }
  verses.push(verse);
}

if (verses.length === 0) {
  throw new Error(`no recitation timings resolved for ${reciterSlug} ${surah}:${from}-${to}`);
}

// ---- Scenic background ----------------------------------------------------
const FPS = 30;
const INTRO = 12;
const TAIL = 4;
const TRANS_GAP = 6;
const OUTRO = 12;
const END_CARD = 120;

const verseBlockFrames = (v: Record<string, unknown>) => {
  const rec = Math.round(Number(v.recitationDurationSec ?? 0) * FPS);
  const trans = v.translationAudio
    ? TRANS_GAP + Math.round(Number(v.translationDurationSec ?? 0) * FPS)
    : 0;
  return rec + trans + TAIL;
};
const totalSecFor = (list: Array<Record<string, unknown>>) => {
  let frames = INTRO;
  for (const v of list) frames += verseBlockFrames(v);
  return (frames + OUTRO + END_CARD) / FPS;
};

// Enforce YouTube Shorts <= 60s safe ceiling (--max-seconds=58.5) without ever
// cutting a Quranic verse mid-ayah:
// 1) Drop trailing whole ayahs until total duration fits under maxSeconds.
// 2) If a single ayah with spoken translation audio still exceeds maxSeconds,
//    keep the full Arabic recitation + synced on-screen translation text and
//    drop only the spoken translation audio so the Short stays playable in all
//    249 countries instead of hitting YouTube's >60s Shorts Content ID block.
if (maxSeconds > 0 && verses.length > 0) {
  const originalCount = verses.length;
  while (verses.length > 1 && totalSecFor(verses) > maxSeconds) {
    verses.pop();
  }
  if (verses.length === 1 && totalSecFor(verses) > maxSeconds && verses[0]!.translationAudio) {
    const before = totalSecFor(verses);
    delete verses[0]!.translationAudio;
    delete verses[0]!.translationDurationSec;
    delete verses[0]!.translationTimings;
    console.warn(
      `[cap] single ayah ${surah}:${String(verses[0]!.ayah)} exceeded ${maxSeconds}s with translation audio (${before.toFixed(1)}s); switched to text-only translation (${totalSecFor(verses).toFixed(1)}s)`,
    );
  }
  if (verses.length < originalCount) {
    const keptFrom = String(verses[0]!.ayah);
    const keptTo = String(verses[verses.length - 1]!.ayah);
    console.warn(
      `[cap] trimmed ${surah}:${from}-${to} to ${surah}:${keptFrom}-${keptTo} (${totalSecFor(verses).toFixed(1)}s, cap ${maxSeconds}s)`,
    );
  }
}

const actualFrom = verses.length > 0 ? Number(verses[0]!.ayah) : from;
const actualTo = verses.length > 0 ? Number(verses[verses.length - 1]!.ayah) : to;

let cursorFrames = INTRO;
const ayahTimings: AyahTiming[] = [];
for (const v of verses) {
  const blockFrames = verseBlockFrames(v);
  ayahTimings.push({
    ayah: Number(v.ayah),
    startSec: cursorFrames / FPS,
    endSec: (cursorFrames + blockFrames) / FPS,
  });
  cursorFrames += blockFrames;
}
const totalFrames = cursorFrames + OUTRO + END_CARD;
const totalDurationSec = totalFrames / FPS;

let scenic: Awaited<ReturnType<typeof buildScenicBackground>> = null;
if (background === "scenic") {
  try {
    scenic = await buildScenicBackground({
      key,
      surah,
      from: actualFrom,
      to: actualTo,
      aspect,
      durationSec: totalDurationSec,
      ayahTimings,
    });
  } catch (err) {
    console.warn(`[scenic] failed to build background (${String(err)}); falling back to black stage`);
  }
}

// ---- Language metadata ----------------------------------------------------
const language = String(translation.language);
const languageRow = LANGUAGES_DATA.find((row) => row.label === language);

const props = {
  variant,
  surahTitle: `Surah ${meta.transliteration}`,
  reference: `${meta.transliteration} ${surah}:${actualFrom}${actualTo !== actualFrom ? `-${actualTo}` : ""}`,
  reciterName: String(reciter.name),
  reciterStyle: String(reciter.style ?? "Murattal"),
  reciterAvatarUrl: reciter.image ? `reciters/${String(reciter.image).split("/").pop()}` : "",
  translationName: String(translation.name),
  languageId: languageRow?.id ?? "en",
  countryCode: languageRow?.country ?? "",
  ...(scenic
    ? {
        bgVideo: scenic.relPath,
        scenicTheme: scenic.theme,
        scenicScrim: scenic.scrim,
      }
    : {}),
  verses,
};

const propsPath = join(outDir, `${key}.props.json`);
writeFileSync(propsPath, `${JSON.stringify(props, null, 2)}\n`);
console.log(
  JSON.stringify({
    key,
    props: propsPath,
    verses: verses.length,
    from: actualFrom,
    to: actualTo,
    range: `${surah}:${actualFrom}${actualTo !== actualFrom ? `-${actualTo}` : ""}`,
    durationSec: round(totalDurationSec),
    translationAudioVerses: verses.filter((v) => v.translationAudio).length,
    background: scenic ? "scenic" : "black",
    ...(scenic ? { scenicTheme: scenic.theme, bgVideo: scenic.relPath } : {}),
  }),
);
