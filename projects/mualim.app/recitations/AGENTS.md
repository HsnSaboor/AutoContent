# recitations

The Quran recitation video group for mualim.app (Remotion renders, Zernio posts).

## Content

- **Shorts are 9:16, longs are 16:9.** No other aspect per kind.
- Longs go only to YouTube, Facebook, Instagram and Pinterest, and only when the
  duration fits the platform (Instagram/Pinterest 15 min). TikTok and Threads are
  shorts-only - skip the long there, never substitute an extra short.
- **No footnotes**, never displayed.
- **No Mishary or Ahmad Al-Nufais on YouTube** (Content ID claims). The list is
  `../../catalog/platformExclusions.json`; other platforms are unaffected.
- Longs with translation audio only for translations whose text and audio cover
  all 6,236 ayat.
- Priority order (top to bottom): translation-audio variants, then reciter
  order (`catalog/reciters.json`), then range popularity
  (`catalog/popularRanges.json`), then surah/ayah.

## Daily shape

- 5 posts per platform per day: 4 shorts + 1 long where the long fits,
  otherwise 5 shorts.
- UTC slots 12, 14, 16, 20 for shorts; the long at 18:00.
- A clip is posted at most once per platform. `state/` plus the job key is the
  dedupe record; Zernio's own duplicate guard only lasts 24 h.

## Posting gate

- Posting needs BOTH the repo variable `POSTING_ENABLED=true` and a dispatch
  that enables posting. Everything else is a dry run (renders, artifacts,
  local `smc drafts`).
- Never delete a platform post, reset a cursor or edit `state/` without asking.
  The cursor advances only after a posted batch.

## Commands

Run from this folder unless noted.

```bash
bun scripts/next-jobs.ts --mode=mixed --offset=0     # queue
cd remotion && bun run lint                          # eslint + tsc gate
bun scripts/collect.ts --days=30                     # analytics report
bun scripts/schedule-check.ts --media=<url>          # per-platform scheduling
```

Workflows for this group: `daily`, `post`, `recitations`, `recitations-long`,
`render`, `collect`.

## Notes

- `remotion/public/cache/` is fetched from the CDN at render time, never committed.
- Renders are CPU-bound; GPU flags are irrelevant here.
- **Scenic backgrounds (`--background=scenic`, default)**: `build-clip.ts` resolves the exact ayah range in `../../catalog/scenic/quran-topics.json` (100% coverage across all 114 surahs / 6,236 ayahs), selects a unique non-repeating sequence from `../../catalog/scenic/clips.jsonl.gz` (Tier 1 Pixabay + Tier 2 NASA/Wikimedia/Internet Archive), and stitches one local `bg-<aspect>.mp4` via `ffmpeg` for `ScenicStage.tsx` (falls back to `BlackStage` if unavailable).
- Catalog refresh & release tarball (`scenic-catalog-v1`) runs on GitHub Actions via `.github/workflows/harvest-scenic-catalog.yml` (`PIXABAY_API_KEY` secret) and is verified by `bun ../../scripts/verify-scenic-catalog.ts`.
