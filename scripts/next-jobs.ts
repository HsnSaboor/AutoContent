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

const REPO = join(import.meta.dir, "..");
const STATE = join(REPO, "state/recitations.json");
const ranges = JSON.parse(readFileSync(join(CATALOG, "popularRanges.json"), "utf8")) as Range[];
const reciters = catalog("reciters");
const translations = catalog("translations");

const audioByText = new Map(
  catalog("translationAudio").map((v) => [Number(v.textResourceId), v]),
);
const ordered: CatalogItem[] =
  (args.order ?? "audio-first") === "audio-first"
    ? [
        ...translations.filter((t) => Boolean(t.hasAudio)),
        ...translations.filter((t) => !t.hasAudio),
      ]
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

const pickTranslation = (t: number) => ordered[t % T]!;
const pickReciter = (r: number) => reciters[r % R]!;

function makeJob(kind: "short" | "long", index: number, dailyShortIndex = -1) {
  let t: number;
  let r: number;
  let surah: number;
  let from: number;
  let to: number;
  if (kind === "short") {
    t = Math.floor(index / (R * P));
    r = Math.floor((index % (R * P)) / P);
    const range = ranges[index % P]!;
    surah = range.surah;
    from = range.from;
    to = range.to;
  } else {
    t = Math.floor(index / (R * S));
    r = Math.floor((index % (R * S)) / S);
    surah = (index % S) + 1;
    from = 1;
    to = surahMeta(surah).verses;
  }
  const translation = pickTranslation(t);
  const reciter = pickReciter(r);
  const meta = surahMeta(surah);
  const audio =
    args.audio === "text"
      ? "text"
      : args.audio === "audio"
        ? "audio"
        : translation.hasAudio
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
    // The 5th daily short only goes to the shorts-only platforms, so the
    // long-capable ones stay at 4 shorts + 1 long.
    platforms: dailyShortIndex === 4 ? ["tiktok", "threads"] : undefined,
    schedule: kind === "long" ? slot(18) : slot(SHORT_SLOTS[index % SHORT_SLOTS.length]!),
    title: captionTitle(job, meta),
    captions: captionFor(job, meta),
  };
}

// Daily slots (UTC): shorts fill 12/14/16/20, the long takes 18:00.
const date = args.date ?? new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
const slot = (hour: number) => `${date}T${String(hour).padStart(2, "0")}:00:00Z`;
const SHORT_SLOTS = [12, 14, 16, 20, 18];

const mode = args.mode ?? "mixed";
const count = Number(args.count ?? (mode === "mixed" ? 5 : 1));
const offset = args.offset !== undefined ? Number(args.offset) : undefined;
const jobs: ReturnType<typeof makeJob>[] = [];
let next = { shortCursor: state.shortCursor, longCursor: state.longCursor };

if (mode === "daily") {
  const start = offset ?? state.shortCursor;
  for (let i = 0; i < 5; i++) jobs.push(makeJob("short", start + i, i));
  jobs.push(makeJob("long", state.longCursor));
  next = { shortCursor: start + 5, longCursor: state.longCursor + 1 };
} else if (mode === "shorts") {
  const start = offset ?? state.shortCursor;
  for (let i = 0; i < count; i++) jobs.push(makeJob("short", start + i));
  next = { ...state, shortCursor: start + count };
} else if (mode === "longs") {
  const start = offset ?? state.longCursor;
  for (let i = 0; i < count; i++) jobs.push(makeJob("long", start + i));
  next = { ...state, longCursor: start + count };
} else {
  const batch = offset ?? Math.max(state.shortCursor / 4, state.longCursor);
  for (let i = 0; i < 4; i++) jobs.push(makeJob("short", batch * 4 + i));
  jobs.push(makeJob("long", batch));
  next = { shortCursor: batch * 4 + 4, longCursor: batch + 1 };
}

// Clamp to the space (it is effectively infinite, but keep the state sane).
next = { shortCursor: next.shortCursor % SHORT_SPACE, longCursor: next.longCursor % LONG_SPACE };

const output = { jobs, next, space: { shorts: SHORT_SPACE, longs: LONG_SPACE } };
if (args.write) writeFileSync(args.write, `${JSON.stringify(output, null, 2)}\n`);
console.log(JSON.stringify(output));
