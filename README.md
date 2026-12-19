# AutoContent

Automated content for our apps: one repo, a folder per product, and inside each
product one folder per automation group. Rendering runs on GitHub-hosted
runners, so no machine of ours has to be online.

## Layout

```
projects/
  mualim.app/
    catalog/            Shared Mualim catalogs (surahs, reciters,
                        translation audio, translations, popular ranges,
                        platform exclusions)
    design.md           Video design system
    scripts/            build-catalog.ts (regenerates catalog/ from the app)
    recitations/        The "recitations" automation group
      remotion/         Remotion project (compositions, fonts, brand)
      scripts/          next-jobs.ts, publish.ts, collect.ts, schedule-check.ts
      state/            Queue cursors, rendered log, last-daily guard
.github/
  actions/setup-smc/    Builds smc and configures the Zernio workspaces
  workflows/            daily, post, recitations, recitations-long,
                        render, collect
```

The app itself stays in its own repo (`Mualim-Quran`); the catalog is generated
from it with `MUALIM_APP_DIR=~/code/Mualim-Quran bun projects/mualim.app/scripts/build-catalog.ts`.

## Recitations automation

- **Shorts** - 9:16, an ayah or a popular range, posted to every platform.
- **Longs** - 16:9, a whole surah, only where the platform's duration limit
  allows it (YouTube, Facebook, Instagram, Pinterest). TikTok and Threads are
  shorts-only. Longs with translation audio only for translations whose text
  and audio cover all 6,236 ayat.
- **Priority** - translation-audio variants first, then reciter order, then
  range popularity, then surah/ayah order. The cursor is committed after each
  posted batch and `state/` makes the queue idempotent.
- **Daily shape** - 5 posts per platform per day (4 shorts + 1 long, or 5
  shorts), slots 12/14/16/18/20 UTC, long at 18:00.

## Zernio

Posting goes through `smc` only (never the Zernio MCP or raw API). Six
platforms sit behind three free workspaces, two accounts each:

| Profile | Platforms |
|---|---|
| `mualim` | Instagram, Facebook |
| `mualim-2` | TikTok, Pinterest |
| `mualim-3` | YouTube, Threads |

`smc group` makes them one logical account, and `smc analytics mualim` reads
all six platforms in one table.

## Secrets

- `AUDIO_SIGN_SECRET` - signs cdn.mualim.app audio URLs at render time.
- `ZERNIO_KEY_MUALIM`, `ZERNIO_KEY_MUALIM_2`, `ZERNIO_KEY_MUALIM_3` - one per workspace.

## Commands

```bash
# queue
bun projects/mualim.app/recitations/scripts/next-jobs.ts --mode=mixed --offset=0

# one clip (from the Remotion project)
cd projects/mualim.app/recitations/remotion
bun scripts/build-clip.ts --surah=2 --from=255 --to=255 \
  --reciter=mishari-rashid-al-afasy-murattal \
  --translation=english-saheeh-international --audio=text

# render through Actions
gh workflow run recitations.yml -f mode=shorts -f count=1 -f offset=0
gh run watch
```
