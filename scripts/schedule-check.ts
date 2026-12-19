/**
 * Scheduling check: create one future-scheduled post on every connected
 * platform, verify it stays scheduled (not published), then delete it.
 *
 *   SMC_BIN=/path/to/smc bun scripts/schedule-check.ts --media=https://...mp4
 *   ... --keep   # leave the scheduled posts in place
 *
 * Read/write against Zernio, but nothing is published while the slot is in
 * the future and the posts are deleted by default.
 */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const args: Record<string, string> = {};
for (const arg of process.argv.slice(2)) {
  const match = arg.match(/^--([^=]+)(?:=(.*))?$/);
  if (match) args[match[1]!] = match[2] ?? "true";
}
if (!args.media) throw new Error("usage: bun scripts/schedule-check.ts --media=<public mp4 url> [--keep]");
const keep = args.keep === "true";
const SMC = process.env.SMC_BIN ?? "smc";
const PROFILES = ["mualim", "mualim-2", "mualim-3"];
const when = new Date(Date.now() + 2 * 3600_000).toISOString().replace(/\.\d+Z$/, "Z");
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
      if (!keep) run(["--profile", profile, "posts", "delete", id, "--json"]);
    } catch (err) {
      failures++;
      console.log(`FAIL ${platform.padEnd(10)} ${(err as Error).message.split("\n")[0]}`);
    }
  }
}
console.log(failures === 0 ? "all platforms keep a future post scheduled" : `${failures} platform(s) failed the scheduling check`);
process.exit(failures === 0 ? 0 : 1);
