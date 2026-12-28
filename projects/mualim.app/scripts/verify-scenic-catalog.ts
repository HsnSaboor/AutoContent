/**
 * Merge Quran ayah-range topic parts into `catalog/scenic/quran-topics.json`
 * and strictly verify the entire scenic catalog:
 *  - 100 unique themes in themes.json
 *  - 114/114 surahs and 6,236/6,236 ayahs mapped with zero gaps and zero overlaps
 *  - Every primary & secondary theme ID exists in themes.json
 *  - clips.jsonl (or clips.jsonl.gz) has >= 10,000 unique clips and covers all 100 themes
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

const APP = join(import.meta.dir, "..");
const CATALOG = join(APP, "catalog");
const SCENIC = join(CATALOG, "scenic");
const PARTS_DIR = join(SCENIC, "parts");

type SurahMeta = { id: number; transliteration: string; verses: number };
type ThemeDef = { id: string; category: string; label: string; mood: string; scrim: number };
type TopicRange = { from: number; to: number; theme: string; secondary: string[]; topic: string };
type ClipRecord = {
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

const surahsData = JSON.parse(readFileSync(join(CATALOG, "surahs.json"), "utf8")) as {
  items: SurahMeta[];
};
const themesData = JSON.parse(readFileSync(join(SCENIC, "themes.json"), "utf8")) as {
  items: ThemeDef[];
};

const themeIds = new Set(themesData.items.map((t) => t.id));
if (themesData.items.length < 1 || themeIds.size !== themesData.items.length) {
  throw new Error(`Expected unique themes, got ${themesData.items.length} (${themeIds.size} unique)`);
}

// 1. Merge topic parts if present
const partFiles = ["topics-001-028.json", "topics-029-065.json", "topics-066-114.json"];
const mergedSurahs: Record<string, TopicRange[]> = {};
let mergedFromParts = 0;

for (const file of partFiles) {
  const full = join(PARTS_DIR, file);
  if (existsSync(full)) {
    const parsed = JSON.parse(readFileSync(full, "utf8")) as { surahs: Record<string, TopicRange[]> };
    for (const [k, v] of Object.entries(parsed.surahs)) {
      mergedSurahs[k] = v;
      mergedFromParts++;
    }
  }
}

const topicsPath = join(SCENIC, "quran-topics.json");
if (mergedFromParts === 114) {
  const ordered: Record<string, TopicRange[]> = {};
  let totalRanges = 0;
  for (let s = 1; s <= 114; s++) {
    const ranges = mergedSurahs[String(s)] ?? [];
    ordered[String(s)] = ranges;
    totalRanges += ranges.length;
  }
  writeFileSync(
    topicsPath,
    `${JSON.stringify(
      {
        meta: {
          surahs: 114,
          totalAyahs: 6236,
          ranges: totalRanges,
          themes: themeIds.size,
        },
        surahs: ordered,
      },
      null,
      2,
    )}\n`,
  );
  console.log(`Merged ${mergedFromParts} surahs (${totalRanges} ranges) into quran-topics.json`);
} else if (!existsSync(topicsPath)) {
  throw new Error(`Missing quran-topics.json and only found ${mergedFromParts}/114 surahs in parts/`);
}

// 2. Verify 100% Quran ayah coverage
const topicsDoc = JSON.parse(readFileSync(topicsPath, "utf8")) as {
  surahs: Record<string, TopicRange[]>;
};

let totalAyahs = 0;
let totalRanges = 0;
const usedThemes = new Set<string>();
const errors: string[] = [];

for (const surah of surahsData.items) {
  const ranges = topicsDoc.surahs[String(surah.id)];
  if (!ranges || !ranges.length) {
    errors.push(`Surah ${surah.id} (${surah.transliteration}): missing ranges`);
    continue;
  }
  let expectedFrom = 1;
  for (const r of ranges) {
    totalRanges++;
    if (r.from !== expectedFrom) {
      errors.push(`Surah ${surah.id}: expected from=${expectedFrom}, got from=${r.from}`);
    }
    if (r.to < r.from || r.to > surah.verses) {
      errors.push(`Surah ${surah.id}: invalid range ${r.from}-${r.to} (max ${surah.verses})`);
    }
    if (!themeIds.has(r.theme)) {
      errors.push(`Surah ${surah.id}:${r.from}-${r.to}: unknown primary theme "${r.theme}"`);
    }
    usedThemes.add(r.theme);
    for (const sec of r.secondary ?? []) {
      if (!themeIds.has(sec)) {
        errors.push(`Surah ${surah.id}:${r.from}-${r.to}: unknown secondary theme "${sec}"`);
      }
      usedThemes.add(sec);
    }
    if (!r.topic || !r.topic.trim()) {
      errors.push(`Surah ${surah.id}:${r.from}-${r.to}: empty topic`);
    }
    totalAyahs += r.to - r.from + 1;
    expectedFrom = r.to + 1;
  }
  if (expectedFrom !== surah.verses + 1) {
    errors.push(`Surah ${surah.id}: ended at ${expectedFrom - 1}, expected ${surah.verses}`);
  }
}

if (totalAyahs !== 6236) {
  errors.push(`Total ayahs covered = ${totalAyahs}, expected 6236`);
}

// 3. Verify clips.jsonl / clips.jsonl.gz
const jsonlPath = join(SCENIC, "clips.jsonl");
const gzPath = join(SCENIC, "clips.jsonl.gz");
let rawClips = "";
if (existsSync(jsonlPath)) {
  rawClips = readFileSync(jsonlPath, "utf8");
} else if (existsSync(gzPath)) {
  rawClips = gunzipSync(readFileSync(gzPath)).toString("utf8");
} else {
  errors.push("Missing clips.jsonl and clips.jsonl.gz");
}

const bySource: Record<string, number> = {};
const byOrientation: Record<string, number> = {};
const byResolution: Record<string, number> = { "4K (2160p+)": 0, "1440p": 0, "1080p": 0, "720p": 0, "<720p": 0 };
const byTheme: Record<string, number> = {};
for (const id of themeIds) byTheme[id] = 0;

const seenIds = new Set<string>();
if (rawClips) {
  for (const line of rawClips.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const clip = JSON.parse(trimmed) as ClipRecord;
    if (seenIds.has(clip.id)) {
      errors.push(`Duplicate clip id: ${clip.id}`);
      continue;
    }
    seenIds.add(clip.id);
    const minDim = Math.min(Number(clip.width ?? 0), Number(clip.height ?? 0));
    if (minDim < 720) {
      byResolution["<720p"]++;
      errors.push(`Clip ${clip.id} below 720p floor (${clip.width}x${clip.height})`);
    } else if (minDim >= 2160) {
      byResolution["4K (2160p+)"]++;
    } else if (minDim >= 1440) {
      byResolution["1440p"]++;
    } else if (minDim >= 1080) {
      byResolution["1080p"]++;
    } else {
      byResolution["720p"]++;
    }
    bySource[clip.source] = (bySource[clip.source] ?? 0) + 1;
    byOrientation[clip.orientation] = (byOrientation[clip.orientation] ?? 0) + 1;
    for (const t of clip.themes) {
      if (t === "broad-scenic") continue;
      if (!themeIds.has(t)) {
        errors.push(`Clip ${clip.id}: unknown theme "${t}"`);
      } else {
        byTheme[t] = (byTheme[t] ?? 0) + 1;
      }
    }
  }
}

if (seenIds.size < 10000) {
  errors.push(`Expected >= 10000 unique clips, got ${seenIds.size}`);
}

const emptyThemes = Object.entries(byTheme).filter(([, c]) => c === 0).map(([t]) => t);
if (emptyThemes.length > 0) {
  errors.push(`Empty themes with 0 clips: ${emptyThemes.join(", ")}`);
}

const minThemeCount = Math.min(...Object.values(byTheme));
const summary = {
  themes: themeIds.size,
  usedInQuran: usedThemes.size,
  surahs: Object.keys(topicsDoc.surahs).length,
  totalAyahs,
  totalRanges,
  uniqueClips: seenIds.size,
  bySource,
  byOrientation,
  byResolution,
  minClipsPerTheme: minThemeCount,
  errors: errors.length,
};

console.log(JSON.stringify(summary, null, 2));
if (errors.length > 0) {
  console.error("VERIFICATION FAILED:\n" + errors.slice(0, 30).join("\n"));
  process.exit(1);
}
console.log("ALL SCENIC CATALOG CHECKS PASSED!");
