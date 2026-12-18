/**
 * Publish rendered clips through Zernio, always via the smc CLI.
 *
 *   bun scripts/publish.ts --manifest=jobs.json --artifacts=artifacts --dry-run
 *   bun scripts/publish.ts --manifest=jobs.json --artifacts=artifacts \
 *     --dry-run=false --schedule=2026-12-20T18:00:00Z
 *
 * Dry run creates local smc drafts (nothing leaves the machine). Live mode
 * uploads the MP4 and creates the post. Platform/workspace pairing:
 *   mualim    Instagram, Facebook
 *   mualim-2  TikTok, Pinterest
 *   mualim-3  YouTube, Threads
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const args: Record<string, string> = {};
for (const arg of process.argv.slice(2)) {
  const match = arg.match(/^--([^=]+)(?:=(.*))?$/);
  if (match) args[match[1]!] = match[2] ?? "true";
}

const manifestPath = args.manifest;
const artifacts = args.artifacts ?? "artifacts";
const dryRun = args["dry-run"] !== "false";
const schedule = args.schedule ?? "";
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

if (!manifestPath) throw new Error("usage: bun scripts/publish.ts --manifest=<jobs.json> [--artifacts=dir] [--dry-run=false]");

type ManifestJob = {
  key: string;
  kind: "short" | "long";
  title: string;
  schedule?: string;
  captions: Record<string, string>;
};

const run = (cmd: string[]) =>
  execFileSync(cmd[0]!, cmd.slice(1), { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });

const accountCache = new Map<string, Record<string, string>>();
function accounts(profile: string): Record<string, string> {
  const cached = accountCache.get(profile);
  if (cached) return cached;
  const raw = run([SMC, "--profile", profile, ...BASE_ARGS, "accounts", "list", "--json"]);
  const data = (JSON.parse(raw) as { data: { Headers: string[]; Rows: string[][] } }).data;
  const map: Record<string, string> = {};
  for (const row of data.Rows) {
    const item = Object.fromEntries(data.Headers.map((h, i) => [h, row[i]]));
    if (item.PLATFORM && item.ID) map[item.PLATFORM] = item.ID;
  }
  accountCache.set(profile, map);
  return map;
}

function findMp4(dir: string): string | null {
  if (!existsSync(dir)) return null;
  for (const name of readdirSync(dir)) {
    if (name.endsWith(".mp4")) return join(dir, name);
  }
  return null;
}

const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as { jobs: ManifestJob[] };
let created = 0;
for (const job of manifest.jobs) {
  const mp4 = findMp4(join(artifacts, `clip-${job.key}`));
  if (!mp4) {
    console.warn(`skip ${job.key}: no render under ${artifacts}`);
    continue;
  }
  for (const { platform, profile } of PLATFORMS) {
    // Longs only where the platform takes them.
    if (job.kind === "long" && (platform === "tiktok" || platform === "threads")) continue;
    const caption = job.captions[platform];
    const accountId = accounts(profile)[platform];
    if (!caption || !accountId) {
      console.warn(`skip ${job.key}/${platform}: ${!caption ? "no caption" : "no connected account"}`);
      continue;
    }
    if (dryRun) {
      run([
        SMC, "--profile", profile, ...BASE_ARGS, "drafts", "create",
        "--platform", `${platform}:${accountId}`,
        "--title", job.title,
        "--body", caption,
      ]);
      console.log(`draft ${platform} ${job.key}`);
    } else {
      const uploaded = run([SMC, "--profile", profile, ...BASE_ARGS, "media", "upload", mp4, "--json"]);
      const url = (JSON.parse(uploaded) as { data?: { url?: string } }).data?.url;
      if (!url) throw new Error(`media upload returned no url for ${mp4}`);
      run([
        SMC, "--profile", profile, ...BASE_ARGS, "posts", "create",
        "--account", `${platform}:${accountId}`,
        "--media", url,
        "--text", caption,
        "--title", job.title,
        ...(job.schedule ?? schedule ? ["--schedule", job.schedule ?? schedule] : []),
      ]);
      console.log(`posted ${platform} ${job.key}`);
    }
    created++;
  }
}
console.log(`${dryRun ? "drafted" : "posted"} ${created} item(s)`);
