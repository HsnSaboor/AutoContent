/**
 * Scenic video background resolver & ffmpeg stitcher for recitation clips.
 *
 * Reads the scenic catalog under `projects/mualim.app/catalog/scenic/`:
 *  - themes.json
 *  - quran-topics.json
 *  - clips.jsonl (or clips.jsonl.gz)
 *
 * Selects a deterministic, non-repeating sequence of clips matching the ayah
 * range's themes, downloads & verifies them into `public/cache/scenic/raw/`,
 * and stitches a crossfaded background reel at `public/cache/clips/<key>/bg-<aspect>.mp4`.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { gunzipSync } from "node:zlib";
import { CACHE, CATALOG, env } from "./quran";

const SCENIC_DIR = join(CATALOG, "scenic");
const RAW_CACHE_DIR = join(CACHE, "scenic/raw");

const DEFAULT_THEME = "cosmos-starry-night";
const DEFAULT_SCRIM = 0.5;
const SEGMENT_SEC = 8;
const FADE_SEC = 1.1;
const MAX_UNIQUE_CLIPS = 24;
const DOWNLOAD_TIMEOUT_MS = 30_000;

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

function loadClips(): ClipRecord[] | null {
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

  // Weight primary themes by number of overlapping ayahs so dominant theme wins.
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

  // Compute recommended scrim from themes.json (use max of matched primary themes
  // so brighter footage stays legible, defaulting to primaryTheme's scrim or 0.50).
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

function hashRank(seed: string, item: string): string {
  return createHash("sha256").update(`${seed}:${item}`).digest("hex");
}

function deterministicSort<T>(items: T[], seed: string, idOf: (item: T) => string): T[] {
  return [...items]
    .map((item) => ({ item, rank: hashRank(seed, idOf(item)) }))
    .sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0))
    .map((x) => x.item);
}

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
      writeFileSync(dest, buf);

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

function buildCandidates(
  clips: ClipRecord[],
  resolved: ResolvedThemes,
  aspect: "9x16" | "16x9",
  seed: string,
): ClipRecord[] {
  const primarySet = new Set([resolved.primaryTheme]);
  const themeSet = new Set(resolved.themes);

  const primaryNative: ClipRecord[] = [];
  const secondaryNative: ClipRecord[] = [];
  const primaryAlt: ClipRecord[] = [];
  const secondaryAlt: ClipRecord[] = [];
  const fallbackNative: ClipRecord[] = [];
  const fallbackAlt: ClipRecord[] = [];

  for (const clip of clips) {
    const hasPrimary = clip.themes.some((t) => primarySet.has(t));
    const hasAny = hasPrimary || clip.themes.some((t) => themeSet.has(t));
    const native = clip.orientation === aspect;

    if (hasPrimary && native) primaryNative.push(clip);
    else if (hasAny && native) secondaryNative.push(clip);
    else if (hasPrimary) primaryAlt.push(clip);
    else if (hasAny) secondaryAlt.push(clip);
    else if (native) fallbackNative.push(clip);
    else fallbackAlt.push(clip);
  }

  return [
    ...deterministicSort(primaryNative, `${seed}:pn`, (c) => c.id),
    ...deterministicSort(secondaryNative, `${seed}:sn`, (c) => c.id),
    ...deterministicSort(primaryAlt, `${seed}:pa`, (c) => c.id),
    ...deterministicSort(secondaryAlt, `${seed}:sa`, (c) => c.id),
    ...deterministicSort(fallbackNative, `${seed}:fn`, (c) => c.id),
    ...deterministicSort(fallbackAlt, `${seed}:fa`, (c) => c.id),
  ];
}

function stitchClips(
  segments: Array<{ file: string; segDuration: number }>,
  width: number,
  height: number,
  targetDurationSec: number,
  outPath: string,
): void {
  const vfNorm = `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},fps=30,settb=AVTB,format=yuv420p,setsar=1`;

  if (segments.length === 1) {
    const only = segments[0]!;
    const args = ["-y", "-v", "error"];
    if (only.segDuration < targetDurationSec) {
      args.push("-stream_loop", "-1");
    }
    args.push(
      "-i",
      only.file,
      "-t",
      targetDurationSec.toFixed(3),
      "-an",
      "-vf",
      vfNorm,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "23",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      outPath,
    );
    execFileSync("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
    return;
  }

  const inputs: string[] = [];
  const filters: string[] = [];
  let runningDuration = 0;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;
    inputs.push("-i", seg.file);
    filters.push(
      `[${i}:v]${vfNorm},trim=duration=${seg.segDuration.toFixed(3)},setpts=PTS-STARTPTS[v${i}]`,
    );
  }

  let prevLabel = "v0";
  runningDuration = segments[0]!.segDuration;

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

  const needsLoop = runningDuration + 0.25 < targetDurationSec;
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
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "23",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
  ];
  if (!needsLoop) {
    stitchArgs.push("-t", targetDurationSec.toFixed(3));
  }
  stitchArgs.push(stitchTarget);

  execFileSync("ffmpeg", stitchArgs, { stdio: ["ignore", "pipe", "pipe"] });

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
}): Promise<ScenicBackgroundResult | null> {
  const resolved = resolveThemesForRange(opts.surah, opts.from, opts.to);
  const clipDir = join(CACHE, "clips", opts.key);
  const outName = `bg-${opts.aspect}.mp4`;
  const outPath = join(clipDir, outName);
  const metaPath = join(clipDir, `bg-${opts.aspect}.meta.json`);
  const relPath = `cache/clips/${opts.key}/${outName}`;

  if (existsSync(outPath) && statSync(outPath).size > 10_000) {
    const existingDur = probeVideoDuration(outPath);
    if (existingDur && existingDur >= opts.durationSec - 0.5) {
      let clipsUsed: string[] = [];
      if (existsSync(metaPath)) {
        try {
          const saved = JSON.parse(readFileSync(metaPath, "utf8")) as { clipsUsed?: string[] };
          if (Array.isArray(saved.clipsUsed)) clipsUsed = saved.clipsUsed;
        } catch {
          // ignore
        }
      }
      return {
        relPath,
        theme: resolved.primaryTheme,
        scrim: resolved.scrim,
        clipsUsed,
      };
    }
  }

  const allClips = loadClips();
  if (!allClips || !allClips.length) {
    console.warn("[scenic] no scenic clips catalog found; falling back to black stage");
    return null;
  }

  const targetDurationSec = Math.max(2, opts.durationSec + 1);
  const effectiveStep = SEGMENT_SEC - FADE_SEC;
  const rawNeeded = Math.max(1, Math.ceil((targetDurationSec - FADE_SEC) / effectiveStep));
  const desiredCount = Math.min(MAX_UNIQUE_CLIPS, rawNeeded);

  const candidates = buildCandidates(allClips, resolved, opts.aspect, `${opts.key}:${opts.aspect}`);
  const selected: Array<{ clip: ClipRecord; file: string; segDuration: number }> = [];
  const maxAttempts = Math.min(candidates.length, Math.max(desiredCount * 4, 24));

  for (let i = 0; i < maxAttempts && selected.length < desiredCount; i++) {
    const candidate = candidates[i]!;
    const downloaded = await downloadRawClip(candidate);
    if (!downloaded) continue;

    // Pick a deterministic segment duration in [7, 9] seconds (clamped to clip duration).
    const hashByte = createHash("sha256")
      .update(`${opts.key}:dur:${candidate.id}`)
      .digest()[0]!;
    const targetSeg = 7 + (hashByte / 255) * 2;
    const segDuration = Math.min(targetSeg, Math.max(1.5, downloaded.duration - 0.1));
    selected.push({ clip: candidate, file: downloaded.file, segDuration });
  }

  if (!selected.length) {
    console.warn("[scenic] all candidate scenic clip downloads failed; falling back to black stage");
    return null;
  }

  mkdirSync(clipDir, { recursive: true });
  const width = opts.aspect === "9x16" ? 1080 : 1920;
  const height = opts.aspect === "9x16" ? 1920 : 1080;

  try {
    stitchClips(
      selected.map((s) => ({ file: s.file, segDuration: s.segDuration })),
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
  }

  const clipsUsed = selected.map((s) => s.clip.id);
  writeFileSync(
    metaPath,
    `${JSON.stringify({ theme: resolved.primaryTheme, scrim: resolved.scrim, clipsUsed }, null, 2)}\n`,
  );

  return {
    relPath,
    theme: resolved.primaryTheme,
    scrim: resolved.scrim,
    clipsUsed,
  };
}
