/**
 * Audit published YouTube videos for silent Content ID worldwide blocks
 * (availableCountries.length === 0 or playabilityStatus.status !== "OK").
 *
 * Usage:
 *   bun projects/mualim.app/recitations/scripts/audit-youtube.ts [--limit=12] [--profile=mualim-3] [--fail-on-blocked]
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

const args: Record<string, string> = {};
for (const arg of process.argv.slice(2)) {
  const m = arg.match(/^--([^=]+)(?:=(.*))?$/);
  if (m) args[m[1]!] = m[2] ?? "true";
}

const limit = args.limit !== undefined ? Number(args.limit) : 12;
if (!Number.isInteger(limit) || limit <= 0) {
  throw new Error(`invalid --limit=${args.limit} (expected a positive integer)`);
}
const profile = args.profile ?? "mualim-3";
const failOnBlocked = args["fail-on-blocked"] === "true";
const smc =
  process.env.SMC_BIN ||
  (existsSync("/home/saboor/code/social-media-cli/bin/smc")
    ? "/home/saboor/code/social-media-cli/bin/smc"
    : "smc");
const baseArgs = process.env.SMC_BASE_ARGS ? process.env.SMC_BASE_ARGS.split(/\s+/).filter(Boolean) : [];

type AuditRow = {
  date: string;
  title: string;
  url: string;
  status: string;
  reason: string | null;
  lengthSec: number;
  countries: number;
  views: number;
  blocked: boolean;
};

function runSmc(cmdArgs: string[]): string {
  return execFileSync(smc, ["--profile", profile, ...baseArgs, ...cmdArgs], { encoding: "utf8" });
}

function extractJsonObjectAfter(text: string, marker: string): string | null {
  const idx = text.indexOf(marker);
  if (idx < 0) return null;
  const start = text.indexOf("{", idx + marker.length);
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i]!;
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

async function checkVideo(
  url: string,
): Promise<Pick<AuditRow, "status" | "reason" | "lengthSec" | "countries" | "views" | "blocked">> {
  try {
    const res = await fetch(`${url}${url.includes("?") ? "&" : "?"}hl=en`, {
      headers: { "Accept-Language": "en-US,en;q=0.9" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      return {
        status: `HTTP_${res.status}`,
        reason: `YouTube returned HTTP ${res.status}`,
        lengthSec: 0,
        countries: 0,
        views: 0,
        blocked: true,
      };
    }
    const html = await res.text();
    const rawJson = extractJsonObjectAfter(html, "var ytInitialPlayerResponse = ");
    if (!rawJson) {
      return {
        status: "PARSE_ERROR",
        reason: "missing ytInitialPlayerResponse",
        lengthSec: 0,
        countries: 0,
        views: 0,
        blocked: true,
      };
    }
    const data = JSON.parse(rawJson) as {
      playabilityStatus?: { status?: string; reason?: string };
      videoDetails?: { lengthSeconds?: string; viewCount?: string };
      microformat?: { playerMicroformatRenderer?: { availableCountries?: string[] } };
    };
    const status = data.playabilityStatus?.status ?? "UNKNOWN";
    const reason = data.playabilityStatus?.reason ?? null;
    const lengthSec = Number(data.videoDetails?.lengthSeconds ?? 0);
    const countries = data.microformat?.playerMicroformatRenderer?.availableCountries?.length ?? 0;
    const views = Number(data.videoDetails?.viewCount ?? 0);
    const blocked = status !== "OK" || countries === 0;
    return { status, reason, lengthSec, countries, views, blocked };
  } catch (err) {
    return {
      status: "FETCH_ERROR",
      reason: err instanceof Error ? err.message : String(err),
      lengthSec: 0,
      countries: 0,
      views: 0,
      blocked: true,
    };
  }
}

const listRaw = JSON.parse(
  runSmc(["posts", "list", "--limit", String(Math.max(limit * 3, 25)), "--json"]),
) as {
  data: { Headers: string[]; Rows: string[][] };
};

const ytIds: string[] = [];
for (const row of listRaw.data.Rows) {
  const item = Object.fromEntries(listRaw.data.Headers.map((h, i) => [h, row[i] ?? ""]));
  const plats = (item.PLATFORMS || item.PLATFORM || "").split(",").map((s) => s.trim());
  if (plats.includes("youtube") && item.STATUS === "published" && item.ID) {
    ytIds.push(item.ID);
    if (ytIds.length >= limit) break;
  }
}

const rows: AuditRow[] = [];
for (const id of ytIds) {
  const detail = JSON.parse(runSmc(["posts", "get", id, "--json"])) as {
    data: {
      scheduledFor?: string;
      title?: string;
      platforms?: Array<{ platform?: string; platformPostUrl?: string }>;
    };
  };
  const ytEntry = detail.data.platforms?.find((p) => p.platform === "youtube") ?? detail.data.platforms?.[0];
  const url = ytEntry?.platformPostUrl;
  if (!url) continue;
  const info = await checkVideo(url);
  rows.push({
    date: String(detail.data.scheduledFor ?? "").slice(0, 10),
    title: detail.data.title ?? "",
    url,
    ...info,
  });
}

const blocked = rows.filter((r) => r.blocked);
console.log(JSON.stringify({ checked: rows.length, blockedCount: blocked.length, rows }, null, 2));
if (failOnBlocked && blocked.length > 0) {
  process.exit(1);
}
