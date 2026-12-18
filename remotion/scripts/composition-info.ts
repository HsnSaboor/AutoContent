/**
 * Print one composition's duration and dimensions as JSON, for CI planning.
 * Usage: bun scripts/composition-info.ts <composition-id>
 */
import { join } from "node:path";
import { bundle } from "@remotion/bundler";
import { getCompositions } from "@remotion/renderer";

const id = process.argv[2];
if (!id) throw new Error("usage: bun scripts/composition-info.ts <composition-id>");

const serveUrl = await bundle({ entryPoint: join(import.meta.dir, "../src/index.ts") });
const compositions = await getCompositions(serveUrl);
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
