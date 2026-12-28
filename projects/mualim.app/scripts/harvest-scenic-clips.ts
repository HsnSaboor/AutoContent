/**
 * S-tier Scenic Video Metadata Harvester for AutoContent (Mualim.app)
 *
 * Dynamically reads all themes from `projects/mualim.app/catalog/scenic/themes.json`
 * (no hardcoded theme count) and harvests deduplicated HD/4K scenic video clip metadata from:
 *   - Tier 1: Pixabay Video API (narrow per-theme queries + broad category-wide sweeps +
 *             broad scenic & vertical/portrait keyword sweeps across popular/latest pages 1-3)
 *   - Tier 2: NASA Image & Video Library, Wikimedia Commons API, Internet Archive API
 *
 * Outputs:
 *   - projects/mualim.app/catalog/scenic/clips.jsonl
 *   - projects/mualim.app/catalog/scenic/manifest.json
 *
 * Usage:
 *   bun projects/mualim.app/scripts/harvest-scenic-clips.ts [--target=12000] [--min-per-theme=20] [--fresh]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const APP_DIR = join(import.meta.dir, "..");
const SCENIC_DIR = join(APP_DIR, "catalog", "scenic");
const THEMES_PATH = join(SCENIC_DIR, "themes.json");
const CLIPS_PATH = join(SCENIC_DIR, "clips.jsonl");
const MANIFEST_PATH = join(SCENIC_DIR, "manifest.json");
const ENV_PATH = join(APP_DIR, "recitations", "remotion", ".env");
const CHECKPOINT_PATH = join(tmpdir(), "mualim-scenic-harvest-checkpoint.json");

const USER_AGENT = "MualimAutoContent/1.0 (https://mualim.app; contact@mualim.app)";
const BROAD_FALLBACK_THEME = "broad-scenic";
const DEFAULT_TARGET_CLIPS = 12_000;
const DEFAULT_MIN_PER_THEME = 20;
const MAX_FILE_SIZE_WIKI = 250 * 1024 * 1024;
const MAX_FILE_SIZE_ARCHIVE = 250 * 1024 * 1024;
const MAX_FILE_SIZE_NASA = 150 * 1024 * 1024;

type Source = "pixabay" | "nasa" | "wikimedia" | "archive";
type License = "pixabay" | "public-domain" | "cc0" | "cc-by";
type Orientation = "16x9" | "9x16";
type PixabayOrder = "popular" | "latest";

type ThemeDef = {
  id: string;
  category: string;
  label: string;
  mood: string;
  scrim: number;
  pixabay?: string[];
  nasa?: string[];
  wikimedia?: string[];
  archive?: string[];
};

type ClipRecord = {
  id: string;
  source: Source;
  sourceId: string;
  themes: string[];
  url: string;
  width: number;
  height: number;
  orientation: Orientation;
  duration: number;
  license: License;
  author: string;
  tags: string[];
};

type Checkpoint = {
  doneKeys: string[];
};

type CliOptions = {
  target: number;
  minPerTheme: number;
  fresh: boolean;
};

const PIXABAY_BROAD_CATEGORIES = [
  "nature",
  "backgrounds",
  "places",
  "religion",
  "animals",
  "science",
  "travel",
  "feelings",
] as const;

const PIXABAY_BROAD_KEYWORDS = [
  "vertical nature",
  "vertical ocean",
  "vertical sky",
  "vertical forest",
  "nature",
  "ocean",
  "sky",
  "clouds",
  "sunset",
  "sunrise",
  "forest",
  "mountains",
  "desert",
  "rain",
  "stars",
  "waterfall",
  "river",
  "mosque",
  "flowers",
  "birds",
] as const;

const PIXABAY_ORDERS: readonly PixabayOrder[] = ["popular", "latest"];

const CATEGORY_FALLBACKS: Record<string, string[]> = {
  cosmos: ["night sky stars", "space galaxy", "sunrise clouds", "sunset sky"],
  water: ["ocean waves", "river nature", "waterfall forest", "calm lake"],
  earth: ["mountain landscape", "forest trees", "valley nature", "green hills"],
  desert: ["desert sand dunes", "sahara desert", "canyon rocks", "arid landscape"],
  weather: ["clouds sky", "rain nature", "storm clouds", "morning fog"],
  flora: ["flowers garden", "green leaves", "trees nature", "wheat field"],
  wildlife: ["birds flying", "wildlife nature", "horse running", "ocean fish"],
  light: ["sunlight forest", "candle fire", "golden light", "lantern night"],
  sacred: ["mosque architecture", "islamic architecture", "arabesque dome", "minaret sunset"],
  journey: ["forest path", "road sunrise", "ocean boat", "mountain summit"],
};

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "into",
  "over",
  "under",
  "near",
  "view",
  "aerial",
  "timelapse",
  "time",
  "lapse",
  "vertical",
  "slow",
  "motion",
  "video",
  "clip",
  "footage",
  "beautiful",
  "scenic",
  "landscape",
  "background",
  "wallpaper",
  "hd",
  "4k",
]);

function parseCliArgs(argv: string[]): CliOptions {
  let target = DEFAULT_TARGET_CLIPS;
  let minPerTheme = DEFAULT_MIN_PER_THEME;
  let fresh = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--fresh") {
      fresh = true;
    } else if (arg.startsWith("--target=")) {
      const val = Number(arg.slice("--target=".length));
      if (Number.isFinite(val) && val > 0) target = Math.floor(val);
    } else if (arg === "--target" && argv[i + 1]) {
      const val = Number(argv[++i]);
      if (Number.isFinite(val) && val > 0) target = Math.floor(val);
    } else if (arg.startsWith("--min-per-theme=")) {
      const val = Number(arg.slice("--min-per-theme=".length));
      if (Number.isFinite(val) && val >= 0) minPerTheme = Math.floor(val);
    } else if (arg === "--min-per-theme" && argv[i + 1]) {
      const val = Number(argv[++i]);
      if (Number.isFinite(val) && val >= 0) minPerTheme = Math.floor(val);
    }
  }

  return { target, minPerTheme, fresh };
}

function loadPixabayKey(): string {
  if (process.env.PIXABAY_API_KEY?.trim()) {
    return process.env.PIXABAY_API_KEY.trim();
  }
  if (existsSync(ENV_PATH)) {
    const content = readFileSync(ENV_PATH, "utf8");
    const match = content.match(/^PIXABAY_API_KEY\s*=\s*(.+)$/m);
    if (match?.[1]) {
      return match[1].trim().replace(/^["']|["']$/g, "");
    }
  }
  throw new Error("PIXABAY_API_KEY not found in environment or recitations/remotion/.env");
}

function redactSecret(msg: string, secret: string): string {
  if (!secret) return msg;
  return msg.split(secret).join("[REDACTED]");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 15_000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function normalizeTags(raw: string[] | string | undefined): string[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw.split(/[,;#]+/)
      : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const clean = item.trim().toLowerCase();
    if (clean && clean.length <= 40 && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
      if (out.length >= 12) break;
    }
  }
  return out;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
}

function stripHtml(input: string): string {
  return input.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function parseDuration(val: unknown): number {
  if (typeof val === "number" && Number.isFinite(val)) return Math.round(val);
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (/^\d+(\.\d+)?$/.test(trimmed)) return Math.round(Number(trimmed));
    const parts = trimmed.split(":").map(Number);
    if (parts.every((n) => Number.isFinite(n))) {
      if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
      if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1]);
    }
  }
  return 0;
}

/**
 * Dynamically indexes all themes from themes.json so broad-query clips can be
 * auto-tagged with all matching themes via keyword/phrase overlap (or "broad-scenic").
 */
class ThemeMatcher {
  private readonly entries: Array<{
    id: string;
    phrases: string[];
    tokens: Set<string>;
    category: string;
  }>;

  constructor(themes: ThemeDef[]) {
    this.entries = themes.map((t) => {
      const phrases: string[] = [];
      const tokens = new Set<string>();

      const addText = (s: string) => {
        const lower = s.trim().toLowerCase();
        if (lower.length >= 4) phrases.push(lower);
        for (const tok of tokenize(lower)) {
          tokens.add(tok);
          // Basic singular stem for plural tags (e.g. stars -> star, clouds -> cloud)
          if (tok.endsWith("s") && tok.length > 4) tokens.add(tok.slice(0, -1));
        }
      };

      addText(t.label);
      addText(t.id.replace(/-/g, " "));
      for (const q of t.pixabay ?? []) addText(q);
      for (const q of t.nasa ?? []) addText(q);
      for (const q of t.wikimedia ?? []) addText(q);
      for (const q of t.archive ?? []) addText(q);

      return { id: t.id, phrases, tokens, category: t.category.toLowerCase() };
    });
  }

  match(tags: string[], queryHint = ""): string[] {
    const combinedText = `${tags.join(" ")} ${queryHint}`.toLowerCase();
    const clipTokens = new Set<string>();
    for (const tok of tokenize(combinedText)) {
      clipTokens.add(tok);
      if (tok.endsWith("s") && tok.length > 4) clipTokens.add(tok.slice(0, -1));
    }

    const scored: Array<{ id: string; score: number }> = [];
    for (const entry of this.entries) {
      let score = 0;
      for (const phrase of entry.phrases) {
        if (phrase.includes(" ") && combinedText.includes(phrase)) {
          score += 3;
        }
      }
      let tokenHits = 0;
      for (const tok of clipTokens) {
        if (entry.tokens.has(tok)) tokenHits++;
      }
      score += tokenHits;

      if (score >= 2) {
        scored.push({ id: entry.id, score });
      }
    }

    if (scored.length === 0) {
      return [BROAD_FALLBACK_THEME];
    }

    scored.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
    const topScore = scored[0].score;
    const minKeep = Math.max(2, topScore - 1);
    return scored
      .filter((s) => s.score >= minKeep)
      .slice(0, 5)
      .map((s) => s.id);
  }
}

class ClipStore {
  readonly map = new Map<string, ClipRecord>();
  private readonly themeIds: Set<string>;
  private readonly allowedThemes: Set<string>;

  constructor(themeIds: Set<string>) {
    this.themeIds = themeIds;
    this.allowedThemes = new Set([...themeIds, BROAD_FALLBACK_THEME]);
  }

  loadExisting(path: string): number {
    if (!existsSync(path)) return 0;
    const raw = readFileSync(path, "utf8");
    let count = 0;
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const rec = JSON.parse(trimmed) as ClipRecord;
        if (rec.id && rec.url) {
          this.upsert(rec);
          count++;
        }
      } catch {
        // ignore malformed line
      }
    }
    return count;
  }

  upsert(clip: ClipRecord): boolean {
    const filteredThemes = clip.themes.filter((t) => this.allowedThemes.has(t));
    if (filteredThemes.length === 0) return false;

    const existing = this.map.get(clip.id);
    if (existing) {
      const themeSet = new Set(existing.themes);
      for (const t of filteredThemes) themeSet.add(t);
      // If a clip now has concrete narrow themes, drop the generic fallback label
      if (themeSet.size > 1 && themeSet.has(BROAD_FALLBACK_THEME)) {
        themeSet.delete(BROAD_FALLBACK_THEME);
      }
      existing.themes = Array.from(themeSet).sort();

      if (clip.tags.length > 0 && existing.tags.length < 12) {
        const tagSet = new Set(existing.tags);
        for (const tag of clip.tags) {
          tagSet.add(tag);
          if (tagSet.size >= 12) break;
        }
        existing.tags = Array.from(tagSet);
      }
      return false;
    }

    this.map.set(clip.id, {
      ...clip,
      themes: Array.from(new Set(filteredThemes)).sort(),
    });
    return true;
  }

  themeCounts(includeBroadFallback = false): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const id of this.themeIds) counts[id] = 0;
    if (includeBroadFallback) counts[BROAD_FALLBACK_THEME] = 0;

    for (const clip of this.map.values()) {
      for (const t of clip.themes) {
        if (t === BROAD_FALLBACK_THEME && !includeBroadFallback) continue;
        counts[t] = (counts[t] ?? 0) + 1;
      }
    }
    return counts;
  }

  flush(clipsPath: string, manifestPath: string): void {
    mkdirSync(dirname(clipsPath), { recursive: true });
    const sorted = Array.from(this.map.values()).sort((a, b) => a.id.localeCompare(b.id));
    const lines = sorted.map((c) => JSON.stringify(c)).join("\n") + (sorted.length ? "\n" : "");
    writeFileSync(clipsPath, lines, "utf8");

    const bySource: Record<string, number> = {};
    const byOrientation: Record<string, number> = {};
    const byThemeAll = this.themeCounts(true);
    const byThemeCatalog = this.themeCounts(false);

    if (byThemeAll[BROAD_FALLBACK_THEME] === 0) {
      delete byThemeAll[BROAD_FALLBACK_THEME];
    }

    for (const c of sorted) {
      bySource[c.source] = (bySource[c.source] ?? 0) + 1;
      byOrientation[c.orientation] = (byOrientation[c.orientation] ?? 0) + 1;
    }

    const catalogVals = Object.values(byThemeCatalog);
    const manifest = {
      totalClips: sorted.length,
      themeCount: this.themeIds.size,
      bySource,
      byOrientation,
      minClipsPerTheme: catalogVals.length ? Math.min(...catalogVals) : 0,
      maxClipsPerTheme: catalogVals.length ? Math.max(...catalogVals) : 0,
      byTheme: byThemeAll,
      generatedAt: new Date().toISOString(),
    };
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  }
}

class PixabayHarvester {
  private readonly apiKey: string;
  private lastRequestAt = 0;
  private remaining = 100;
  private resetSec = 60;
  private requestsMade = 0;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  private async waitRateLimit(): Promise<void> {
    if (this.remaining <= 5) {
      const waitMs = Math.max(2000, (this.resetSec + 2) * 1000);
      console.log(
        `[pixabay] Rate limit low (remaining=${this.remaining}), sleeping ${Math.round(waitMs / 1000)}s...`,
      );
      await sleep(waitMs);
      this.remaining = 100;
    }
    const minIntervalMs = 760; // ~78 req/min steady pace
    const elapsed = Date.now() - this.lastRequestAt;
    if (elapsed < minIntervalMs) {
      await sleep(minIntervalMs - elapsed);
    }
    this.lastRequestAt = Date.now();
  }

  async search(params: {
    query?: string;
    category?: string;
    page: number;
    order?: PixabayOrder;
    videoType?: "film" | "all";
  }): Promise<{ totalHits: number; hits: any[] }> {
    const qs = new URLSearchParams({
      key: this.apiKey,
      video_type: params.videoType ?? "film",
      safesearch: "true",
      per_page: "200",
      page: String(params.page),
      order: params.order ?? "popular",
    });
    if (params.query) qs.set("q", params.query);
    if (params.category) qs.set("category", params.category);

    const url = `https://pixabay.com/api/videos/?${qs.toString()}`;
    const label = params.query
      ? `q="${params.query}"`
      : `cat="${params.category ?? "all"}"`;

    for (let attempt = 1; attempt <= 4; attempt++) {
      await this.waitRateLimit();
      this.requestsMade++;
      try {
        const res = await fetchWithTimeout(url, { headers: { "User-Agent": USER_AGENT } }, 20_000);
        const remHeader = res.headers.get("x-ratelimit-remaining");
        const resetHeader = res.headers.get("x-ratelimit-reset");
        if (remHeader !== null) this.remaining = Number(remHeader);
        if (resetHeader !== null) this.resetSec = Number(resetHeader);

        if (res.status === 429) {
          const retryAfter = Number(res.headers.get("retry-after") || this.resetSec || 20);
          const backoffMs = Math.max(10_000, (retryAfter + 3) * 1000 * attempt);
          console.warn(`[pixabay] 429 on ${label} p${params.page}, backing off ${Math.round(backoffMs / 1000)}s`);
          await sleep(backoffMs);
          continue;
        }
        if (res.status === 400) {
          return { totalHits: 0, hits: [] };
        }
        if (!res.ok) {
          console.warn(`[pixabay] HTTP ${res.status} on ${label} p${params.page}`);
          await sleep(2000 * attempt);
          continue;
        }
        const data = (await res.json()) as { totalHits?: number; hits?: any[] };
        return { totalHits: data.totalHits ?? 0, hits: data.hits ?? [] };
      } catch (err) {
        const msg = redactSecret(String(err), this.apiKey);
        console.warn(`[pixabay] Error on ${label} p${params.page} (attempt ${attempt}): ${msg}`);
        await sleep(2000 * attempt);
      }
    }
    return { totalHits: 0, hits: [] };
  }

  ingestHits(
    hits: any[],
    resolveThemes: (tags: string[]) => string[],
    store: ClipStore,
  ): number {
    let added = 0;
    for (const hit of hits) {
      const duration = Math.round(Number(hit.duration ?? 0));
      if (duration < 4) continue;

      const large = hit.videos?.large;
      const medium = hit.videos?.medium;

      const isHD = (v: any) => {
        const w = Number(v?.width ?? 0);
        const h = Number(v?.height ?? 0);
        return Boolean(v?.url) && Math.min(w, h) >= 720 && Math.max(w, h) >= 1280;
      };

      const chosen = isHD(large) ? large : isHD(medium) ? medium : null;
      if (!chosen) continue;

      const width = Number(chosen.width);
      const height = Number(chosen.height);
      const orientation: Orientation = height > width ? "9x16" : "16x9";
      const sourceId = String(hit.id);
      const tags = normalizeTags(hit.tags);
      const themes = resolveThemes(tags);

      const isNew = store.upsert({
        id: `pixabay:${sourceId}`,
        source: "pixabay",
        sourceId,
        themes,
        url: String(chosen.url),
        width,
        height,
        orientation,
        duration,
        license: "pixabay",
        author: String(hit.user || "Pixabay Creator"),
        tags,
      });
      if (isNew) added++;
    }
    return added;
  }

  get totalRequests(): number {
    return this.requestsMade;
  }
}

async function mapConcurrent<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, idx: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIdx = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const idx = nextIdx++;
      if (idx >= items.length) break;
      results[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return results;
}

async function harvestNasa(
  themes: ThemeDef[],
  store: ClipStore,
  doneKeys: Set<string>,
  saveCheckpoint: () => void,
): Promise<void> {
  const tasks: Array<{ themeId: string; query: string }> = [];
  for (const t of themes) {
    for (const q of t.nasa ?? []) {
      tasks.push({ themeId: t.id, query: q });
    }
  }
  console.log(`[nasa] Starting ${tasks.length} narrow queries...`);
  let totalAdded = 0;

  for (const { themeId, query } of tasks) {
    const key = `nasa:${themeId}:${query}`;
    if (doneKeys.has(key)) continue;

    try {
      const searchUrl = `https://images-api.nasa.gov/search?media_type=video&q=${encodeURIComponent(query)}&page_size=50`;
      const res = await fetchWithTimeout(searchUrl, { headers: { "User-Agent": USER_AGENT } }, 15_000);
      if (!res.ok) {
        console.warn(`[nasa] HTTP ${res.status} for "${query}"`);
        continue;
      }
      const json = (await res.json()) as { collection?: { items?: any[] } };
      const items = (json.collection?.items ?? []).slice(0, 20);

      await mapConcurrent(items, 6, async (item) => {
        const meta = item.data?.[0];
        const nasaId = meta?.nasa_id;
        const href = item.href;
        if (!nasaId || !href) return;

        const clipId = `nasa:${nasaId}`;
        const existing = store.map.get(clipId);
        if (existing) {
          store.upsert({ ...existing, themes: [themeId] });
          return;
        }

        try {
          const cRes = await fetchWithTimeout(
            String(href).replace(/^http:/, "https:"),
            { headers: { "User-Agent": USER_AGENT } },
            10_000,
          );
          if (!cRes.ok) return;
          const assets = (await cRes.json()) as string[];
          if (!Array.isArray(assets)) return;

          const mp4s = assets.filter((u) => typeof u === "string" && /\.mp4$/i.test(u));
          if (mp4s.length === 0) return;

          const pick =
            mp4s.find((u) => /~medium\.mp4$/i.test(u)) ||
            mp4s.find((u) => /~large\.mp4$/i.test(u)) ||
            mp4s.find((u) => /~orig\.mp4$/i.test(u)) ||
            mp4s[0];

          const videoUrl = pick.replace(/^http:\/\//i, "https://");

          if (/~orig\.mp4$/i.test(videoUrl)) {
            try {
              const head = await fetchWithTimeout(
                videoUrl,
                { method: "HEAD", headers: { "User-Agent": USER_AGENT } },
                6000,
              );
              const len = Number(head.headers.get("content-length") || 0);
              if (len > MAX_FILE_SIZE_NASA) return;
            } catch {
              // ignore head failure
            }
          }

          const isLarge = /~(large|orig)\.mp4$/i.test(videoUrl);
          const isNew = store.upsert({
            id: clipId,
            source: "nasa",
            sourceId: String(nasaId),
            themes: [themeId],
            url: videoUrl,
            width: isLarge ? 1920 : 1280,
            height: isLarge ? 1080 : 720,
            orientation: "16x9",
            duration: 20,
            license: "public-domain",
            author: String(meta.center || meta.secondary_creator || "NASA"),
            tags: normalizeTags(meta.keywords || meta.title),
          });
          if (isNew) totalAdded++;
        } catch {
          // skip individual item errors
        }
      });

      doneKeys.add(key);
      saveCheckpoint();
    } catch (err) {
      console.warn(`[nasa] Error on "${query}": ${String(err).split("\n")[0]}`);
    }
  }
  console.log(`[nasa] Done. Added ${totalAdded} unique clips.`);
}

function classifyWikimediaLicense(rawLicense: string): License | null {
  const lic = rawLicense.trim().toLowerCase();
  if (!lic) return null;
  if (lic.includes("nc") || lic.includes("nd") || lic.includes("sa") || lic.includes("copyright")) {
    return null;
  }
  if (lic.includes("cc0") || lic.includes("cc-zero")) return "cc0";
  if (lic.includes("public domain") || /^pd\b/.test(lic)) return "public-domain";
  if (/^cc[- ]by(\s|\d|$)/.test(lic)) return "cc-by";
  return null;
}

async function harvestWikimedia(
  themes: ThemeDef[],
  store: ClipStore,
  doneKeys: Set<string>,
  saveCheckpoint: () => void,
): Promise<void> {
  const tasks: Array<{ themeId: string; query: string }> = [];
  for (const t of themes) {
    for (const q of t.wikimedia ?? []) {
      tasks.push({ themeId: t.id, query: q });
    }
  }
  console.log(`[wikimedia] Starting ${tasks.length} narrow queries...`);
  let totalAdded = 0;
  let consecutiveFailures = 0;

  for (const { themeId, query } of tasks) {
    const key = `wikimedia:${themeId}:${query}`;
    if (doneKeys.has(key)) continue;

    if (consecutiveFailures >= 5) {
      console.warn(
        `[wikimedia] Aborting remaining queries after ${consecutiveFailures} consecutive network/DNS failures.`,
      );
      break;
    }

    try {
      const apiUrl =
        "https://commons.wikimedia.org/w/api.php?action=query&format=json" +
        "&generator=search&gsrnamespace=6" +
        `&gsrsearch=${encodeURIComponent(`${query} filetype:video`)}` +
        "&gsrlimit=25&prop=imageinfo&iiprop=url|size|mime|extmetadata";

      const res = await fetchWithTimeout(apiUrl, { headers: { "User-Agent": USER_AGENT } }, 12_000);
      if (!res.ok) {
        consecutiveFailures++;
        await sleep(1500);
        continue;
      }
      consecutiveFailures = 0;
      const json = (await res.json()) as { query?: { pages?: Record<string, any> } };
      const pages = Object.values(json.query?.pages ?? {});

      for (const page of pages) {
        const info = page.imageinfo?.[0];
        if (!info?.url) continue;
        const mime = String(info.mime || "").toLowerCase();
        const url = String(info.url);
        if (!mime.includes("webm") && !mime.includes("mp4") && !/\.(webm|mp4)$/i.test(url)) {
          continue;
        }
        const width = Number(info.width ?? 0);
        const height = Number(info.height ?? 0);
        const size = Number(info.size ?? 0);
        const duration = Math.round(Number(info.duration ?? 10));
        if (Math.min(width, height) < 720 || Math.max(width, height) < 1280) continue;
        if (size > MAX_FILE_SIZE_WIKI) continue;
        if (duration < 4) continue;

        const ext = info.extmetadata ?? {};
        const licRaw = String(ext.LicenseShortName?.value || ext.License?.value || "");
        const license = classifyWikimediaLicense(licRaw);
        if (!license) continue;

        const fileName = String(page.title || "").replace(/^File:/i, "").replace(/\s+/g, "_");
        if (!fileName) continue;

        const author = stripHtml(String(ext.Artist?.value || "Wikimedia Commons")) || "Wikimedia Commons";
        const isNew = store.upsert({
          id: `wikimedia:${fileName}`,
          source: "wikimedia",
          sourceId: fileName,
          themes: [themeId],
          url,
          width,
          height,
          orientation: height > width ? "9x16" : "16x9",
          duration,
          license,
          author: author.slice(0, 80),
          tags: normalizeTags(query.split(/\s+/)),
        });
        if (isNew) totalAdded++;
      }

      doneKeys.add(key);
      saveCheckpoint();
      await sleep(300);
    } catch (err) {
      consecutiveFailures++;
      console.warn(`[wikimedia] Network error on "${query}": ${String(err).split("\n")[0]}`);
      await sleep(1000);
    }
  }
  console.log(`[wikimedia] Done. Added ${totalAdded} unique clips.`);
}

async function harvestArchive(
  themes: ThemeDef[],
  store: ClipStore,
  doneKeys: Set<string>,
  saveCheckpoint: () => void,
): Promise<void> {
  const tasks: Array<{ themeId: string; query: string }> = [];
  for (const t of themes) {
    for (const q of t.archive ?? []) {
      tasks.push({ themeId: t.id, query: q });
    }
  }
  console.log(`[archive] Starting ${tasks.length} narrow queries...`);
  let totalAdded = 0;

  await mapConcurrent(tasks, 4, async ({ themeId, query }) => {
    const key = `archive:${themeId}:${query}`;
    if (doneKeys.has(key)) return;

    try {
      const qExpr = `(${query}) AND mediatype:movies AND (licenseurl:*publicdomain* OR licenseurl:*cc0*)`;
      const url =
        `https://archive.org/advancedsearch.php?q=${encodeURIComponent(qExpr)}` +
        "&fl[]=identifier,title,licenseurl,creator&rows=25&output=json";

      const res = await fetchWithTimeout(url, { headers: { "User-Agent": USER_AGENT } }, 15_000);
      if (!res.ok) return;
      const json = (await res.json()) as { response?: { docs?: any[] } };
      const docs = (json.response?.docs ?? []).slice(0, 8);

      for (const doc of docs) {
        const identifier = String(doc.identifier || "").trim();
        if (!identifier) continue;

        const clipId = `archive:${identifier}`;
        const existing = store.map.get(clipId);
        if (existing) {
          store.upsert({ ...existing, themes: [themeId] });
          continue;
        }

        try {
          const metaRes = await fetchWithTimeout(
            `https://archive.org/metadata/${encodeURIComponent(identifier)}/files`,
            { headers: { "User-Agent": USER_AGENT } },
            10_000,
          );
          if (!metaRes.ok) continue;
          const metaJson = (await metaRes.json()) as { result?: any[] };
          const files = metaJson.result ?? [];

          const mp4Candidates = files.filter((f) => {
            const name = String(f.name || "");
            if (!/\.mp4$/i.test(name)) return false;
            if (/_512kb\.mp4$/i.test(name)) return false;
            const size = Number(f.size || 0);
            if (size <= 200_000 || size > MAX_FILE_SIZE_ARCHIVE) return false;
            return true;
          });
          if (mp4Candidates.length === 0) continue;

          mp4Candidates.sort((a, b) => {
            const aDim = Math.max(Number(a.width || 0), Number(a.height || 0));
            const bDim = Math.max(Number(b.width || 0), Number(b.height || 0));
            return bDim - aDim;
          });

          const chosen = mp4Candidates[0];
          const width = Number(chosen.width || 1280);
          const height = Number(chosen.height || 720);
          if (Math.min(width, height) < 720 || Math.max(width, height) < 1280) continue;

          const duration = parseDuration(chosen.length) || 20;
          if (duration < 4) continue;

          const licUrl = String(doc.licenseurl || "").toLowerCase();
          const license: License = licUrl.includes("zero") ? "cc0" : "public-domain";
          const author = Array.isArray(doc.creator)
            ? String(doc.creator[0] || "Internet Archive")
            : String(doc.creator || "Internet Archive");

          const encodedPath = String(chosen.name)
            .split("/")
            .map(encodeURIComponent)
            .join("/");

          const isNew = store.upsert({
            id: clipId,
            source: "archive",
            sourceId: identifier,
            themes: [themeId],
            url: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodedPath}`,
            width,
            height,
            orientation: height > width ? "9x16" : "16x9",
            duration,
            license,
            author: author.slice(0, 80),
            tags: normalizeTags(query.split(/\s+/)),
          });
          if (isNew) totalAdded++;
        } catch {
          // skip individual item errors
        }
      }

      doneKeys.add(key);
    } catch (err) {
      console.warn(`[archive] Error on "${query}": ${String(err).split("\n")[0]}`);
    }
  });

  saveCheckpoint();
  console.log(`[archive] Done. Added ${totalAdded} unique clips.`);
}

async function harvestPixabayNarrow(
  themes: ThemeDef[],
  pixabay: PixabayHarvester,
  store: ClipStore,
  doneKeys: Set<string>,
  saveCheckpoint: () => void,
): Promise<Array<{ themeId: string; query: string }>> {
  const page2Candidates: Array<{ themeId: string; query: string }> = [];
  console.log(`[pixabay:narrow] Starting narrow queries for ${themes.length} themes...`);

  for (let i = 0; i < themes.length; i++) {
    const theme = themes[i];
    for (const query of theme.pixabay ?? []) {
      const key = `pixabay:narrow:${theme.id}:${query}:p1`;
      if (doneKeys.has(key)) continue;
      const { totalHits, hits } = await pixabay.search({ query, page: 1, order: "popular", videoType: "film" });
      pixabay.ingestHits(hits, () => [theme.id], store);
      doneKeys.add(key);
      if (totalHits > 200 && hits.length >= 150) {
        page2Candidates.push({ themeId: theme.id, query });
      }
    }
    if ((i + 1) % 10 === 0 || i === themes.length - 1) {
      saveCheckpoint();
      store.flush(CLIPS_PATH, MANIFEST_PATH);
      console.log(
        `[pixabay:narrow] ${i + 1}/${themes.length} themes | ${store.map.size} unique clips | ${pixabay.totalRequests} reqs`,
      );
    }
  }
  return page2Candidates;
}

async function harvestPixabayBroad(
  pixabay: PixabayHarvester,
  matcher: ThemeMatcher,
  store: ClipStore,
  doneKeys: Set<string>,
  saveCheckpoint: () => void,
  targetClips: number,
): Promise<void> {
  // 1. Broad category-wide sweeps (order=popular & order=latest, pages 1-3)
  console.log(
    `[pixabay:broad] Running ${PIXABAY_BROAD_CATEGORIES.length} category-wide sweeps (popular/latest, pages 1-3)...`,
  );
  for (const category of PIXABAY_BROAD_CATEGORIES) {
    for (const order of PIXABAY_ORDERS) {
      for (const page of [1, 2, 3]) {
        const key = `pixabay:broad-cat:${category}:${order}:p${page}`;
        if (doneKeys.has(key)) continue;
        const { hits } = await pixabay.search({ category, page, order, videoType: "film" });
        pixabay.ingestHits(hits, (tags) => matcher.match(tags, category), store);
        doneKeys.add(key);
        if (hits.length < 150) break;
      }
    }
    saveCheckpoint();
    store.flush(CLIPS_PATH, MANIFEST_PATH);
    console.log(`[pixabay:broad-cat] "${category}" done | ${store.map.size} unique clips`);
  }

  // 2. Broad scenic & vertical/portrait keyword sweeps (order=popular & order=latest, pages 1-3)
  console.log(
    `[pixabay:broad] Running ${PIXABAY_BROAD_KEYWORDS.length} broad keyword sweeps (popular/latest, pages 1-3)...`,
  );
  let kwIdx = 0;
  for (const keyword of PIXABAY_BROAD_KEYWORDS) {
    const isPortrait = keyword.startsWith("vertical ");
    // Always run portrait keywords; for non-portrait broad keywords, stop early once target is comfortably met
    if (!isPortrait && store.map.size >= targetClips) {
      console.log(`[pixabay:broad-kw] Reached target (${store.map.size} >= ${targetClips}), stopping broad keyword sweep.`);
      break;
    }

    for (const order of PIXABAY_ORDERS) {
      for (const page of [1, 2, 3]) {
        const key = `pixabay:broad-kw:${keyword}:${order}:p${page}`;
        if (doneKeys.has(key)) continue;
        const { hits } = await pixabay.search({ query: keyword, page, order, videoType: "film" });
        pixabay.ingestHits(hits, (tags) => matcher.match(tags, keyword), store);
        doneKeys.add(key);
        if (hits.length < 150) break;
      }
    }

    kwIdx++;
    if (kwIdx % 4 === 0 || kwIdx === PIXABAY_BROAD_KEYWORDS.length) {
      saveCheckpoint();
      store.flush(CLIPS_PATH, MANIFEST_PATH);
      console.log(`[pixabay:broad-kw] ${kwIdx}/${PIXABAY_BROAD_KEYWORDS.length} keywords | ${store.map.size} unique clips`);
    }
  }
}

async function ensureTargets(
  themes: ThemeDef[],
  pixabay: PixabayHarvester,
  store: ClipStore,
  page2Candidates: Array<{ themeId: string; query: string }>,
  doneKeys: Set<string>,
  saveCheckpoint: () => void,
  targetClips: number,
  minPerTheme: number,
): Promise<void> {
  // 1. Ensure every theme from themes.json has >= minPerTheme clips
  let counts = store.themeCounts(false);
  const starved = themes.filter((t) => (counts[t.id] ?? 0) < minPerTheme);

  if (starved.length > 0) {
    console.log(`[fallback] ${starved.length} themes have < ${minPerTheme} clips. Running fallbacks...`);
    for (const theme of starved) {
      for (const q of (theme.pixabay ?? []).slice(0, 2)) {
        if ((store.themeCounts(false)[theme.id] ?? 0) >= minPerTheme) break;
        const key = `pixabay:fallback-all:${theme.id}:${q}`;
        if (!doneKeys.has(key)) {
          const { hits } = await pixabay.search({ query: q, page: 1, order: "popular", videoType: "all" });
          pixabay.ingestHits(hits, () => [theme.id], store);
          doneKeys.add(key);
        }
      }
      const catQueries = CATEGORY_FALLBACKS[theme.category] ?? ["nature landscape"];
      for (const fq of catQueries) {
        if ((store.themeCounts(false)[theme.id] ?? 0) >= minPerTheme) break;
        const key = `pixabay:fallback-cat:${theme.id}:${fq}`;
        if (!doneKeys.has(key)) {
          const { hits } = await pixabay.search({ query: fq, page: 1, order: "popular", videoType: "film" });
          pixabay.ingestHits(hits, () => [theme.id], store);
          doneKeys.add(key);
        }
      }
    }
    saveCheckpoint();
    store.flush(CLIPS_PATH, MANIFEST_PATH);
  }

  // 2. If total unique clips < targetClips, fetch page=2 on high-yield narrow queries
  if (store.map.size < targetClips) {
    console.log(
      `[pixabay:p2] Total clips ${store.map.size} < ${targetClips}; fetching page=2 on narrow queries...`,
    );
    counts = store.themeCounts(false);
    const queue =
      page2Candidates.length > 0
        ? [...page2Candidates]
        : themes.flatMap((t) => (t.pixabay ?? []).map((q) => ({ themeId: t.id, query: q })));
    queue.sort((a, b) => (counts[a.themeId] ?? 0) - (counts[b.themeId] ?? 0));

    let idx = 0;
    for (const item of queue) {
      if (store.map.size >= targetClips) break;
      const key = `pixabay:narrow:${item.themeId}:${item.query}:p2`;
      if (doneKeys.has(key)) continue;
      const { hits } = await pixabay.search({ query: item.query, page: 2, order: "popular", videoType: "film" });
      pixabay.ingestHits(hits, () => [item.themeId], store);
      doneKeys.add(key);
      idx++;
      if (idx % 15 === 0) {
        saveCheckpoint();
        store.flush(CLIPS_PATH, MANIFEST_PATH);
        console.log(`[pixabay:p2] ${idx} queries done | ${store.map.size} unique clips`);
      }
    }
    saveCheckpoint();
    store.flush(CLIPS_PATH, MANIFEST_PATH);
  }

  counts = store.themeCounts(false);
  const stillStarved = Object.entries(counts).filter(([, c]) => c < minPerTheme);
  if (stillStarved.length > 0) {
    console.warn(
      `[fallback] Warning: ${stillStarved.length} themes still under ${minPerTheme}: ` +
        stillStarved.map(([id, c]) => `${id}(${c})`).join(", "),
    );
  } else {
    console.log(`[fallback] All ${themes.length} themes meet >= ${minPerTheme} clips.`);
  }
}

async function main(): Promise<void> {
  const opts = parseCliArgs(process.argv.slice(2));
  const apiKey = loadPixabayKey();
  const themesDoc = JSON.parse(readFileSync(THEMES_PATH, "utf8")) as { items: ThemeDef[] };
  const themes = themesDoc.items;
  const themeIds = new Set(themes.map((t) => t.id));

  console.log(
    `[init] Loaded ${themes.length} themes from themes.json | target=${opts.target} | minPerTheme=${opts.minPerTheme}`,
  );

  const store = new ClipStore(themeIds);
  const matcher = new ThemeMatcher(themes);
  const doneKeys = new Set<string>();

  if (!opts.fresh) {
    const loaded = store.loadExisting(CLIPS_PATH);
    if (loaded > 0) {
      console.log(`[resume] Loaded ${loaded} existing clips from clips.jsonl`);
    }
    if (existsSync(CHECKPOINT_PATH)) {
      try {
        const cp = JSON.parse(readFileSync(CHECKPOINT_PATH, "utf8")) as Checkpoint;
        for (const k of cp.doneKeys ?? []) doneKeys.add(k);
        console.log(`[resume] Loaded ${doneKeys.size} completed query keys from checkpoint`);
      } catch {
        // ignore corrupt checkpoint
      }
    }
  }

  const saveCheckpoint = () => {
    writeFileSync(CHECKPOINT_PATH, JSON.stringify({ doneKeys: Array.from(doneKeys) }), "utf8");
  };

  const pixabay = new PixabayHarvester(apiKey);
  const startedAt = Date.now();

  // Pass 1: Narrow queries across Tier 1 (Pixabay) + Tier 2 (NASA, Wikimedia, Internet Archive) concurrently
  const [page2Candidates] = await Promise.all([
    harvestPixabayNarrow(themes, pixabay, store, doneKeys, saveCheckpoint),
    harvestNasa(themes, store, doneKeys, saveCheckpoint),
    harvestWikimedia(themes, store, doneKeys, saveCheckpoint),
    harvestArchive(themes, store, doneKeys, saveCheckpoint),
  ]);

  // Pass 2: Broad Pixabay sweeps (category-wide + broad scenic/vertical keywords, popular & latest, pages 1-3)
  await harvestPixabayBroad(pixabay, matcher, store, doneKeys, saveCheckpoint, opts.target);

  // Pass 3: Ensure every theme meets minPerTheme and total clips >= target
  await ensureTargets(
    themes,
    pixabay,
    store,
    page2Candidates,
    doneKeys,
    saveCheckpoint,
    opts.target,
    opts.minPerTheme,
  );

  store.flush(CLIPS_PATH, MANIFEST_PATH);
  saveCheckpoint();

  const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  console.log(`\nHarvest complete in ${elapsedSec}s!`);
  console.log(
    JSON.stringify(
      {
        totalClips: manifest.totalClips,
        themeCount: manifest.themeCount,
        bySource: manifest.bySource,
        byOrientation: manifest.byOrientation,
        minClipsPerTheme: manifest.minClipsPerTheme,
        maxClipsPerTheme: manifest.maxClipsPerTheme,
        generatedAt: manifest.generatedAt,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error("Harvester failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
