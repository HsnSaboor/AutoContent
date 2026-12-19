/**
 * Scheduling check: create one future-scheduled post on every connected
 * platform, verify it stays scheduled (not published), then delete it.
 *
 *   SMC_BIN=/path/to/smc bun scripts/schedule-check.ts --media=https://...mp4
 *   ... --keep --hours=24          # leave them scheduled, record their ids
 *   ... --cleanup                  # delete the kept ones later
 *
 * Read/write against Zernio, but nothing is published while the slot is in
 * the future and the posts are deleted by default.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const args: Record<string, string> = {};
for (const arg of process.argv.slice(2)) {
  const match = arg.match(/^--([^=]+)(?:=(.*))?$/);
  if (match) args[match[1]!] = match[2] ?? "true";
}
const keep = args.keep === "true";
const record = args.record ?? "out/schedule-check.json";
const SMC = process.env.SMC_BIN ?? "smc";
if (args.cleanup === "true") {
  if (!existsSync(record)) throw new Error(`nothing recorded in ${record}`);
  const kept = JSON.parse(readFileSync(record, "utf8")) as Array<{ profile: string; platform: string; postId: string }>;
  for (const item of kept) {
    execFileSync(SMC, ["--profile", item.profile, "posts", "delete", item.postId, "--json"]);
    console.log(`deleted ${item.platform} ${item.postId}`);
  }
  writeFileSync(record, "[]\n");
  process.exit(0);
}
if (!args.media) throw new Error("usage: bun scripts/schedule-check.ts --media=<public mp4 url> [--keep] [--hours=24]");
const hours = Number(args.hours ?? 2);
const PROFILES = ["mualim", "mualim-2", "mualim-3"];
const when = new Date(Date.now() + hours * 3600_000).toISOString().replace(/\.\d+Z$/, "Z");
const kept: Array<{ profile: string; platform: string; postId: string; scheduledFor: string }> = [];
const run = (argv: string[]) => JSON.parse(execFileSync(SMC, argv, { encoding: "utf8" })) as { data: any };

let failures = 0;
for (const profile of PROFILES) {
  const accounts = run(["--profile", profile, "accounts", "list", "--json"]).data as {
    Headers: string[];
    Rows: string[][];
  };
  for (const row of accounts.Rows) {
    const account = Object.fromEntries(accounts.Headers.map((h, i) => [h, row[i]]));
    const platform = String(account.PLATFORM);
    const accountId = String(account.ID);
    const payload = {
      content: `Scheduling check ${platform} ${when} (deleted after the check)`,
      title: "scheduling check",
      mediaItems: [{ url: args.media }],
      platforms: [{ platform, accountId }],
      scheduledFor: when,
    };
    const file = join(tmpdir(), `sched-${profile}-${platform}.json`);
    writeFileSync(file, JSON.stringify(payload));
    try {
      const created = run(["--profile", profile, "posts", "create", "--file", file, "--json"]).data;
      const id = String(created.id ?? created.post?._id ?? created.post?.id);
      const post = run(["--profile", profile, "posts", "get", id, "--json"]).data;
      const target = (post.platforms ?? [])[0] ?? {};
      const ok = post.status === "scheduled" && target.status === "pending" && !target.publishedAt;
      if (!ok) failures++;
      console.log(
        `${ok ? "OK  " : "FAIL"} ${platform.padEnd(10)} ${post.status}/${target.status} scheduledFor=${target.scheduledFor} publishedAt=${target.publishedAt ?? "-"}`,
      );
      if (keep) kept.push({ profile, platform, postId: id, scheduledFor: when });
      else run(["--profile", profile, "posts", "delete", id, "--json"]);
    } catch (err) {
      failures++;
      console.log(`FAIL ${platform.padEnd(10)} ${(err as Error).message.split("\n")[0]}`);
    }
  }
}
if (keep) {
  writeFileSync(record, `${JSON.stringify(kept, null, 2)}\n`);
  console.log(`kept ${kept.length} scheduled post(s), recorded in ${record}`);
}
console.log(failures === 0 ? "all platforms keep a future post scheduled" : `${failures} platform(s) failed the scheduling check`);
process.exit(failures === 0 ? 0 : 1);
