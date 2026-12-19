/**
 * Daily report: combined analytics for the mualim group, per-post performance
 * and the URL of every published post. Read-only (metrics reads only).
 *
 *   bun scripts/collect.ts [--days=30] [--out=reports]
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const args: Record<string, string> = {};
for (const arg of process.argv.slice(2)) {
  const match = arg.match(/^--([^=]+)=(.*)$/);
  if (match) args[match[1]!] = match[2]!;
}
const days = Number(args.days ?? 30);
const outDir = args.out ?? "reports";
const SMC = process.env.SMC_BIN ?? "smc";
const GROUP = args.group ?? "mualim";

const run = (argv: string[]) => JSON.parse(execFileSync(SMC, argv, { encoding: "utf8" })) as { data: any };
const today = new Date();
const to = today.toISOString().slice(0, 10);
const from = new Date(today.getTime() - days * 86_400_000).toISOString().slice(0, 10);

const group = run(["group", "show", GROUP, "--json"]).data as { profiles: string[] };
const analytics = run(["analytics", GROUP, `--from=${from}`, `--to=${to}`, "--json"]).data as {
  Headers: string[];
  Rows: string[][];
};

type Platform = { platform: string; status: string; publishedAt?: string; platformPostUrl?: string };
type Post = { id: string; title?: string; platforms?: Platform[] };
type Metric = { views?: number; likes?: number; comments?: number; shares?: number; impressions?: number };

const posts: Array<{ workspace: string; title: string; platform: Platform }> = [];
const metrics: Array<{ platform: string; url: string; publishedAt: string; metrics: Metric }> = [];

for (const profile of group.profiles) {
  const res = run([
    "--profile", profile, "api", "GET", "/posts",
    "--query", "status=published", "--query", "limit=100", "--json",
  ]).data as { data?: Post[] };
  for (const post of res.data ?? []) {
    for (const platform of post.platforms ?? []) {
      if (platform.status === "published") {
        posts.push({ workspace: profile, title: post.title ?? "", platform });
      }
    }
  }

  const accounts = run(["--profile", profile, "accounts", "list", "--json"]).data as {
    Headers: string[];
    Rows: string[][];
  };
  for (const row of accounts.Rows) {
    const account = Object.fromEntries(accounts.Headers.map((h, i) => [h, row[i]]));
    if (!account.ID) continue;
    const page = run([
      "--profile", profile, "api", "GET", "/metrics/posts",
      "--query", `accountId=${String(account.ID)}`,
      "--query", `fromDate=${from}`, "--query", `toDate=${to}`,
      "--query", "sort=published-desc", "--json",
    ]).data as { data?: Array<{ platform?: string; platformPostUrl?: string; publishedAt?: string; metrics?: Metric }> };
    for (const item of page.data ?? []) {
      if (!item.platformPostUrl) continue;
      metrics.push({
        platform: item.platform ?? String(account.PLATFORM),
        url: item.platformPostUrl,
        publishedAt: item.publishedAt ?? "",
        metrics: item.metrics ?? {},
      });
    }
  }
}

const byUrl = new Map(metrics.map((m) => [m.url, m]));
const num = (v: number | undefined) => (v === undefined || v === null ? "-" : String(v));

const lines: string[] = [
  "# Mualim recitations report",
  "",
  `Generated ${new Date().toISOString()} · analytics ${from}..${to} · group \`${GROUP}\` (${group.profiles.join(", ")})`,
  "",
  "## Account analytics",
  "",
  `| ${analytics.Headers.join(" | ")} |`,
  `|${analytics.Headers.map(() => "---").join("|")}|`,
  ...analytics.Rows.map((row) => `| ${row.join(" | ")} |`),
  "",
  "## Published posts",
  "",
  "| Platform | Published | Views | Likes | Comments | Shares | Title | URL |",
  "|---|---|---|---|---|---|---|---|",
  ...posts
    .sort((a, b) => (b.platform.publishedAt ?? "").localeCompare(a.platform.publishedAt ?? ""))
    .map(({ title, platform }) => {
      const m = platform.platformPostUrl ? byUrl.get(platform.platformPostUrl)?.metrics : undefined;
      return `| ${platform.platform} | ${platform.publishedAt ?? ""} | ${num(m?.views)} | ${num(m?.likes)} | ${num(m?.comments)} | ${num(m?.shares)} | ${title.replace(/\|/g, "/")} | ${platform.platformPostUrl ?? ""} |`;
    }),
  "",
];

mkdirSync(outDir, { recursive: true });
const file = join(outDir, `${to}.md`);
writeFileSync(file, lines.join("\n"));
writeFileSync(join(outDir, `${to}.json`), `${JSON.stringify({ generatedAt: new Date().toISOString(), from, to, analytics, posts, metrics }, null, 2)}\n`);
console.log(file);
console.log(`${analytics.Rows.length - 1} accounts, ${posts.length} published platform posts, ${metrics.length} posts with metrics`);
