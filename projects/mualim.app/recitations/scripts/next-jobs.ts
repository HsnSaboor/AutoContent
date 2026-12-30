/**
 * Emit the next recitation render/post jobs from the priority queue.
 *
 *   bun scripts/next-jobs.ts --mode=mixed --offset=0
 *   bun scripts/next-jobs.ts --mode=shorts --count=3 --offset=100
 *
 * The queue is a flat index over ordered catalogs, so nothing is materialized:
 *   shorts: translation -> reciter -> popular range
 *   longs:  translation -> reciter -> surah
 * Translation-audio editions come first by default (`--order=audio-first`).
 * State lives in state/recitations.json and is advanced by the live workflow.
 *
 * A platform that cannot take a reciter (Content ID, see
 * catalog/platformExclusions.json) gets a companion job with the next safe
 * reciter instead of being skipped.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CATALOG, catalog, sss, surahMeta, type CatalogItem } from "../remotion/scripts/lib/quran";
import { captionFor, captionTitle, type CaptionJob } from "./lib/captions";

const args: Record<string, string> = {};
for (const arg of process.argv.slice(2)) {
  const match = arg.match(/^--([^=]+)=(.*)$/);
  if (match) args[match[1]!] = match[2]!;
}

type Range = { id: string; surah: number; from: number; to: number; title: string; priority: number };
type ExclusionRule = {
  reciter: string;
  surahs?: number[];
  ranges?: string[];
  kind?: "short" | "long";
  reason?: string;
};
type Exclusion = { reciters?: string[]; rules?: ExclusionRule[]; reason?: string };

const STATE = join(import.meta.dir, "../state/recitations.json");
const ranges = JSON.parse(readFileSync(join(CATALOG, "popularRanges.json"), "utf8")) as Range[];
const allReciters = catalog("reciters");
const TOP_RECITER_POOL = 40;
// Deduplicate by cdnSlug (e.g. Al-Husary rank 11/12) and cycle across top 40 reciters.
const seenReciterSlugs = new Set<string>();
const reciters: CatalogItem[] = [];
for (const r of allReciters) {
  const slug = String(r.cdnSlug ?? "");
  if (!slug || seenReciterSlugs.has(slug)) continue;
  seenReciterSlugs.add(slug);
  reciters.push(r);
  if (reciters.length >= TOP_RECITER_POOL) break;
}

const translations = catalog("translations").filter(
  (t) => Boolean(t.slug) && Boolean(t.language),
);
const translationAudio = catalog("translationAudio");
const audioTextIds = new Set(
  translationAudio
    .filter((a) => typeof a.textResourceId === "number")
    .map((a) => Number(a.textResourceId)),
);
const translationBySlug = new Map<string, CatalogItem>();
for (const t of translations) {
  translationBySlug.set(String(t.slug), t);
}

const resolvePool = (slugs: string[], fallback: CatalogItem): CatalogItem[] => {
  const items = slugs
    .map((s) => translationBySlug.get(s))
    .filter((t): t is CatalogItem => Boolean(t && audioTextIds.has(Number(t.id))));
  return items.length > 0 ? items : [fallback];
};

const exclusions = JSON.parse(readFileSync(join(CATALOG, "platformExclusions.json"), "utf8")) as Record<string, Exclusion>;
const excludedOn = (
  platform: string,
  slug: string,
  surah?: number,
  from?: number,
  to?: number,
  kind?: "short" | "long",
): boolean => {
  const ex = exclusions[platform];
  if (!ex) return false;
  if (ex.reciters?.includes(slug)) return true;
  const rangeKey = surah !== undefined && from !== undefined && to !== undefined ? `${surah}:${from}-${to}` : "";
  for (const rule of ex.rules ?? []) {
    if (rule.reciter !== slug) continue;
    if (rule.kind && kind && rule.kind !== kind) continue;
    const surahMatch = !rule.surahs?.length || (surah !== undefined && rule.surahs.includes(surah));
    const rangeMatch = !rule.ranges?.length || (rangeKey !== "" && rule.ranges.includes(rangeKey));
    if (surahMatch && rangeMatch) return true;
  }
  return false;
};

const ordered: CatalogItem[] =
  (args.order ?? "audio-first") === "audio-first"
    ? [...translations.filter((t) => Boolean(t.hasAudio)), ...translations.filter((t) => !t.hasAudio)]
    : translations;

const state = existsSync(STATE)
  ? (JSON.parse(readFileSync(STATE, "utf8")) as { shortCursor: number; longCursor: number })
  : { shortCursor: 0, longCursor: 0 };

const S = 114;
const R = reciters.length;
const P = ranges.length;
const T = ordered.length;
const SHORT_SPACE = T * R * P;
const LONG_SPACE = T * R * S;

const defaultEnglish = translationBySlug.get("english-saheeh-international") ?? ordered[0]!;

// East-to-West timezone-matched daily short pools (all verified audio-backed editions).
// Slot 0 (12:00 UTC / 5 PM PKT / 7 PM WIB): SE & East Asia
// Slot 1 (14:00 UTC / 7 PM PKT / 8 PM BST): Bengal & India
// Slot 2 (16:00 UTC / 9 PM PKT / 7:30 PM IRST): Pakistan, Iran & Central Asia
// Slot 3 (20:00 UTC / 1 AM PKT / 8 PM GMT / 3 PM EST): UK, Americas & Global English
// Slot 4 (18:00 UTC / 11 PM PKT / 7 PM CET / 9 PM AST): Europe, Africa & GCC (TikTok/Threads)
const SHORT_SLOT_POOLS: CatalogItem[][] = [
  resolvePool(
    [
      "indonesian-sabiq",
      "indonesian-sabiq",
      "indonesian-sabiq",
      "indonesian-sabiq",
      "indonesian-sabiq",
      "chinese-ma-jain",
      "korean-choi-young-kil",
    ],
    defaultEnglish,
  ),
  resolvePool(
    [
      "bengali-muhiuddin-khan",
      "bengali-muhiuddin-khan",
      "bengali-muhiuddin-khan",
      "bengali-muhiuddin-khan",
      "bengali-muhiuddin-khan",
      "marathi",
    ],
    defaultEnglish,
  ),
  resolvePool(
    [
      "urdu-tafheem-ul-quran",
      "persian-mohammadmahdifo",
      "urdu-mufti-taqi-usmani",
      "pashto-rowwad",
      "urdu-kanzul-iman",
      "punjabi-roshan-kakar",
      "urdu-junagarhi",
      "punjabi-hadayat-ullah",
      "sindhi-amroti",
      "urdu-jalandhari",
      "saraiki-dilshad-kalanchwi",
      "urdu-tahir-ul-qadri",
      "persian-nasermakaremshi",
      "azerbaijani-musayev",
      "russian-kuliev",
      "urdu-mutafiqqa",
      "kashmiri-koshur",
      "urdu-tibyan",
      "gojri-faiz-ul-waheed",
      "urdu-nighat-hashmi",
    ],
    defaultEnglish,
  ),
  resolvePool(
    [
      "english-saheeh-international",
      "english-saheeh-international",
      "english-tafheem-ul-quran-simple",
      "english-saheeh-international",
      "english-saheeh-international",
      "english-tafheem-ul-quran-simple",
      "portuguese-nasr",
    ],
    defaultEnglish,
  ),
  resolvePool(
    [
      "french-muhammad-hamidullah",
      "german-amir-zaidan",
      "french-muhammad-hamidullah",
      "bosnian-besim-korkut",
      "italian-piccardo",
    ],
    defaultEnglish,
  ),
];

// Daily long video (18:00 UTC) rotates across flagship audio-backed Muslim-world languages.
const LONG_TRANSLATION_POOL: CatalogItem[] = resolvePool(
  [
    "english-saheeh-international",
    "urdu-tafheem-ul-quran",
    "indonesian-sabiq",
    "bengali-muhiuddin-khan",
    "french-muhammad-hamidullah",
    "english-tafheem-ul-quran-simple",
    "urdu-mufti-taqi-usmani",
    "indonesian-sabiq",
    "persian-mohammadmahdifo",
    "german-amir-zaidan",
  ],
  defaultEnglish,
);

const pickReciter = (r: number) => reciters[((r % R) + R) % R]!;

// Daily slots (UTC): shorts fill 12/14/16/20 (and 18 for shorts-only), the long takes 18:00.
const date = args.date ?? new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
const slot = (hour: number) => `${date}T${String(hour).padStart(2, "0")}:00:00Z`;
const SHORT_SLOTS = [12, 14, 16, 20, 18];

const ALL_SHORT = ["instagram", "facebook", "tiktok", "pinterest", "youtube", "threads"];
const ALL_LONG = ["instagram", "facebook", "pinterest", "youtube"];

function platformsFor(kind: "short" | "long", dailyShortIndex: number): string[] {
  // The 5th daily short only goes to the shorts-only platforms, so the
  // long-capable ones stay at 4 shorts + 1 long.
  if (kind === "short" && dailyShortIndex === 4) return ["tiktok", "threads"];
  return kind === "long" ? ALL_LONG : ALL_SHORT;
}

function nextSafeReciter(
  fromIndex: number,
  platform: string,
  surah?: number,
  from?: number,
  to?: number,
  kind?: "short" | "long",
) {
  // Offset past the 5-slot daily window so YouTube companions for excluded reciters
  // (e.g. rank 0 Afasy and rank 1 Alnufais) never duplicate reciters already scheduled
  // in adjacent slots on the same day, and stay distinct from each other.
  const idx = ((fromIndex % R) + R) % R;
  let excludedBefore = 0;
  for (let i = 0; i < idx; i++) {
    if (excludedOn(platform, String(reciters[i]!.cdnSlug), surah, from, to, kind)) excludedBefore++;
  }
  let skipped = 0;
  for (let step = SHORT_SLOTS.length; step < R + SHORT_SLOTS.length; step++) {
    const candidate = reciters[(idx + step) % R]!;
    if (!excludedOn(platform, String(candidate.cdnSlug), surah, from, to, kind)) {
      if (skipped < excludedBefore) {
        skipped++;
        continue;
      }
      return candidate;
    }
  }
  return reciters[idx]!;
}

function jobFor(
  kind: "short" | "long",
  translation: CatalogItem,
  reciter: CatalogItem,
  surah: number,
  from: number,
  to: number,
  schedule: string,
  platforms: string[],
) {
  const meta = surahMeta(surah);
  const audio =
    args.audio === "text"
      ? "text"
      : args.audio === "audio"
        ? "audio"
        : audioTextIds.has(Number(translation.id))
          ? "audio"
          : "text";
  const job: CaptionJob = {
    kind,
    surah,
    from,
    to,
    reciterName: String(reciter.name),
    translationName: String(translation.name),
    language: String(translation.language),
  };
  const aspect = kind === "short" ? "916" : "169";
  return {
    key: `${kind}-s${sss(surah)}-${String(from).padStart(3, "0")}-${String(to).padStart(3, "0")}-${String(reciter.cdnSlug)}-${String(translation.slug)}-${audio}`,
    ...job,
    reciter: reciter.cdnSlug,
    translation: translation.slug,
    audio,
    aspect,
    composition: `RecitationClip-${aspect}`,
    platforms,
    schedule,
    title: captionTitle(job, meta),
    captions: captionFor(job, meta),
  };
}

type Job = ReturnType<typeof jobFor>;

function makeJobs(kind: "short" | "long", index: number, dailyShortIndex = -1): Job[] {
  let translation: CatalogItem;
  let r: number;
  let surah: number;
  let from: number;
  let to: number;
  const slotIndex = dailyShortIndex >= 0 ? dailyShortIndex : index % SHORT_SLOTS.length;
  if (kind === "short") {
    // 5 distinct reciters and 5 timezone-matched audio languages every day,
    // cycling cleanly across the top 40 reciters and all popular ranges.
    // Stagger each slot's pool phase across days so secondary languages stay
    // spread out, keeping every day anchored on 3-4 flagship languages.
    const dayIndex = Math.floor(index / 5);
    const pool = SHORT_SLOT_POOLS[slotIndex % SHORT_SLOT_POOLS.length]!;
    translation = pool[(dayIndex + slotIndex * 2) % pool.length]!;
    r = index % R;
    const range = ranges[index % P]!;
    surah = range.surah;
    from = range.from;
    to = range.to;
  } else {
    // Deterministic from longOffset so daily.yml and recitations-long.yml always match.
    // Stride 7 (coprime to 40) visits all 40 reciters without colliding with short slots.
    translation = LONG_TRANSLATION_POOL[index % LONG_TRANSLATION_POOL.length]!;
    r = (index * 7 + 3) % R;
    surah = (index % S) + 1;
    from = 1;
    to = surahMeta(surah).verses;
  }
  const reciter = pickReciter(r);
  const schedule = kind === "long" ? slot(18) : slot(SHORT_SLOTS[slotIndex % SHORT_SLOTS.length]!);
  const base = platformsFor(kind, dailyShortIndex);
  const allowed = base.filter((platform) => !excludedOn(platform, String(reciter.cdnSlug), surah, from, to, kind));

  const jobs: Job[] = [];
  if (allowed.length > 0) {
    jobs.push(jobFor(kind, translation, reciter, surah, from, to, schedule, allowed));
  }
  for (const platform of base.filter((p) => !allowed.includes(p))) {
    const safe = nextSafeReciter(r, platform, surah, from, to, kind);
    console.error(`# ${platform}: ${String(reciter.cdnSlug)} excluded for ${surah}:${from}-${to}, using ${String(safe.cdnSlug)}`);
    jobs.push(jobFor(kind, translation, safe, surah, from, to, schedule, [platform]));
  }
  return jobs;
}

const mode = args.mode ?? "mixed";
const count = Number(args.count ?? (mode === "mixed" ? 5 : 1));
const offset = args.offset !== undefined ? Number(args.offset) : undefined;
const jobs: Job[] = [];
let next = { shortCursor: state.shortCursor, longCursor: state.longCursor };

if (mode === "daily") {
  const start = offset ?? state.shortCursor;
  for (let i = 0; i < 5; i++) jobs.push(...makeJobs("short", start + i, i));
  jobs.push(...makeJobs("long", state.longCursor));
  // Guarantee every platform has its full 5 daily slots planned (4 shorts + 1 long for long-capable, 5 shorts for shorts-only).
  const plannedCounts: Record<string, number> = {};
  for (const j of jobs) {
    for (const p of j.platforms) plannedCounts[p] = (plannedCounts[p] ?? 0) + 1;
  }
  for (const p of ALL_SHORT) {
    if ((plannedCounts[p] ?? 0) !== 5) {
      throw new Error(`daily plan invariant failed: ${p} has ${plannedCounts[p] ?? 0} posts (expected 5)`);
    }
  }
  next = { shortCursor: start + 5, longCursor: state.longCursor + 1 };
} else if (mode === "shorts") {
  const start = offset ?? state.shortCursor;
  for (let i = 0; i < count; i++) jobs.push(...makeJobs("short", start + i));
  next = { ...state, shortCursor: start + count };
} else if (mode === "longs") {
  const start = offset ?? state.longCursor;
  for (let i = 0; i < count; i++) jobs.push(...makeJobs("long", start + i));
  next = { ...state, longCursor: start + count };
} else {
  const batch = offset ?? Math.max(Math.floor(state.shortCursor / 4), state.longCursor);
  for (let i = 0; i < 4; i++) jobs.push(...makeJobs("short", batch * 4 + i));
  jobs.push(...makeJobs("long", batch));
  next = { shortCursor: batch * 4 + 4, longCursor: batch + 1 };
}

// Clamp to the space (it is effectively infinite, but keep the state sane).
next = { shortCursor: next.shortCursor % SHORT_SPACE, longCursor: next.longCursor % LONG_SPACE };

const output = { jobs, next, space: { shorts: SHORT_SPACE, longs: LONG_SPACE } };
if (args.write) writeFileSync(args.write, `${JSON.stringify(output, null, 2)}\n`);
console.log(JSON.stringify(output));
