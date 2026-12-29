/**
 * Print one composition's duration and dimensions as JSON, for CI planning.
 * Usage: bun scripts/composition-info.ts <composition-id> [props.json]
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { bundle, type WebpackOverrideFn } from "@remotion/bundler";
import { getCompositions } from "@remotion/renderer";
import { enableTailwind } from "@remotion/tailwind-v4";
import { clipDuration, type ClipProps } from "../src/recitation/RecitationClip";

const id = process.argv[2];
if (!id) throw new Error("usage: bun scripts/composition-info.ts <composition-id> [props.json]");
const propsPath = process.argv[3];
const inputProps = propsPath ? (JSON.parse(readFileSync(propsPath, "utf8")) as Record<string, unknown>) : undefined;

// Fast-path RecitationClip compositions directly without running webpack bundle()
// or headless Chromium — instant (~50ms) and immune to large public/ asset hashing.
if ((id === "RecitationClip-916" || id === "RecitationClip-169") && inputProps && Array.isArray(inputProps.verses)) {
  const is169 = id === "RecitationClip-169";
  console.log(
    JSON.stringify({
      id,
      durationInFrames: clipDuration(inputProps as unknown as ClipProps),
      fps: 30,
      width: is169 ? 1920 : 1080,
      height: is169 ? 1080 : 1920,
    }),
  );
  process.exit(0);
}

// Same webpack additions as remotion.config.ts (Tailwind v4 + the "@" alias).
const webpackOverride: WebpackOverrideFn = (config) => {
  const withTailwind = enableTailwind(config);
  return {
    ...withTailwind,
    resolve: {
      ...withTailwind.resolve,
      alias: {
        ...((withTailwind.resolve as { alias?: object } | undefined)?.alias ?? {}),
        "@": path.join(process.cwd(), "src"),
      },
    },
  };
};

const serveUrl = await bundle({
  entryPoint: path.join(import.meta.dir, "../src/index.ts"),
  webpackOverride,
});
const compositions = await getCompositions(serveUrl, { inputProps });
const composition = compositions.find((c) => c.id === id);
if (!composition) throw new Error(`composition ${id} not found`);

console.log(
  JSON.stringify({
    id: composition.id,
    durationInFrames: composition.durationInFrames,
    fps: composition.fps,
    width: composition.width,
    height: composition.height,
  }),
);
