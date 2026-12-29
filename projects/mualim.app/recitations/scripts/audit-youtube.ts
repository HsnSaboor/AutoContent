/**
 * Audit published YouTube videos for silent Content ID worldwide blocks
 * (availableCountries.length === 0 or playabilityStatus.status !== "OK").
 *
 * Usage:
 *   bun projects/mualim.app/recitations/scripts/audit-youtube.ts [--limit=12] [--profile=mualim-3] [--fail-on-blocked]
 */
import { execFileSync } from "node:child_process";

const args: Record<string, string> = {};
for (const arg of process.argv.slice(2)) {
  const m = arg.match(/^--([^=]+)(?:=(.*))?$/);
  if (m) args[m[1]!] = m[2] ?? "true";
}

const limit = Number(args.limit ?? "12");
const profile = args.profile ?? "mualim-3";
const failOnBlocked = args["fail-on-blocked"] === "true";
const smc = process.env.SMC_BIN || "/home/saboor/code/social-media-cli/bin/smc";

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
  return execFileSync(smc, ["--profile", profile, ...cmdArgs], { encoding: "utf8" });
}

async function checkVideo(url: string): Promise<Pick<AuditRow, "status" | "reason" | "lengthSec" | "countries" | "views" | "blocked">> {
  const res = await fetch(`${url}${url.includes("?") ? "&" : "?"}hl=en`, {
    headers: { "Accept-Language": "en-US,en;q=0.9" },
    signal: AbortSignal.timeout(15_000),
  });
  const html = await res.text();
  const m = html.match(/var ytInitialPlayerResponse = (\{.*?\});/);
  if (!m) {
    return { status: "PARSE_ERROR", reason: "missing ytInitialPlayerResponse", lengthSec: 0, countries: 0, views: 0, blocked: true };
  }
  const data = JSON.parse(m[1]!) as {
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
}

const listRaw = JSON.parse(runSmc(["posts", "list", "--limit", String(Math.max(limit * 3, 25)), "--json"])) as {
  data: { Rows: string[][] };
};

const ytIds = listRaw.data.Rows.filter((r) => r[2] === "youtube" && r[1] === "published")
  .slice(0, limit)
  .map((r) => r[0]!);

const rows: AuditRow[] = [];
for (const id of ytIds) {
  const detail = JSON.parse(runSmc(["posts", "get", id, "--json"])) as {
    data: { scheduledFor?: string; title?: string; platforms?: Array<{ platformPostUrl?: string }> };
  };
  const url = detail.data.platforms?.[0]?.platformPostUrl;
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
