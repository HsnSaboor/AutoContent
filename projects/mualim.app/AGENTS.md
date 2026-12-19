# mualim.app

Rules for every automation of the Mualim app in this repo.

## Source of truth

- The app lives in `~/code/Mualim-Quran` (private). Never edit it from here.
- `catalog/` is generated from it:
  `MUALIM_APP_DIR=~/code/Mualim-Quran bun scripts/build-catalog.ts`.
  Commit the regenerated catalogs; CI never regenerates them.
- Brand assets and fonts are kept in the repo (public).

## Zernio / social

- Use `smc` only - never the Zernio MCP server or the raw Zernio API.
  Load `social-media-index`, then `social-media-cli`, then `zernio-via-smc`;
  read the matching `zernio-*` skill only for exact request fields.
- Six platforms sit behind three free workspaces, two accounts each:
  `mualim` (Instagram, Facebook), `mualim-2` (TikTok, Pinterest),
  `mualim-3` (YouTube, Threads). `smc group` joins them into one logical
  account and `smc analytics mualim` reads them together.
- Workspace keys are Actions secrets (`ZERNIO_KEY_MUALIM*`). Never print them.
- Audio CDN URLs are signed at render time with `AUDIO_SIGN_SECRET`.

## Boundaries

Ask first: connecting or removing a platform account, changing the workspace
pairing, rotating a Zernio key.

Never: call Zernio outside `smc`, or commit a workspace key.
