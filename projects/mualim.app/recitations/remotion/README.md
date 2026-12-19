# Mualim launch film

Remotion project for the mualim.app launch video (`1920x1080 @ 60fps`, 3085 frames, ~51.4s).

## Run

```sh
bunx remotion studio        # http://localhost:3000
```

Open the `MualimLaunch` composition (`http://localhost:3000/MualimLaunch`).

## Architecture

- `src/timeline.ts` - single source of truth for all 60fps scene lengths, transition overlaps, and audio offsets
- `src/Launch.tsx` - 9-scene `<TransitionSeries>` with `focusPull`, `whipPan`, `pushThrough`, `lightLeak`, `lensZoom`, `zod` + `@remotion/zod-types` Studio parameters, and `@remotion/preload`
- `src/Root.tsx` - parameterized `<Composition>` with `calculateMetadata` hydrating live word-by-word timings from `cdn.mualim.app`
- `src/data/recitation.ts` + `src/lib/protobufTimingParser.ts` - real `cdn.mualim.app` Opus streams (`96:1` and `1:1` across 3 reciters) and binary `.pb?v=2` protobuf word timestamps
- `src/scenes/Opening.tsx` - `FirstLight` cold open, Al-Alaq `96:1` word-by-word Mushaf card (`Uthmani-Hafs` COLRv1 + GSAP + `@remotion/rough-notation` + `TrimBurst`), and `RollingNumber` library stats
- `src/scenes/Library.tsx` - real 3-reciter comparison (`Mishary Alafasy`, `Ahmad Alnufais`, `Mahmoud Al-Husary`) with `@remotion/media-utils` `LiveAudioVisualizer`, `FlowField`, `PerWordCrossfade`, `SimulatedCursor`, and Hifz memorization
- `src/scenes/Align.tsx` - `RingAlign` lock-in beat
- `src/scenes/Study.tsx` - meaning search (`@remotion/rough-notation` `<Highlight>`) + Hadith `RollingNumber` shelf + GSAP offline pack builder
- `src/scenes/Closing.tsx` - calligraphic `LogoMark` sheen, `TrimBurst`, `@remotion/mac-cursors` CTA pointer, and WebGL2 `GoldLightLeakOverlay`
- `src/audio/Soundtrack.tsx` - `@remotion/media` `<Audio>` tracks with auto-ducked music bed, live `cdn.mualim.app` recitations, and 60+ precision SFX cues

## Fonts

`src/fonts.ts` + `src/index.css`:
- `Fraunces`, `Inter`, and `JetBrains Mono` loaded via `@remotion/google-fonts`
- `Uthmani-Hafs`, `Uthmani-Hafs-Bold`, and `Lateef` loaded via `@remotion/fonts` gated behind `delayRender`
- Explicit `@font-palette-values` (`--quran-cream`, `--quran-gold`) override `Uthmani-Hafs`'s COLRv1 CPAL palette so Quranic Arabic renders in crisp cream and gold on dark emerald

## Sound

120 SFX files in `public/audio/pack` from Mixkit, Kenney CC0 (via SoundCN), and Remotion official SFX (`public/audio/pack/LICENSES.md`).
