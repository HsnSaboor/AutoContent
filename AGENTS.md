# AutoContent - agent guide

Content factory for our apps: one folder per product under `projects/`, one
folder per automation group inside it. This file covers the repo as a whole;
each project and group has its own `AGENTS.md` with the rules that only apply
there. Read the nearest one before touching a project.

## Layout

```
projects/
  mualim.app/           product folder
    AGENTS.md           rules for every Mualim automation
    catalog/            shared catalogs
    design.md
    scripts/
    recitations/        one automation group
      AGENTS.md         rules for this group only
      remotion/         Remotion project
      scripts/
      state/
.github/
  actions/setup-smc/    shared CI action
  workflows/            CI for the groups
```

Adding an automation = a new folder under a product with its own `AGENTS.md`
and a thin workflow. Don't clone rules into the root file.

## Working here

- Keep each rule in the most specific file: repo conventions here, product
  rules in `projects/<app>/AGENTS.md`, group rules in the group's `AGENTS.md`.
- This is a public repo: everything committed is public. Secrets are Actions
  secrets and are never printed or committed.
- Don't edit other repos from here (the apps live in their own checkouts).
- Run the gates of the project you touched before pushing.
- Never force-push or reset shared state.
- Compute belongs on GitHub Actions; nothing should depend on a local machine
  being online.

## Skills

Load a skill for depth. AGENTS.md files route to skills, they don't duplicate
them.

| Task | Skill |
|---|---|
| Remotion composition or render work | `remotion-video-projects`, `remotion-index`, then the specific `remotion-*` skill |
| TTS / STT / captions | `deepgram` |
| UI or visual design | `impeccable` (`hallmark` for marketing surfaces) |
| Cloudflare / DNS / Workers | `wrangler`, `cloudflare` |
| Payments | `creem-api` |

Social/Zernio routing lives in `projects/mualim.app/AGENTS.md`.

## Boundaries

Always: read the workflow and scripts before changing them; keep job keys
stable; leave evidence (artifact or log) when you claim something ran.

Ask first: changing a workflow's trigger or schedule, rotating secrets,
deleting platform content, changing shared state.

Never: commit `.env` or media caches, print API keys, force-push, or edit
another repo from here.
