# Mualim video design system

The single source of truth for every Remotion video in this repo. Read this and
`videos/mualim-launch/src/ds/` before inventing a color, a size or an easing.

Status: v1, light-first. Owner: Saboor.

## Brand

Mualim is a Quran reading app. Paper, ink, one green and one gold. The voice is
calm, editorial and premium: a well printed book that moves. Never a startup ad.

## Canvas

- 1920 x 1080 (16:9) and 1080 x 1920 (9:16). Always 1080p, never lower or higher.
- 30 fps. All durations below are frames at 30 fps.
- 16:9 safe area: 120 px sides, 96 px top and bottom.
- 9:16 safe area: the union of the Instagram Reels, TikTok and YouTube Shorts
  chrome. Keep content inside x 60 to 930 and y 250 to 1420 (870 x 1170).
  Nothing important goes in the top 250, the bottom 500 or the right 150.
- Build both cuts from one scene component. Branch on `useVideoConfig()`, never
  fork the copy.

## Color

Tokens in `ds/tokens.ts` as `color`. Use tokens, never raw hex.

Light is the default surface:

| Token | Value | Use |
|---|---|---|
| `paper` | #f6f2ea | page ground, warm off white |
| `paperHigh` | #fbf8f2 | cards |
| `paperSunken` | #ece6da | vignette, wells |
| `ink` | #12130f | primary text |
| `inkSoft` | #3a3d36 | body copy |
| `muted` | #6b6f66 | meta, secondary |
| `green` | #123a31 | brand, labels, active Quran word |
| `greenMid` | #1d5a4a | secondary green |
| `greenSoft` | #e3ece6 | green tint fills |
| `gold` | #b07a22 | accent on paper: rules, references, one word |
| `goldLight` | #e3b45e | accent on dark surfaces, glows |
| `goldSoft` | #f3e8d2 | gold tint fills |

Dark moments (logo stings, end cards) use `dark`, `darkDeep`, `darkGreen`,
`darkCream`, `darkMuted`.

Rules:

- The ground is a shade of off white, never #fff.
- Gold covers under about 10 percent of a frame. On paper use `gold`, not
  `goldLight` (contrast).
- One accent per scene. Green is the brand, gold marks a single thing.
- Never gold text on paper at small sizes; never cream on paper.

## Type

| Role | Family | Size | Notes |
|---|---|---|---|
| Display XL | Inter 600 | 132 | hero words |
| Display L | Inter 600 | 96 | section titles |
| Display M | Inter 600 | 72 | card titles |
| Serif L / M | Fraunces 400 italic | 96 / 64 | special words only |
| Body L | Inter 400 | 30 | lede, 60 chars per line |
| Body M | Inter 400 | 26 | support |
| Meta | Inter 500 | 22 | uppercase, 0.26em |
| Eyebrow | Inter 600 | 20 | uppercase, 0.42em, green |
| Quran | Uthmani-Hafs | 96 to 124 | always with a reference or gloss |
| Surah name | Surahs (app font) | 56+ | `font.surah` |
| Juz name | JuzNames (app font) | 56+ | `font.juz` |

- Main voice is sans (Inter). Serif (Fraunces italic) is only for one special or
  highlighted word per headline, in green or gold.
- Quran text is always Uthmani-Hafs, the same face as the app. Never set a
  verse in a QCF V4 page font (p1, p597): those are glyph-coded per mushaf page
  and arbitrary words come out as the wrong glyphs.
- Translation language faces shipped by the app: Lateef, Nastaleeq-Hafs,
  IndoPak, Indonesian-Misbah. Use the matching face when a language is shown.
- Latin faces load from `@fontsource`; Arabic and the surah/juz faces load from
  `public/fonts` through `@remotion/fonts` in `src/fonts.ts`.

## Copy

Write for someone who wants to read the Quran, not for an engineer.

- Say what the viewer gets: "Read, listen, memorize."
- Never mention the stack, the renderer, frames, codecs, APIs, bundlers or how
  the video was built.
- No em dashes. No "unlock", "elevate", "seamless", "revolutionary".
- Numbers are real and sourced from the app, never rounded up.

## Spacing and shape

- 8 px scale: 8, 16, 24, 32, 48, 64, 96, 128 (`space.1` to `space.8`).
- Radius: `chip` 12, `panel` 22, `card` 30, `pill` 999.
- Cards: hairline border plus a soft warm shadow, never a hard drop shadow.
- Hairline rules are 1 to 2 px in gold.

## Grounds

- `GridBackdrop`: warm paper plus a fine grid that fades toward the edges.
  The standard grid is `cell` 60, `strength` 0.5. `lattice` adds the
  eight-fold pattern. Use 30 only for detail screens, 90 for airy ones.
- Use a patterned ground on some screens, not all. Alternate plain paper,
  grid, grid plus lattice, and a dark moment.
- Installed remocn pattern beds: `truchet-flip`, `topo-lines`, `pattern-tile`,
  `flow-field`. Prefer them before drawing a new one. They render for the full
  1920x1080 frame, so a small specimen must scale a full-size wrapper, never
  just clip them.
- `PhoneFrame` in `ds/components.tsx` holds screen recordings (1179 x 2556,
  dynamic island, titanium body).

## Motion

`motion.ease`: `out` (0.22, 1, 0.36, 1) for entrances, `inOut` (0.65, 0, 0.35, 1)
for swaps and camera moves, `snap` (0.16, 1, 0.3, 1) for weighted landings.
`motion.duration`: `fast` 12, `base` 24, `slow` 40, `hold` 60.

- Animate `transform` and `opacity` only.
- Multi-stop motion goes through `keyframes()` in `src/lib/keyframes.ts`.
- Every scene enters within 20 frames and settles by its midpoint.
- Headlines reveal with a mask, body copy may fade.
- Deterministic only: `random(seed)` from Remotion, never `Math.random()`.
- Prefer a prebuilt transition (`@remotion/transitions`, remocn `whip-pan`)
  over a hand-rolled wipe.

## Audio and voice

- Music and effects are placed by absolute frame in `src/audio/Soundtrack.tsx`.
- SFX come from the Mixkit free pack in `public/audio/pack`, plus `@remotion/sfx`.
- Narration is Deepgram Aura TTS (`aura-2-orion-en`, male, is the default
  marketing voice), 48 kHz WAV,
  cached in `public/tts/` as `<name>.wav` plus a `<name>.json` sidecar holding
  the text, model and ffprobe duration. Never re-generate a cached line.
- Scene length follows the narration duration, never the reverse.
- The brand is always spoken as "Mu-ah-lim" (owner-approved, take 03 of
  eight auditioned). Aura reads "Mualim" as "muleem" otherwise. The same
  spelling is used in every script, and `ctaVoice.ts` records why.
- Nasheeds only from licensed or CC0 sources, low in the mix and only under
  selected scenes. None are cleared yet, so films run on the score for now.

## Composition

- One scene per component in `src/scenes/`, joined with `TransitionSeries`.
- Scene length comes from `src/timeline.ts`, never hardcoded in the scene.
- Every editable string is an `Interactive` element with a `name`.
- Sound is placed by absolute frame in `src/audio/Soundtrack.tsx`.
- Reuse before building: remocn components first, then `@remotion/*`, then ours.

## Component inventory

`src/ds/components.tsx`: `Canvas`, `GridBackdrop`, `Eyebrow`, `Display`,
`Highlight`, `Body`, `Meta`, `GoldRule`, `GlassCard`, `Pill`, `StatBlock`,
`QuranLine`, `LogoLockup`, `PhoneFrame`, `CaptionBar`.

`src/components/Atmosphere.tsx`: `Girih`, `Grain`, `Vignette`, `Glow`, `Rule`.

Compositions: `DesignSystem` (16:9) and `DesignSystemVertical` (9:16) in
`src/scenes/DesignSystem.tsx`.

## Adding to the system

1. Change `ds/tokens.ts` first, then the tables above.
2. Build the component in `ds/components.tsx` from tokens.
3. Add a specimen to `DesignSystem` so it is reviewable.
4. Only then use it in a film.
