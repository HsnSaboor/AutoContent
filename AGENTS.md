# AutoContent - agent guide

Content factory for our apps: one folder per product, one folder per automation
group inside it. This file is the always-loaded orientation; load a skill when a
task needs depth (see the routing table below).

## What lives here

```
projects/
  mualim.app/
    catalog/            Shared catalogs generated from the Mualim-Quran app:
                        surahs, reciters, translation audio, translations,
                        popular ranges, platform exclusions
    design.md           Video design system
    scripts/            build-catalog.ts (local only; CI never runs it)
    recitations/        The "recitations" automation group
      remotion/         Remotion project: compositions, fonts, brand assets
      scripts/          next-jobs, publish, collect, schedule-check, lib/
      state/            Queue cursors, rendered log, last-daily guard
.github/
  actions/setup-smc/    Builds smc from source and configures the workspaces
  workflows/            daily, post, recitations, recitations-long, render, collect
```

The app itself lives in `~/code/Mualim-Quran`; never edit it from this repo.

## Commands

Run from the repo root unless noted.

```bash
# queue (next jobs, no side effects)
bun projects/mualim.app/recitations/scripts/next-jobs.ts --mode=mixed --offset=0

# video gates (must pass before pushing)
cd projects/mualim.app/recitations/remotion && bun run lint   # eslint + tsc

# render one clip on GitHub
gh workflow run recitations.yml -f mode=shorts -f count=1 -f offset=0
gh run watch

# daily dry run (renders, never posts)
gh workflow run daily.yml -f post=false -f force=true

# post dry run (local drafts only)
gh workflow run post.yml -f run_id=<recitations-run-id> -f dry_run=true

# analytics report
bun projects/mualim.app/recitations/scripts/collect.ts --days=30
```

The catalog is regenerated locally, never in CI:
`MUALIM_APP_DIR=~/code/Mualim-Quran bun projects/mualim.app/scripts/build-catalog.ts`.

## Rules

- **Zernio only through `smc`** - never the Zernio MCP server or the raw API. The
  six platforms sit behind three workspaces (`mualim`, `mualim-2`, `mualim-3`),
  joined into one logical account with `smc group`.
- **Never post unless both hold**: the repo variable `POSTING_ENABLED` is `true`
  and the run was dispatched with posting enabled. Default dispatches only draft.
- **Never reset or force-push `state/`** - the cursor only advances after a posted
  batch, and a clip is posted once per platform. Recovering state is a deliberate,
  explained commit.
- **Shorts are 9:16, longs are 16:9.** Longs go only to YouTube, Facebook,
  Instagram and Pinterest, and only when the duration fits the platform.
- **No footnotes** in any video. No Mishary on YouTube (Content ID); the list is
  `platformExclusions.json`.
- **Priority is data, not prose**: translation-audio first, then reciter order,
  then range popularity, then surah/ayah.
- **Secrets never go in logs or files**: `AUDIO_SIGN_SECRET` and the three
  `ZERNIO_KEY_*` are Actions secrets. This repo is public - everything committed
  is public.
- No n8n, no R2 or paid storage: renders run on GitHub-hosted runners and media
  goes straight to Zernio.

## Skills - load, do not duplicate

| Task | Skill |
|---|---|
| Any Zernio/social task | `social-media-cli`, then `zernio-via-smc` |
| Zernio routing overview | `social-media-index` |
| Exact Zernio fields for a platform | the relevant `zernio-*` skill |
| Remotion composition or render work | `remotion-video-projects`, `remotion-index`, then the specific `remotion-*` skill |
| TTS / STT / captions | `deepgram` |
| UI or visual design review | `impeccable` (and `hallmark` for marketing surfaces) |
| Cloudflare/DNS/Worker work | `wrangler`, `cloudflare` |
| Payments (Creem) | `creem-api` |

## Boundaries

Always: read the workflow and script before changing it; keep a clip's job key
stable; run the video gates before pushing; leave a run's evidence (artifact or
log) when you claim something rendered.

Ask first: enabling posting, deleting platform posts, changing `state/`,
rotating secrets, changing a workflow's trigger or schedule.

Never: post from a local machine, commit `public/cache/` or `.env`, print API
keys, bypass `smc`, or edit `Mualim-Quran` from here.
