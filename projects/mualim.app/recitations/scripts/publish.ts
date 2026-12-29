/**
 * Publish rendered clips through Zernio, always via the smc CLI.
 *
 *   bun scripts/publish.ts --manifest=jobs.json --artifacts=artifacts --dry-run
 *   bun scripts/publish.ts --manifest=jobs.json --artifacts=artifacts \
 *     --dry-run=false --immediate --results=post-results.json
 *
 * Dry run creates local smc drafts (nothing leaves the machine). Live mode
 * validates each destination, uploads the MP4 once per workspace, creates the
 * post, then polls it until every platform reports a URL or an error.
 *
 * Platform/workspace pairing:
 *   mualim    Instagram, Facebook
 *   mualim-2  TikTok, Pinterest
 *   mualim-3  YouTube, Threads
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { surahMeta } from "../remotion/scripts/lib/quran";
import { captionFor, captionTitle, type CaptionJob } from "./lib/captions";

const args: Record<string, string> = {};
for (const arg of process.argv.slice(2)) {
  const match = arg.match(/^--([^=]+)(?:=(.*))?$/);
  if (match) args[match[1]!] = match[2] ?? "true";
}

const manifestPath = args.manifest;
const artifacts = args.artifacts ?? "artifacts";
const dryRun = args["dry-run"] !== "false";
const immediate = args.immediate === "true";
if (args.kind !== undefined && args.kind !== "short" && args.kind !== "long") {
  throw new Error(`invalid --kind=${args.kind} (expected "short" or "long")`);
}
const onlyKind = args.kind ?? "";
const resultsPath = args.results ?? "post-results.json";
const exclusionsPath =
  args.exclusions ?? join(import.meta.dir, "../../catalog/platformExclusions.json");
type ExclusionRule = {
  reciter: string;
  surahs?: number[];
  ranges?: string[];
  kind?: "short" | "long";
  reason?: string;
};
type Exclusion = { reciters?: string[]; rules?: ExclusionRule[]; reason?: string };
const exclusions: Record<string, Exclusion> = existsSync(exclusionsPath)
  ? (JSON.parse(readFileSync(exclusionsPath, "utf8")) as Record<string, Exclusion>)
  : {};
function exclusionReason(platform: string, job: ManifestJob): string | null {
  const ex = exclusions[platform];
  if (!ex || !job.reciter) return null;
  if (ex.reciters?.includes(job.reciter)) return ex.reason ?? "excluded reciter";
  const rangeKey = job.surah !== undefined && job.from !== undefined && job.to !== undefined ? `${job.surah}:${job.from}-${job.to}` : "";
  for (const rule of ex.rules ?? []) {
    if (rule.reciter !== job.reciter) continue;
    if (rule.kind && rule.kind !== job.kind) continue;
    const surahMatch = !rule.surahs?.length || (job.surah !== undefined && rule.surahs.includes(job.surah));
    const rangeMatch = !rule.ranges?.length || (rangeKey !== "" && rule.ranges.includes(rangeKey));
    if (surahMatch && rangeMatch) return rule.reason ?? ex.reason ?? "excluded video rule";
  }
  return null;
}
const SMC = process.env.SMC_BIN ?? "smc";
const BASE_ARGS = (process.env.SMC_BASE_ARGS ?? "").split(" ").filter(Boolean);

const PLATFORMS = [
  { platform: "instagram", profile: "mualim" },
  { platform: "facebook", profile: "mualim" },
  { platform: "tiktok", profile: "mualim-2" },
  { platform: "pinterest", profile: "mualim-2" },
  { platform: "youtube", profile: "mualim-3" },
  { platform: "threads", profile: "mualim-3" },
];
const SHORTS_ONLY = new Set(["tiktok", "threads"]);
// Conservative API duration ceilings per platform (seconds). YouTube and
// Facebook have no practical cap here.
const MAX_SECONDS: Record<string, number> = {
  instagram: 900,
  pinterest: 900,
  tiktok: 600,
  threads: 300,
};

if (!manifestPath) throw new Error("usage: bun scripts/publish.ts --manifest=<jobs.json> [--artifacts=dir] [--dry-run=false]");

type ManifestJob = {
  key: string;
  kind: "short" | "long";
  surah?: number;
  from?: number;
  to?: number;
  reciterName?: string;
  translationName?: string;
  language?: string;
  title: string;
  schedule?: string;
  platforms?: string[];
  reciter?: string;
  captions: Record<string, string>;
};

const run = (cmd: string[]) =>
  execFileSync(cmd[0]!, cmd.slice(1), { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });

async function runWithRetry(cmd: string[], attempts = 3): Promise<string> {
  const delays = [0, 5000, 12000];
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    if (delays[i]! > 0) await sleep(delays[i]!);
    try {
      return run(cmd);
    } catch (err) {
      lastErr = err;
      console.warn(`command failed (attempt ${i + 1}/${attempts}): ${cmd.slice(0, 5).join(" ")}`);
    }
  }
  throw lastErr;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const accountCache = new Map<string, Record<string, string>>();
async function accounts(profile: string): Promise<Record<string, string>> {
  const cached = accountCache.get(profile);
  if (cached) return cached;
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const raw = run([SMC, "--profile", profile, ...BASE_ARGS, "accounts", "list", "--json"]);
      const data = (JSON.parse(raw) as { data: { Headers: string[]; Rows: string[][] } }).data;
      const map: Record<string, string> = {};
      for (const row of data.Rows) {
        const item = Object.fromEntries(data.Headers.map((h, i) => [h, row[i]]));
        if (item.PLATFORM && item.ID) map[item.PLATFORM] = item.ID;
      }
      accountCache.set(profile, map);
      return map;
    } catch (err) {
      lastErr = err;
      if (attempt < 2) await sleep(2000 * (attempt + 1));
    }
  }
  throw lastErr;
}

// One upload per workspace and file: the same clip goes to two platforms in a
// workspace, but a different clip must never reuse the first upload.
const mediaCache = new Map<string, string>();
async function uploadMedia(profile: string, file: string): Promise<string> {
  const cacheKey = `${profile}\u0000${file}`;
  const cached = mediaCache.get(cacheKey);
  if (cached) return cached;
  const raw = await runWithRetry([SMC, "--profile", profile, ...BASE_ARGS, "media", "upload", file, "--json"]);
  const url = (JSON.parse(raw) as { data?: { url?: string } }).data?.url;
  if (!url) throw new Error(`media upload returned no url for ${file}`);
  mediaCache.set(cacheKey, url);
  return url;
}

function findMp4(dir: string, expectedFile?: string): string | null {
  if (!existsSync(dir)) return null;
  if (expectedFile) {
    const exact = join(dir, expectedFile);
    if (existsSync(exact)) return exact;
  }
  for (const name of readdirSync(dir)) if (name.endsWith(".mp4")) return join(dir, name);
  return null;
}

type Created = { profile: string; platform: string; jobKey: string; postId: string };
const created: Created[] = [];
const results: Array<Record<string, unknown>> = [];
const expectedByPlatform: Record<string, number> = {};
const scheduledByPlatform: Record<string, number> = {};
const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as { jobs: ManifestJob[] };
const durationOf = (file: string) =>
  Number(
    execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file])
      .toString()
      .trim(),
  );

for (const job of manifest.jobs) {
  if (onlyKind && job.kind !== onlyKind) continue;
  const longArtifact =
    (job.platforms ?? []).length === 1 && job.platforms?.includes("youtube")
      ? "long-final-youtube"
      : "long-final";
  const expectedFile = job.kind === "long" ? `final-${job.key}.mp4` : `${job.key}.mp4`;
  const mp4 = findMp4(join(artifacts, job.kind === "long" ? longArtifact : `clip-${job.key}`), expectedFile);
  if (!mp4) {
    console.error(`missing render for ${job.key} under ${artifacts}`);
    const allowedMissing = new Set(job.platforms ?? PLATFORMS.map((p) => p.platform));
    for (const { platform } of PLATFORMS) {
      if (!allowedMissing.has(platform)) continue;
      if (job.kind === "long" && SHORTS_ONLY.has(platform)) continue;
      if (exclusionReason(platform, job)) continue;
      expectedByPlatform[platform] = (expectedByPlatform[platform] ?? 0) + 1;
      results.push({ job: job.key, platform, status: "missing-render" });
    }
    continue;
  }
  if (basename(mp4) !== expectedFile) {
    throw new Error(`artifact mismatch for ${job.key}: expected ${expectedFile}, found ${basename(mp4)}`);
  }
  // If build-clip.ts trimmed trailing ayahs to stay under the <=58.5s YouTube
  // Shorts ceiling, refresh title and platform captions from the sidecar meta
  // so posted text matches the exact ayahs rendered in the video.
  const sidecarPath = join(dirname(mp4), `${job.key}.meta.json`);
  if (
    existsSync(sidecarPath) &&
    job.surah &&
    job.reciterName &&
    job.translationName &&
    job.language
  ) {
    try {
      const sidecar = JSON.parse(readFileSync(sidecarPath, "utf8")) as {
        from?: number;
        to?: number;
      };
      if (
        typeof sidecar.from === "number" &&
        typeof sidecar.to === "number" &&
        (sidecar.from !== job.from || sidecar.to !== job.to)
      ) {
        const meta = surahMeta(job.surah);
        const trimmed: CaptionJob = {
          kind: job.kind,
          surah: job.surah,
          from: sidecar.from,
          to: sidecar.to,
          reciterName: job.reciterName,
          translationName: job.translationName,
          language: job.language,
        };
        job.from = sidecar.from;
        job.to = sidecar.to;
        job.title = captionTitle(trimmed, meta);
        job.captions = captionFor(trimmed, meta);
        console.log(
          `refreshed captions for trimmed clip ${job.key}: ${job.surah}:${sidecar.from}-${sidecar.to}`,
        );
      }
    } catch (err) {
      console.warn(`failed reading sidecar ${sidecarPath}: ${String(err)}`);
    }
  }
  const seconds = durationOf(mp4);
  // Scheduled posts keep the manifest time unless --schedule overrides it; --immediate publishes now.
  let scheduledFor = immediate ? "" : (args.schedule ?? job.schedule ?? "");
  if (scheduledFor) {
    // A slot in the past makes Zernio publish at once, so roll it forward.
    let when = new Date(scheduledFor);
    const floor = Date.now() + 60_000;
    while (when.getTime() < floor) when = new Date(when.getTime() + 86_400_000);
    if (when.toISOString() !== new Date(scheduledFor).toISOString()) {
      console.warn(`slot ${scheduledFor} is in the past; using ${when.toISOString()}`);
      scheduledFor = when.toISOString();
    }
  }
  const allowed = new Set(job.platforms ?? PLATFORMS.map((p) => p.platform));
  for (const { platform, profile } of PLATFORMS) {
    if (!allowed.has(platform)) continue;
    if (job.kind === "long" && SHORTS_ONLY.has(platform)) continue;
    const exReason = exclusionReason(platform, job);
    if (exReason) {
      console.warn(`skip ${job.key}/${platform}: ${exReason}`);
      continue;
    }
    if (seconds > (MAX_SECONDS[platform] ?? Infinity)) {
      console.warn(`skip ${job.key}/${platform}: ${Math.round(seconds)}s exceeds the platform limit`);
      continue;
    }
    if (job.kind === "short" && platform === "youtube" && seconds > 59.5) {
      console.warn(
        `warn ${job.key}/youtube: ${seconds.toFixed(1)}s exceeds 59.5s YouTube Shorts Content ID safe ceiling`,
      );
    }
    expectedByPlatform[platform] = (expectedByPlatform[platform] ?? 0) + 1;
    const caption = job.captions[platform];
    let accountId: string | undefined;
    try {
      accountId = (await accounts(profile))[platform];
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`failed ${platform} ${job.key} (accounts list): ${message}`);
      results.push({ job: job.key, platform, status: "error", error: message });
      continue;
    }
    if (!caption || !accountId) {
      console.warn(`skip ${job.key}/${platform}: ${!caption ? "no caption" : "no connected account"}`);
      results.push({ job: job.key, platform, status: !caption ? "no-caption" : "no-account" });
      continue;
    }
    if (dryRun) {
      run([
        SMC, "--profile", profile, ...BASE_ARGS, "drafts", "create",
        "--platform", `${platform}:${accountId}`,
        "--title", job.title,
        "--body", caption,
      ]);
      scheduledByPlatform[platform] = (scheduledByPlatform[platform] ?? 0) + 1;
      console.log(`draft ${platform} ${job.key}`);
      continue;
    }

    try {
      const payload = {
        content: caption,
        title: job.title,
        mediaItems: [{ url: await uploadMedia(profile, mp4) }],
        platforms: [{ platform, accountId }],
        // Without a future time the API saves a draft; publishNow sends it.
        ...(scheduledFor ? { scheduledFor } : { publishNow: true }),
      };
      const tmp = mkdtempSync(join(tmpdir(), "post-")) + "/post.json";
      writeFileSync(tmp, JSON.stringify(payload));

      const check = JSON.parse(
        await runWithRetry([SMC, "--profile", profile, ...BASE_ARGS, "api", "POST", "/posts/validations", "--data", `@${tmp}`, "--json"]),
      ) as { data?: { valid?: boolean; issues?: unknown[] } };
      if (check.data?.valid === false) {
        console.error(`invalid ${platform} ${job.key}: ${JSON.stringify(check.data.issues)}`);
        results.push({ job: job.key, platform, status: "invalid", issues: check.data.issues });
        continue;
      }

      const body = JSON.parse(
        await runWithRetry([SMC, "--profile", profile, ...BASE_ARGS, "posts", "create", "--file", tmp, "--json"]),
      ) as { data?: { id?: string; post?: { _id?: string; id?: string } } };
      const postId = body.data?.id ?? body.data?.post?._id ?? body.data?.post?.id;
      if (!postId) {
        console.error(`no post id for ${platform} ${job.key}: ${JSON.stringify(body)}`);
        results.push({ job: job.key, platform, status: "no-id" });
        continue;
      }
      scheduledByPlatform[platform] = (scheduledByPlatform[platform] ?? 0) + 1;
      console.log(`created ${platform} ${postId}`);
      created.push({ profile, platform, jobKey: job.key, postId });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`failed ${platform} ${job.key}: ${message}`);
      results.push({ job: job.key, platform, status: "error", error: message });
    }
  }
}

if (!dryRun && created.length && !immediate) {
  for (const c of created) results.push({ job: c.jobKey, platform: c.platform, postId: c.postId, status: "scheduled" });
} else if (!dryRun && created.length) {
  // Poll until every platform has a URL or an error (bounded).
  const deadline = Date.now() + 20 * 60 * 1000;
  const pending = new Map(created.map((c) => [`${c.profile}:${c.postId}`, c]));
  while (pending.size && Date.now() < deadline) {
    for (const [id, c] of [...pending]) {
      const raw = run([SMC, "--profile", c.profile, ...BASE_ARGS, "posts", "get", c.postId, "--json"]);
      const post = (JSON.parse(raw) as { data?: { status?: string; platforms?: Array<Record<string, string>> } }).data;
      const platforms = post?.platforms ?? [];
      const done = platforms.every(
        (p) => !["pending", "processing", "queued", "scheduled", "uploading"].includes(p.status ?? ""),
      );
      if (!done) continue;
      for (const p of platforms) {
        results.push({
          job: c.jobKey,
          platform: p.platform,
          postId: c.postId,
          status: p.status,
          url: p.platformPostUrl ?? "",
          error: p.errorMessage ?? "",
        });
      }
      pending.delete(id);
    }
    if (pending.size) await sleep(15_000);
  }
  for (const c of pending.values()) results.push({ job: c.jobKey, platform: c.platform, postId: c.postId, status: "timeout" });
}

const summary = { dryRun, expectedByPlatform, scheduledByPlatform, results };
writeFileSync(resultsPath, `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify({ dryRun, created: created.length, expectedByPlatform, scheduledByPlatform, file: resultsPath }));
const shortfalls = Object.entries(expectedByPlatform)
  .filter(([p, exp]) => (scheduledByPlatform[p] ?? 0) < exp)
  .map(([p, exp]) => `${p}: ${scheduledByPlatform[p] ?? 0}/${exp}`);
if (!dryRun && shortfalls.length > 0) {
  throw new Error(`platform post shortfall detected (${shortfalls.join(", ")})`);
}
