/**
 * Scenic video background resolver & ffmpeg stitcher for recitation clips.
 *
 * Reads the scenic catalog under `projects/mualim.app/catalog/scenic/`:
 *  - themes.json
 *  - quran-topics.json
 *  - clips.jsonl (or clips.jsonl.gz)
 *
 * S-Tier Chooser (v2):
 *  - Ayah-synchronized per-topic visual chapters driven by `quran-topics.json`
 *  - Strict direct-theme tiering with tag-purity scoring (1/themes.length)
 *  - Strong NASA priority (up to 100% NASA on matching themes, zero 16:9->9:16 penalty)
 *  - Allows >= 720p clips with soft quality preference for 1080p/1440p/4K
 *  - Strict zero-repeat internally per video + cross-video history ring buffer
 *  - Chunked FFmpeg xfade stitching so long videos never OOM or loop early
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { gunzipSync } from "node:zlib";
import { APP, CACHE, CATALOG, env } from "./quran";

const SCENIC_DIR = join(CATALOG, "scenic");
// Keep raw downloaded scenic source files outside public/cache so Remotion's
// webpack bundler and CI artifact uploads never hash or copy gigabytes of raw clips.
const RAW_CACHE_DIR = join(tmpdir(), `mualim-scenic-raw-${process.getuid?.() ?? "u"}`);
const HISTORY_PATH = join(APP, "recitations/state/scenic-history.json");

const CHOOSER_VERSION = 4;
const DEFAULT_THEME = "cosmos-starry-night";
const DEFAULT_SCRIM = 0.5;
const FADE_SEC = 1.1;
const MIN_SEG_SEC = 2.4;
const MAX_UNIQUE_CLIPS = 140;
const STITCH_BATCH_SIZE = 16;
const HISTORY_MAX_ENTRIES = 250;
const DOWNLOAD_TIMEOUT_MS = 30_000;

/**
 * NASA broadcast / news / talking-head / title-slate IDs that routinely carry
 * burned-in text ("NASA Direct presents", "This Week @NASA", "What's Up", lower-thirds).
 */
const NASA_BROADCAST_BLOCKLIST =
  /(this\s*week|whats[\s_-]*up|rptrpkg|highlights|webcast|briefing|interview|press|podcast|contributors|nsl\b|nslep|episode|ep\d+|football|nasa\s*direct|^ksc[_-]|^vafb[_-]|^nhq[_-]|^maf[_-]|^afrc[_-]|^msfc[_-]|^arc-|trailer|promo|recap|overview|q&a|qa_|panel|lecture|talk|speech|message|announcement|rollout|launch_replay|fixture|testing)/i;

/** Pure visual space / scientific visualization NASA keywords to prefer. */
const NASA_PURE_VISUAL_BOOST =
  /(animation|b[_-]?roll|timelapse|supernova|nebula|galaxy|milky|starlight|aurora|eclipse|earth|iss|orbit|solar|sun|moon|lunar|jupiter|saturn|mars|cosmos|space|flythrough|visualization|sim)/i;

export type ThemeDef = {
  id: string;
  category: string;
  label: string;
  mood: string;
  scrim: number;
};

export type TopicRange = {
  from: number;
  to: number;
  theme: string;
  secondary?: string[];
  topic: string;
};

export type ClipRecord = {
  id: string;
  source: string;
  sourceId: string;
  themes: string[];
  url: string;
  width: number;
  height: number;
  orientation: "9x16" | "16x9";
  duration: number;
  license: string;
};

export type AyahTiming = {
  ayah: number;
  startSec: number;
  endSec: number;
};

export type VisualChapter = {
  from: number;
  to: number;
  theme: string;
  secondary: string[];
  topic: string;
  scrim: number;
  startSec: number;
  endSec: number;
  durationSec: number;
};

export type ResolvedThemes = {
  primaryTheme: string;
  themes: string[];
  scrim: number;
  topics: string[];
};

export type ScenicBackgroundResult = {
  relPath: string;
  theme: string;
  scrim: number;
  clipsUsed: string[];
  chapters?: Array<{ from: number; to: number; theme: string; clips: number; nasa: number }>;
};

let themesCache: Map<string, ThemeDef> | null = null;
let topicsCache: Record<string, TopicRange[]> | null | undefined;
let clipsCache: ClipRecord[] | null | undefined;

function loadThemes(): Map<string, ThemeDef> {
  if (themesCache) return themesCache;
  const map = new Map<string, ThemeDef>();
  const path = join(SCENIC_DIR, "themes.json");
  if (existsSync(path)) {
    try {
      const parsed = JSON.parse(readFileSync(path, "utf8")) as { items?: ThemeDef[] };
      for (const item of parsed.items ?? []) {
        map.set(item.id, item);
      }
    } catch (err) {
      console.warn(`[scenic] failed to parse themes.json: ${String(err)}`);
    }
  }
  themesCache = map;
  return map;
}

function loadTopics(): Record<string, TopicRange[]> | null {
  if (topicsCache !== undefined) return topicsCache;
  const path = join(SCENIC_DIR, "quran-topics.json");
  if (!existsSync(path)) {
    topicsCache = null;
    return null;
  }
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8")) as {
      surahs?: Record<string, TopicRange[]>;
    };
    topicsCache = parsed.surahs ?? null;
  } catch (err) {
    console.warn(`[scenic] failed to parse quran-topics.json: ${String(err)}`);
    topicsCache = null;
  }
  return topicsCache;
}

export function loadClips(): ClipRecord[] | null {
  if (clipsCache !== undefined) return clipsCache;
  const jsonlPath = join(SCENIC_DIR, "clips.jsonl");
  const gzPath = join(SCENIC_DIR, "clips.jsonl.gz");
  let raw = "";
  try {
    if (existsSync(jsonlPath)) {
      raw = readFileSync(jsonlPath, "utf8");
    } else if (existsSync(gzPath)) {
      raw = gunzipSync(readFileSync(gzPath)).toString("utf8");
    } else {
      clipsCache = null;
      return null;
    }
  } catch (err) {
    console.warn(`[scenic] failed to read clips catalog: ${String(err)}`);
    clipsCache = null;
    return null;
  }

  const clips: ClipRecord[] = [];
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed) as ClipRecord;
      const minDim = Math.min(Number(parsed.width ?? 0), Number(parsed.height ?? 0));
      if (parsed.id && parsed.url && Array.isArray(parsed.themes) && minDim >= 720) {
        clips.push(parsed);
      }
    } catch {
      // Skip malformed line
    }
  }
  clipsCache = clips;
  return clips;
}

// ---- Cross-video history ring buffer ---------------------------------------
type ScenicHistoryFile = {
  maxEntries: number;
  recent: string[];
};

function loadRecentHistory(): string[] {
  if (!existsSync(HISTORY_PATH)) return [];
  try {
    const parsed = JSON.parse(readFileSync(HISTORY_PATH, "utf8")) as Partial<ScenicHistoryFile>;
    if (Array.isArray(parsed.recent)) {
      return parsed.recent.filter((x): x is string => typeof x === "string" && x.length > 0);
    }
  } catch {
    // Ignore corrupt history
  }
  return [];
}

function recordRecentHistory(newClipIds: string[]): void {
  if (!newClipIds.length) return;
  try {
    const prev = loadRecentHistory();
    const merged: string[] = [];
    const seen = new Set<string>();
    for (const id of [...newClipIds, ...prev]) {
      if (!seen.has(id)) {
        seen.add(id);
        merged.push(id);
      }
      if (merged.length >= HISTORY_MAX_ENTRIES) break;
    }
    const dir = join(APP, "recitations/state");
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      HISTORY_PATH,
      `${JSON.stringify({ maxEntries: HISTORY_MAX_ENTRIES, recent: merged }, null, 2)}\n`,
    );
  } catch (err) {
    console.warn(`[scenic] could not update scenic-history.json: ${String(err)}`);
  }
}

// ---- Theme & Chapter Resolution --------------------------------------------
/**
 * Resolve matching primary/secondary scenic themes and recommended scrim
 * for a given Quran surah and inclusive ayah range [from, to].
 */
export function resolveThemesForRange(
  surah: number,
  from: number,
  to: number,
): ResolvedThemes {
  const themeMap = loadThemes();
  const topicsBySurah = loadTopics();
  const ranges = topicsBySurah?.[String(surah)] ?? [];

  const overlapping = ranges.filter((r) => r.from <= to && r.to >= from);
  if (!overlapping.length) {
    const fallback = themeMap.get(DEFAULT_THEME);
    return {
      primaryTheme: fallback?.id ?? DEFAULT_THEME,
      themes: [fallback?.id ?? DEFAULT_THEME],
      scrim: fallback?.scrim ?? DEFAULT_SCRIM,
      topics: [],
    };
  }

  const primaryWeights = new Map<string, number>();
  const primaryOrder: string[] = [];
  const secondaryOrder: string[] = [];
  const topics: string[] = [];
  const seenTopics = new Set<string>();

  for (const r of overlapping) {
    const overlapCount = Math.min(r.to, to) - Math.max(r.from, from) + 1;
    if (r.theme) {
      if (!primaryWeights.has(r.theme)) primaryOrder.push(r.theme);
      primaryWeights.set(r.theme, (primaryWeights.get(r.theme) ?? 0) + overlapCount);
    }
    for (const sec of r.secondary ?? []) {
      if (sec && !secondaryOrder.includes(sec)) secondaryOrder.push(sec);
    }
    const topic = r.topic?.trim();
    if (topic && !seenTopics.has(topic)) {
      seenTopics.add(topic);
      topics.push(topic);
    }
  }

  primaryOrder.sort((a, b) => (primaryWeights.get(b) ?? 0) - (primaryWeights.get(a) ?? 0));
  const primaryTheme = primaryOrder[0] ?? DEFAULT_THEME;

  const themes: string[] = [];
  for (const id of [...primaryOrder, ...secondaryOrder]) {
    if (!themes.includes(id)) themes.push(id);
  }

  const scrimValues = primaryOrder
    .map((id) => themeMap.get(id)?.scrim)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const scrim = scrimValues.length
    ? Math.max(...scrimValues)
    : (themeMap.get(primaryTheme)?.scrim ?? DEFAULT_SCRIM);

  return {
    primaryTheme,
    themes,
    scrim,
    topics,
  };
}

/**
 * Resolve ayah-synchronized visual chapters for [from, to].
 * Consecutive ayahs sharing the same `quran-topics.json` theme/topic merge into
 * one chapter whose duration matches their exact combined audio timeline.
 */
export function resolveChaptersForRange(
  surah: number,
  from: number,
  to: number,
  totalDurationSec: number,
  ayahTimings?: AyahTiming[],
): VisualChapter[] {
  const themeMap = loadThemes();
  const topicsBySurah = loadTopics();
  const ranges = topicsBySurah?.[String(surah)] ?? [];

  const timingByAyah = new Map<number, AyahTiming>();
  for (const t of ayahTimings ?? []) {
    timingByAyah.set(t.ayah, t);
  }

  const rawChapters: Array<{
    from: number;
    to: number;
    theme: string;
    secondary: string[];
    topic: string;
    scrim: number;
    ayahs: number[];
  }> = [];

  for (let ayah = from; ayah <= to; ayah++) {
    const match = ranges.find((r) => ayah >= r.from && ayah <= r.to);
    const theme = match?.theme || DEFAULT_THEME;
    const secondary = (match?.secondary ?? []).filter(Boolean);
    const topic = match?.topic?.trim() || "";
    const scrim = themeMap.get(theme)?.scrim ?? DEFAULT_SCRIM;

    const prev = rawChapters[rawChapters.length - 1];
    if (prev && prev.theme === theme && prev.topic === topic) {
      prev.to = ayah;
      prev.ayahs.push(ayah);
      for (const s of secondary) {
        if (!prev.secondary.includes(s)) prev.secondary.push(s);
      }
    } else {
      rawChapters.push({
        from: ayah,
        to: ayah,
        theme,
        secondary: [...secondary],
        topic,
        scrim,
        ayahs: [ayah],
      });
    }
  }

  if (!rawChapters.length) {
    const fallback = themeMap.get(DEFAULT_THEME);
    return [
      {
        from,
        to,
        theme: fallback?.id ?? DEFAULT_THEME,
        secondary: [],
        topic: "",
        scrim: fallback?.scrim ?? DEFAULT_SCRIM,
        startSec: 0,
        endSec: totalDurationSec,
        durationSec: totalDurationSec,
      },
    ];
  }

  const hasAllTimings =
    ayahTimings &&
    ayahTimings.length > 0 &&
    rawChapters.every((ch) => ch.ayahs.some((a) => timingByAyah.has(a)));

  const chapters: VisualChapter[] = [];
  const totalAyahs = Math.max(1, to - from + 1);
  let cursor = 0;

  for (let i = 0; i < rawChapters.length; i++) {
    const ch = rawChapters[i]!;
    let startSec: number;
    let endSec: number;

    if (hasAllTimings) {
      const times = ch.ayahs
        .map((a) => timingByAyah.get(a))
        .filter((t): t is AyahTiming => Boolean(t));
      startSec = i === 0 ? 0 : times[0]!.startSec;
      endSec =
        i === rawChapters.length - 1 ? totalDurationSec : times[times.length - 1]!.endSec;
    } else {
      startSec = cursor;
      const share = (ch.ayahs.length / totalAyahs) * totalDurationSec;
      endSec = i === rawChapters.length - 1 ? totalDurationSec : cursor + share;
      cursor = endSec;
    }

    const durationSec = Math.max(MIN_SEG_SEC, endSec - startSec);
    chapters.push({
      from: ch.from,
      to: ch.to,
      theme: ch.theme,
      secondary: ch.secondary,
      topic: ch.topic,
      scrim: ch.scrim,
      startSec,
      endSec: startSec + durationSec,
      durationSec,
    });
  }

  return chapters;
}

// ---- S-Tier Candidate Ranking ----------------------------------------------
function hashUnit(seed: string, item: string): number {
  const hex = createHash("sha256").update(`${seed}:${item}`).digest("hex").slice(0, 8);
  return parseInt(hex, 16) / 0xffffffff;
}

/**
 * Rank all eligible catalog clips for a single visual chapter.
 *
 * Strict tier priority (lower tier index wins):
 *   0: Direct primary theme + NASA (zero 16:9->9:16 penalty; allows up to 100% NASA)
 *   1: Direct primary theme (all other sources, purity-weighted)
 *   2: Direct secondary theme + NASA (zero orientation penalty)
 *   3: Direct secondary theme (all other sources, purity-weighted)
 *   4: Same-category theme + NASA
 *   5: Same-category theme (all other sources)
 *   6: Catalog fallback
 *
 * Inside every tier:
 *   - Unseen clips (not in cross-video history) beat recently used clips (+1000)
 *   - Direct theme purity (1 / themes.length) strongly beats diluted multi-tag clips (+300 * purity)
 *   - Resolution >= 720p allowed; soft bonus for 1080p / 1440p / 4K
 *   - Native orientation soft bonus (+20) for non-NASA only; NASA has 0 orientation penalty
 *   - Ideal duration fit (8–25s) gets +15
 */
export function rankCandidatesForChapter(
  clips: ClipRecord[],
  chapter: Pick<VisualChapter, "theme" | "secondary">,
  aspect: "9x16" | "16x9",
  seed: string,
  excludedIds: Set<string>,
  recentHistory: string[],
): ClipRecord[] {
  const themeMap = loadThemes();
  const primaryCategory = themeMap.get(chapter.theme)?.category ?? "";
  const secondarySet = new Set(chapter.secondary);

  // Map clip ID -> recency index (0 = most recently used, higher = older).
  const recencyIndex = new Map<string, number>();
  for (let i = 0; i < recentHistory.length; i++) {
    const id = recentHistory[i]!;
    if (!recencyIndex.has(id)) recencyIndex.set(id, i);
  }

  const scored: Array<{ clip: ClipRecord; tier: number; score: number }> = [];

  for (const clip of clips) {
    if (excludedIds.has(clip.id)) continue;

    const isNasa = clip.source === "nasa";
    // Skip NASA broadcast/news/press/webcast clips that carry burned-in slates & lower-thirds.
    if (isNasa && NASA_BROADCAST_BLOCKLIST.test(clip.sourceId)) continue;

    const hasPrimary = clip.themes.includes(chapter.theme);
    const hasSecondary = !hasPrimary && clip.themes.some((t) => secondarySet.has(t));
    const hasCategory =
      !hasPrimary &&
      !hasSecondary &&
      primaryCategory.length > 0 &&
      clip.themes.some((t) => themeMap.get(t)?.category === primaryCategory);

    let tier: number;
    if (hasPrimary && isNasa) tier = 0;
    else if (hasPrimary) tier = 1;
    else if (hasSecondary && isNasa) tier = 2;
    else if (hasSecondary) tier = 3;
    else if (hasCategory && isNasa) tier = 4;
    else if (hasCategory) tier = 5;
    else tier = 6;

    // 1. Cross-video recency: unseen clips strongly beat recently used ones.
    const histIdx = recencyIndex.get(clip.id);
    const recencyScore = histIdx === undefined ? 1000 : (histIdx / Math.max(1, recentHistory.length)) * 100;

    // 2. Direct thematic purity: 1-tag clip (+300) >> 2-tag (+150) >> 5-tag (+60).
    const tagCount = Math.max(1, clip.themes.length);
    const purityScore = 300 / tagCount;

    // 3. Resolution quality (>= 720p all allowed; prefer higher res softly).
    const minDim = Math.min(clip.width, clip.height);
    const resScore = minDim >= 2160 ? 45 : minDim >= 1440 ? 35 : minDim >= 1080 ? 25 : 10;

    // 4. Orientation: zero penalty for NASA; soft +20 for native non-NASA.
    const orientScore = isNasa ? 0 : clip.orientation === aspect ? 20 : 0;

    // 5. Duration fit + pure visual NASA boost.
    const dur = Number(clip.duration ?? 0);
    const durScore = dur >= 8 && dur <= 25 ? 15 : dur >= 5 && dur <= 60 ? 8 : dur > 0 && dur < 5 ? -10 : 0;
    const nasaVisualBoost = isNasa && NASA_PURE_VISUAL_BOOST.test(clip.sourceId) ? 35 : 0;

    // 6. Deterministic tie-breaker for variety across surahs/ranges.
    const tieBreak = hashUnit(seed, clip.id) * 12;

    scored.push({
      clip,
      tier,
      score: recencyScore + purityScore + resScore + orientScore + durScore + nasaVisualBoost + tieBreak,
    });
  }

  scored.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    return b.score - a.score;
  });

  return scored.map((s) => s.clip);
}

// ---- Download & FFmpeg Stitching -------------------------------------------
function safeFilename(id: string, url: string): string {
  const safeId = id.replace(/[^a-zA-Z0-9._-]/g, "_");
  let ext = ".mp4";
  try {
    const parsedExt = extname(new URL(url).pathname).toLowerCase();
    if (parsedExt && /^\.[a-z0-9]{2,5}$/.test(parsedExt)) {
      ext = parsedExt;
    }
  } catch {
    // keep .mp4
  }
  return `${safeId}${ext}`;
}

function probeVideoDuration(file: string): number | null {
  try {
    const out = execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "format=duration",
        "-of",
        "csv=p=0",
        file,
      ],
      { stdio: ["ignore", "pipe", "pipe"] },
    )
      .toString()
      .trim();
    const dur = Number(out.split("\n")[0]);
    return Number.isFinite(dur) && dur > 0 ? dur : null;
  } catch {
    return null;
  }
}

async function fetchFreshPixabayUrl(sourceId: string): Promise<string | null> {
  const apiKey = env.PIXABAY_API_KEY;
  if (!apiKey || !sourceId) return null;
  try {
    const url = `https://pixabay.com/api/videos/?key=${encodeURIComponent(apiKey)}&id=${encodeURIComponent(sourceId)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      hits?: Array<{
        videos?: {
          large?: { url?: string };
          medium?: { url?: string };
          small?: { url?: string };
        };
      }>;
    };
    const videos = data.hits?.[0]?.videos;
    return videos?.large?.url || videos?.medium?.url || videos?.small?.url || null;
  } catch {
    return null;
  }
}

async function downloadRawClip(clip: ClipRecord): Promise<{ file: string; duration: number } | null> {
  mkdirSync(RAW_CACHE_DIR, { recursive: true });
  const dest = join(RAW_CACHE_DIR, safeFilename(clip.id, clip.url));

  if (existsSync(dest)) {
    const dur = probeVideoDuration(dest);
    if (dur && dur >= 1.5) return { file: dest, duration: dur };
    try {
      unlinkSync(dest);
    } catch {
      // ignore
    }
  }

  let downloadUrl = clip.url;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(downloadUrl, {
        signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
        headers: {
          "User-Agent": "mualim-recitations/1.0 (+https://mualim.app)",
        },
      });
      if (!res.ok) {
        if (
          attempt === 0 &&
          clip.source === "pixabay" &&
          (res.status === 403 || res.status === 404 || res.status === 410) &&
          env.PIXABAY_API_KEY
        ) {
          const fresh = await fetchFreshPixabayUrl(clip.sourceId);
          if (fresh && fresh !== downloadUrl) {
            downloadUrl = fresh;
            continue;
          }
        }
        return null;
      }

      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 10_000) return null;
      const tmpDest = `${dest}.tmp.${process.pid}`;
      writeFileSync(tmpDest, buf);
      renameSync(tmpDest, dest);

      const dur = probeVideoDuration(dest);
      if (dur && dur >= 1.5) {
        return { file: dest, duration: dur };
      }
      try {
        unlinkSync(dest);
      } catch {
        // ignore
      }
      return null;
    } catch {
      return null;
    }
  }
  return null;
}

// ---- Zero-Text / Slate Verification Guard ----------------------------------
let tesseractAvailable: boolean | null = null;
function hasTesseract(): boolean {
  if (tesseractAvailable !== null) return tesseractAvailable;
  try {
    execFileSync("tesseract", ["--version"], { stdio: ["ignore", "pipe", "pipe"] });
    tesseractAvailable = true;
  } catch {
    tesseractAvailable = false;
  }
  return tesseractAvailable;
}

/**
 * Inspect 3 frames (start+0.5s, mid, end-0.5s) of the exact cropped output
 * window [trimStart, trimStart + segDuration].
 * Rejects any window containing burned-in text, title slates, lower-thirds,
 * watermarks, or completely black blank frames.
 */
function verifyWindowHasNoText(
  file: string,
  trimStart: number,
  segDuration: number,
  width: number,
  height: number,
): { clean: boolean; reason?: string } {
  const workDir = join(
    tmpdir(),
    `scenic-ocr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  );
  mkdirSync(workDir, { recursive: true });
  try {
    const sampleOffsets = [
      trimStart + Math.min(0.6, segDuration * 0.15),
      trimStart + segDuration * 0.5,
      trimStart + Math.max(0.6, segDuration - 0.6),
    ];

    const checkW = width < height ? 450 : 640;
    const checkH = Math.round((checkW * height) / width);
    const vfCrop = `scale=${checkW}:${checkH}:force_original_aspect_ratio=increase,crop=${checkW}:${checkH},setsar=1`;
    const useOcr = hasTesseract();

    for (let idx = 0; idx < sampleOffsets.length; idx++) {
      const ts = sampleOffsets[idx]!;
      const framePath = join(workDir, `f${idx}.png`);
      const boostPath = join(workDir, `b${idx}.png`);

      try {
        execFileSync(
          "ffmpeg",
          [
            "-y",
            "-v",
            "error",
            "-ss",
            ts.toFixed(3),
            "-i",
            file,
            "-frames:v",
            "1",
            "-vf",
            vfCrop,
            framePath,
          ],
          { stdio: ["ignore", "pipe", "pipe"] },
        );
      } catch {
        return { clean: false, reason: "frame-extract-failed" };
      }

      if (!existsSync(framePath)) return { clean: false, reason: "missing-frame" };

      // 1. Blank/black slate guard: check average luma via ffmpeg signalstats.
      try {
        const statsOut = execFileSync(
          "ffprobe",
          [
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            `movie=${framePath.replace(/:/g, "\\:")},signalstats`,
            "-show_entries",
            "frame_tags=lavfi.signalstats.YAVG,lavfi.signalstats.YMAX",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
          ],
          { stdio: ["ignore", "pipe", "pipe"] },
        )
          .toString()
          .trim()
          .split("\n");
        const yAvg = Number(statsOut[0] ?? "50");
        const yMax = Number(statsOut[1] ?? "200");
        if (Number.isFinite(yAvg) && Number.isFinite(yMax) && yAvg < 12 && yMax < 45) {
          return { clean: false, reason: `black-slate(YAVG=${yAvg.toFixed(1)})` };
        }
      } catch {
        // Non-fatal if signalstats probe fails
      }

      if (!useOcr) continue;

      // 2. High-contrast grayscale pass so even faint dark-gray slates/watermarks are caught.
      try {
        execFileSync(
          "ffmpeg",
          [
            "-y",
            "-v",
            "error",
            "-i",
            framePath,
            "-vf",
            "format=gray,eq=contrast=1.65:brightness=0.06",
            boostPath,
          ],
          { stdio: ["ignore", "pipe", "pipe"] },
        );
      } catch {
        // Fallback to raw framePath
      }

      for (const target of existsSync(boostPath) ? [framePath, boostPath] : [framePath]) {
        try {
          const tsv = execFileSync("tesseract", [target, "stdout", "--psm", "11", "tsv"], {
            stdio: ["ignore", "pipe", "ignore"],
            timeout: 8000,
          }).toString();

          let confidentWords = 0;
          let confidentChars = 0;
          for (const line of tsv.split("\n").slice(1)) {
            const cols = line.split("\t");
            if (cols.length < 12) continue;
            const conf = Number(cols[10]);
            const text = (cols[11] ?? "").trim();
            if (!Number.isFinite(conf) || conf < 58 || !text) continue;
            const cleanAlpha = text.replace(/[^A-Za-z0-9]/g, "");
            if (/[A-Za-z]{3,}/.test(cleanAlpha) || /^\d{4}$/.test(cleanAlpha)) {
              confidentWords++;
              confidentChars += cleanAlpha.length;
              if (confidentWords >= 1 && cleanAlpha.length >= 4 && conf >= 68) {
                return { clean: false, reason: `ocr-text("${cleanAlpha}",conf=${Math.round(conf)})` };
              }
              if (confidentWords >= 2 || confidentChars >= 6) {
                return { clean: false, reason: `ocr-text("${cleanAlpha}",words=${confidentWords})` };
              }
            }
          }
        } catch {
          // Non-fatal tesseract timeout
        }
      }
    }

    return { clean: true };
  } finally {
    try {
      rmSync(workDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

/**
 * Find a verified text-free [trimStart, trimStart + segDuration] window inside a
 * downloaded clip. For NASA and long clips (>20s), always seeks into the middle
 * (skipping intro slates and outro credits). Returns null if no clean window exists.
 */
function findCleanWindow(
  file: string,
  clip: ClipRecord,
  clipDuration: number,
  segDuration: number,
  width: number,
  height: number,
): number | null {
  const maxStart = Math.max(0, clipDuration - segDuration - 0.15);
  const isNasa = clip.source === "nasa";
  const candidates: number[] = [];

  if (isNasa || clipDuration > 22) {
    // Skip intro slates (first >= 8s or 22%) and outro credits (last >= 5s or 15%).
    const safeMin = Math.min(maxStart, Math.max(isNasa ? 8 : 3, clipDuration * 0.22));
    const safeMax = Math.max(safeMin, Math.min(maxStart, clipDuration * 0.72));
    const span = Math.max(0, safeMax - safeMin);
    candidates.push(
      safeMin + span * 0.25,
      safeMin + span * 0.6,
      safeMin + span * 0.9,
    );
  } else {
    candidates.push(0);
    if (maxStart >= 3) candidates.push(maxStart * 0.45);
    if (maxStart >= 6) candidates.push(maxStart * 0.8);
  }

  // Deduplicate candidate offsets within 1.5s of each other
  const uniqueStarts: number[] = [];
  for (const s of candidates) {
    const clamped = Math.max(0, Math.min(maxStart, s));
    if (!uniqueStarts.some((u) => Math.abs(u - clamped) < 1.5)) {
      uniqueStarts.push(clamped);
    }
  }

  for (const start of uniqueStarts) {
    const check = verifyWindowHasNoText(file, start, segDuration, width, height);
    if (check.clean) return start;
    console.error(`[scenic] skipped ${clip.id} @${start.toFixed(1)}s: ${check.reason}`);
  }
  return null;
}

function stitchBatch(
  segments: Array<{ file: string; trimStart: number; segDuration: number }>,
  width: number,
  height: number,
  outPath: string,
  targetDurationSec?: number,
): number {
  const vfNorm = `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},fps=30,settb=AVTB,format=yuv420p,setsar=1`;
  // Cap background bitrate dynamically so even 120-240 min 16:9 scenic tracks stay
  // strictly under webpack's 2 GB signed int32 wasm-hash limit (target < 1.7 GiB).
  const isLandscape = width > height;
  const durationCapKbps =
    targetDurationSec && targetDurationSec > 60
      ? Math.floor((1700 * 8000) / targetDurationSec)
      : 2500;
  const maxrateKbps = isLandscape ? Math.min(2500, Math.max(800, durationCapKbps)) : 4500;
  const encodeFlags = isLandscape
    ? [
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "26",
        "-maxrate",
        `${maxrateKbps}k`,
        "-bufsize",
        `${maxrateKbps * 2}k`,
      ]
    : [
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "23",
        "-maxrate",
        `${maxrateKbps}k`,
        "-bufsize",
        `${maxrateKbps * 2}k`,
      ];

  if (segments.length === 1) {
    const only = segments[0]!;
    const dur = targetDurationSec ?? only.segDuration;
    const needsLoop = only.segDuration < dur - 0.05;
    const sliceDur = needsLoop ? only.segDuration : dur;
    const sliceOut = needsLoop ? `${outPath}.slice.mp4` : outPath;
    const args = ["-y", "-v", "error"];
    if (only.trimStart > 0.05) {
      args.push("-ss", only.trimStart.toFixed(3));
    }
    args.push(
      "-i",
      only.file,
      "-t",
      sliceDur.toFixed(3),
      "-an",
      "-vf",
      vfNorm,
      ...encodeFlags,
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      sliceOut,
    );
    execFileSync("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
    if (needsLoop) {
      try {
        execFileSync(
          "ffmpeg",
          [
            "-y",
            "-v",
            "error",
            "-stream_loop",
            "-1",
            "-i",
            sliceOut,
            "-t",
            dur.toFixed(3),
            "-c",
            "copy",
            "-movflags",
            "+faststart",
            outPath,
          ],
          { stdio: ["ignore", "pipe", "pipe"] },
        );
      } finally {
        try {
          unlinkSync(sliceOut);
        } catch {}
      }
    }
    return dur;
  }

  const inputs: string[] = [];
  const filters: string[] = [];
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;
    if (seg.trimStart > 0.05) {
      inputs.push("-ss", seg.trimStart.toFixed(3));
    }
    inputs.push("-i", seg.file);
    filters.push(
      `[${i}:v]${vfNorm},trim=duration=${seg.segDuration.toFixed(3)},setpts=PTS-STARTPTS[v${i}]`,
    );
  }

  let prevLabel = "v0";
  let runningDuration = segments[0]!.segDuration;

  for (let i = 1; i < segments.length; i++) {
    const seg = segments[i]!;
    const fade = Math.min(FADE_SEC, runningDuration * 0.4, seg.segDuration * 0.4);
    const offset = Math.max(0, runningDuration - fade);
    const outLabel = i === segments.length - 1 ? "vout" : `x${i}`;
    filters.push(
      `[${prevLabel}][v${i}]xfade=transition=dissolve:duration=${fade.toFixed(3)}:offset=${offset.toFixed(3)}[${outLabel}]`,
    );
    prevLabel = outLabel;
    runningDuration = offset + seg.segDuration;
  }

  const needsLoop = targetDurationSec !== undefined && runningDuration + 0.25 < targetDurationSec;
  const stitchTarget = needsLoop ? `${outPath}.reel.mp4` : outPath;

  const stitchArgs = [
    "-y",
    "-v",
    "error",
    ...inputs,
    "-filter_complex",
    filters.join(";"),
    "-map",
    `[${prevLabel}]`,
    "-an",
    ...encodeFlags,
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
  ];
  if (targetDurationSec !== undefined && !needsLoop) {
    stitchArgs.push("-t", targetDurationSec.toFixed(3));
  }
  stitchArgs.push(stitchTarget);

  execFileSync("ffmpeg", stitchArgs, { stdio: ["ignore", "pipe", "pipe"] });

  if (needsLoop && targetDurationSec !== undefined) {
    try {
      execFileSync(
        "ffmpeg",
        [
          "-y",
          "-v",
          "error",
          "-stream_loop",
          "-1",
          "-i",
          stitchTarget,
          "-t",
          targetDurationSec.toFixed(3),
          "-c",
          "copy",
          "-movflags",
          "+faststart",
          outPath,
        ],
        { stdio: ["ignore", "pipe", "pipe"] },
      );
      return targetDurationSec;
    } finally {
      if (existsSync(stitchTarget)) {
        try {
          unlinkSync(stitchTarget);
        } catch {
          // ignore
        }
      }
    }
  }

  return targetDurationSec !== undefined ? Math.min(runningDuration, targetDurationSec) : runningDuration;
}

function stitchClips(
  segments: Array<{ file: string; trimStart: number; segDuration: number }>,
  width: number,
  height: number,
  targetDurationSec: number,
  outPath: string,
): void {
  if (segments.length <= STITCH_BATCH_SIZE) {
    stitchBatch(segments, width, height, outPath, targetDurationSec);
    return;
  }

  // Chunked stitching for long videos (>16 unique clips) to keep FFmpeg memory low.
  const chunkFiles: Array<{ file: string; trimStart: number; segDuration: number }> = [];
  try {
    for (let i = 0; i < segments.length; i += STITCH_BATCH_SIZE) {
      const batch = segments.slice(i, i + STITCH_BATCH_SIZE);
      const chunkPath = `${outPath}.chunk-${chunkFiles.length}.mp4`;
      const chunkDur = stitchBatch(batch, width, height, chunkPath);
      chunkFiles.push({ file: chunkPath, trimStart: 0, segDuration: chunkDur });
    }
    stitchBatch(chunkFiles, width, height, outPath, targetDurationSec);
  } finally {
    for (const chunk of chunkFiles) {
      if (existsSync(chunk.file)) {
        try {
          unlinkSync(chunk.file);
        } catch {
          // ignore
        }
      }
    }
  }
}

/**
 * Build (or reuse cached) scenic background video for a recitation clip.
 * Returns null if the scenic catalog is unavailable or no clips could be fetched.
 */
export async function buildScenicBackground(opts: {
  key: string;
  surah: number;
  from: number;
  to: number;
  aspect: "9x16" | "16x9";
  durationSec: number;
  ayahTimings?: AyahTiming[];
}): Promise<ScenicBackgroundResult | null> {
  const resolved = resolveThemesForRange(opts.surah, opts.from, opts.to);
  const clipDir = join(CACHE, "clips", opts.key);
  const outName = `bg-${opts.aspect}.mp4`;
  const outPath = join(clipDir, outName);
  const metaPath = join(clipDir, `bg-${opts.aspect}.meta.json`);
  const relPath = `cache/clips/${opts.key}/${outName}`;

  if (existsSync(outPath) && statSync(outPath).size > 10_000 && existsSync(metaPath)) {
    try {
      const saved = JSON.parse(readFileSync(metaPath, "utf8")) as {
        chooserVersion?: number;
        from?: number;
        to?: number;
        theme?: string;
        scrim?: number;
        clipsUsed?: string[];
        chapters?: ScenicBackgroundResult["chapters"];
      };
      const existingDur = probeVideoDuration(outPath);
      if (
        saved.chooserVersion === CHOOSER_VERSION &&
        saved.from === opts.from &&
        saved.to === opts.to &&
        existingDur &&
        existingDur >= opts.durationSec - 0.5
      ) {
        return {
          relPath,
          theme: saved.theme ?? resolved.primaryTheme,
          scrim: saved.scrim ?? resolved.scrim,
          clipsUsed: Array.isArray(saved.clipsUsed) ? saved.clipsUsed : [],
          chapters: saved.chapters,
        };
      }
    } catch {
      // Rebuild if meta is unreadable
    }
  }

  const allClips = loadClips();
  if (!allClips || !allClips.length) {
    console.warn("[scenic] no scenic clips catalog found; falling back to black stage");
    return null;
  }

  const targetDurationSec = Math.max(2, opts.durationSec + 1);
  const chapters = resolveChaptersForRange(
    opts.surah,
    opts.from,
    opts.to,
    targetDurationSec,
    opts.ayahTimings,
  );
  const recentHistory = loadRecentHistory();

  const width = opts.aspect === "9x16" ? 1080 : 1920;
  const height = opts.aspect === "9x16" ? 1920 : 1080;

  // Strict zero-repeat across all chapters within a single video.
  const usedClipIds = new Set<string>();
  const usedSourceKeys = new Set<string>();
  const selected: Array<{ clip: ClipRecord; file: string; trimStart: number; segDuration: number }> = [];
  const chapterSummary: Array<{ from: number; to: number; theme: string; clips: number; nasa: number }> = [];

  for (let chIdx = 0; chIdx < chapters.length; chIdx++) {
    if (selected.length >= MAX_UNIQUE_CLIPS) break;
    const ch = chapters[chIdx]!;
    const isLastChapter = chIdx === chapters.length - 1;
    // Add FADE_SEC overlap into the next chapter so the dissolve lands on the ayah boundary.
    const neededChapterDur = ch.durationSec + (isLastChapter ? 0 : FADE_SEC);
    const remainingBudget = Math.max(1, MAX_UNIQUE_CLIPS - selected.length);
    const candidates = rankCandidatesForChapter(
      allClips,
      ch,
      opts.aspect,
      `${opts.key}:${opts.aspect}:ch${chIdx}:${ch.theme}`,
      usedClipIds,
      recentHistory,
    );

    const chapterClips: Array<{ clip: ClipRecord; file: string; trimStart: number; segDuration: number }> = [];
    let covered = 0;
    const maxAttempts = Math.min(candidates.length, Math.max(remainingBudget * 5, 40));

    for (let i = 0; i < maxAttempts && covered < neededChapterDur - 0.15; i++) {
      if (selected.length + chapterClips.length >= MAX_UNIQUE_CLIPS) break;
      const candidate = candidates[i]!;
      const sourceKey = `${candidate.source}:${candidate.sourceId}`;
      if (usedClipIds.has(candidate.id) || usedSourceKeys.has(sourceKey)) continue;

      const downloaded = await downloadRawClip(candidate);
      if (!downloaded) continue;

      // Pick a natural segment duration (7.2-9.4s on 9:16 shorts; calmer 11-14s on 16:9 longs),
      // clamped to clip length and remaining chapter duration so chapter boundaries stay synced.
      const remaining = neededChapterDur - covered;
      const jitter = hashUnit(`${opts.key}:dur`, candidate.id) * 2.2;
      const naturalSeg = opts.aspect === "16x9" ? 11.0 + jitter * 1.4 : 7.2 + jitter;
      const maxUsable = Math.max(MIN_SEG_SEC, downloaded.duration - 0.2);
      let segDuration: number;

      if (remaining <= naturalSeg + FADE_SEC + 1.8 && maxUsable >= remaining) {
        segDuration = Math.min(maxUsable, remaining + (chapterClips.length > 0 ? FADE_SEC : 0));
      } else {
        segDuration = Math.min(naturalSeg, maxUsable);
      }

      // Verify the exact clipped window [trimStart, trimStart + segDuration] has ZERO burned-in text or blank slates.
      const trimStart = findCleanWindow(
        downloaded.file,
        candidate,
        downloaded.duration,
        segDuration,
        width,
        height,
      );
      if (trimStart === null) continue;

      usedClipIds.add(candidate.id);
      usedSourceKeys.add(sourceKey);
      chapterClips.push({ clip: candidate, file: downloaded.file, trimStart, segDuration });

      const effectiveAdd = chapterClips.length === 1 ? segDuration : Math.max(0.5, segDuration - FADE_SEC);
      covered += effectiveAdd;
    }

    selected.push(...chapterClips);
    chapterSummary.push({
      from: ch.from,
      to: ch.to,
      theme: ch.theme,
      clips: chapterClips.length,
      nasa: chapterClips.filter((c) => c.clip.source === "nasa").length,
    });
  }

  if (!selected.length) {
    console.warn("[scenic] all candidate scenic clip downloads failed; falling back to black stage");
    return null;
  }

  mkdirSync(clipDir, { recursive: true });

  try {
    stitchClips(
      selected.map((s) => ({ file: s.file, trimStart: s.trimStart, segDuration: s.segDuration })),
      width,
      height,
      targetDurationSec,
      outPath,
    );
  } catch (err) {
    console.warn(`[scenic] ffmpeg stitch failed (${String(err)}); falling back to black stage`);
    if (existsSync(outPath)) {
      try {
        unlinkSync(outPath);
      } catch {
        // ignore
      }
    }
    return null;
  } finally {
    if (process.env.CI === "true") {
      try {
        rmSync(RAW_CACHE_DIR, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }
  }

  const clipsUsed = selected.map((s) => s.clip.id);
  const totalNasa = selected.filter((s) => s.clip.source === "nasa").length;
  const maxScrim = Math.max(resolved.scrim, ...chapters.map((c) => c.scrim));

  recordRecentHistory(clipsUsed);

  writeFileSync(
    metaPath,
    `${JSON.stringify(
      {
        chooserVersion: CHOOSER_VERSION,
        from: opts.from,
        to: opts.to,
        theme: resolved.primaryTheme,
        scrim: maxScrim,
        clipsUsed,
        nasaClips: totalNasa,
        chapters: chapterSummary,
      },
      null,
      2,
    )}\n`,
  );

  console.error(
    `[scenic] v${CHOOSER_VERSION} ${opts.aspect}: ${clipsUsed.length} unique clips (${totalNasa} NASA) across ${chapterSummary.length} chapter(s): ${chapterSummary
      .map((c) => `${opts.surah}:${c.from}-${c.to} ${c.theme} (${c.clips} clips, ${c.nasa} NASA)`)
      .join(" | ")}`,
  );

  return {
    relPath,
    theme: resolved.primaryTheme,
    scrim: maxScrim,
    clipsUsed,
    chapters: chapterSummary,
  };
}
