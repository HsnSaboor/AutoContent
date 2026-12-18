# Mualim-Content

Automated Quran recitation videos: Remotion compositions, a content catalog,
and GitHub Actions that render them. No render machine is required - the
public repo's Actions minutes are the compute.

## Layout

```
remotion/            Remotion project (compositions, fonts, brand assets)
catalog/             popularRanges.json and the priority lists
.github/workflows/   render.yml (dry run: render + artifact, never posts)
```

## What gets produced

Two shapes per clip:

- **Short** - 9:16, one ayah or a popular ayah range, posted to every platform.
- **Long** - 16:9, a whole surah, posted only where the platform's duration
  limit allows it (YouTube, Facebook, Instagram, Pinterest). TikTok and Threads
  are shorts-only.

Each clip is `Arabic recitation + translation text`, optionally with the
translation's own narration audio. Longs with translation audio are produced
only for translations whose text and audio cover all 6,236 ayat.

## Priority order (top to bottom)

1. Translation-audio variants before text-only variants.
2. Reciter order from the app's `TOP_RECITER_SLUGS`.
3. Range popularity (`catalog/popularRanges.json`, 420 ranges over 114 surahs).
4. Surah and ayah order.

A committed cursor plus `state/posted.jsonl` make the queue idempotent: a clip is
never posted twice to the same platform.

## Daily shape

Per platform 5 posts/day: 4 shorts + 1 long where the long fits, otherwise 5
shorts. With six platforms that is about 40 publishes/day, far below every
platform cap (TikTok 15/day, Instagram 100, Facebook/Threads 250, Pinterest 25,
YouTube API 6 uploads/day). Preferred UTC slots: 12:00, 14:00, 16:00, 18:00,
20:00.

## Zernio

Posts go through `smc` (Zernio CLI), never the Zernio MCP or raw API. Six
platforms are split across three free workspaces, two accounts each:

| Profile | Platforms |
|---|---|
| `mualim` | Instagram, Facebook |
| `mualim-2` | TikTok, Pinterest |
| `mualim-3` | YouTube, Threads |

## Secrets

- `AUDIO_SIGN_SECRET` - signs cdn.mualim.app audio URLs at render time.
- `ZERNIO_*` - one API key per workspace (posting workflow only).

Quran text comes from the toon API, audio from cdn.mualim.app; nothing
copyrighted is stored in this repo. Brand assets and fonts live in
`remotion/public`.

## Render a dry run

Actions -> Render (dry run) -> Run workflow, or:

```bash
gh workflow run render.yml -f compositions=Surah1-en-text-916
gh run watch
gh run download <run-id> -D renders
```

Nothing is posted by this workflow.
