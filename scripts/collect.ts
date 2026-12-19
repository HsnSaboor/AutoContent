/**
 * Daily report: combined analytics for the mualim group plus the URLs of every
 * published post. Read-only (smc analytics + api GET /posts).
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

const run = (argv: string[]) => JSON.parse(execFileSync(SMC, argv, { encoding: "utf8" })) as { data: unknown };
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
const posts: Array<{ workspace: string; post: Post; platform: Platform }> = [];
for (const profile of group.profiles) {
  const res = run([
    "--profile", profile, "api", "GET", "/posts",
    "--query", "status=published", "--query", "limit=100", "--json",
  ]).data as { data?: Post[] };
  for (const post of res.data ?? []) {
    for (const platform of post.platforms ?? []) {
      if (platform.status === "published") posts.push({ workspace: profile, post, platform });
    }
  }
}

const lines: string[] = [
  `# Mualim recitations report`,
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
  "| Workspace | Platform | Published | Title | URL |",
  "|---|---|---|---|---|",
  ...posts
    .sort((a, b) => (b.platform.publishedAt ?? "").localeCompare(a.platform.publishedAt ?? ""))
    .map(({ workspace, post, platform }) =>
      `| ${workspace} | ${platform.platform} | ${platform.publishedAt ?? ""} | ${(post.title ?? "").replace(/\|/g, "/")} | ${platform.platformPostUrl ?? ""} |`,
    ),
  "",
];

mkdirSync(outDir, { recursive: true });
const file = join(outDir, `${to}.md`);
writeFileSync(file, lines.join("\n"));
console.log(file);
console.log(`${analytics.Rows.length - 1} accounts, ${posts.length} published platform posts`);
