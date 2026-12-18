// Synthesizes male Deepgram Aura-2 voiceover clips into the content-addressed cache,
// measures exact ffprobe durations, runs Nova-3 STT for @remotion/captions word timings,
// copies clips into public/audio/tts/, and writes src/data/voiceover.ts.
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TTS_PUBLIC_DIR = join(ROOT, "public", "audio", "tts");
const CACHE_DIR = join(homedir(), ".cache", "mualim-tts");
const OUTPUT_TS = join(ROOT, "src", "data", "voiceover.ts");

const VOICE_MODEL = "aura-2-odysseus-en";
const ENCODING = "linear16";
const CONTAINER = "wav";
const SAMPLE_RATE = 48000;
const SPEED = "1.0";

type ScriptCue = {
  id: string;
  scene:
    | "coldOpen"
    | "reader"
    | "numbers"
    | "audio"
    | "hifz"
    | "align"
    | "search"
    | "offline"
    | "endCard";
  text: string;
};

const CUES: ScriptCue[] = [
  {
    id: "vo-01-intro",
    scene: "coldOpen",
    text: "Meet Mu-ah-lim. Read, memorize, and understand the Quran.",
  },
  {
    id: "vo-02-reader",
    scene: "reader",
    text: "Tap any Arabic word for its gloss, root, and exact recitation timing.",
  },
  {
    id: "vo-03-library",
    scene: "numbers",
    text: "Three hundred twelve translations. One hundred thirty-five tafsirs. One hundred twenty-seven reciters, free for everyone.",
  },
  {
    id: "vo-04-audio",
    scene: "audio",
    text: "Compare up to three reciters side by side on every ayah.",
  },
  {
    id: "vo-05-hifz",
    scene: "hifz",
    text: "Memorize progressively. Cover words while keeping diacritic markers, and review on your own schedule.",
  },
  {
    id: "vo-06-align",
    scene: "align",
    text: "Built for deep study.",
  },
  {
    id: "vo-07-search",
    scene: "search",
    text: "Search any verse by meaning, topic, or root, alongside forty-five complete hadith collections.",
  },
  {
    id: "vo-08-offline",
    scene: "offline",
    text: "Download offline packs once, and study anywhere with zero signal.",
  },
  {
    id: "vo-09-closing",
    scene: "endCard",
    text: "Start now at Mu-ah-lim dot app. Free, private, with no install and no ads.",
  },
];

type CaptionItem = {
  text: string;
  startMs: number;
  endMs: number;
  timestampMs: number | null;
  confidence: number | null;
};

type CachedSidecar = {
  id: string;
  scene: ScriptCue["scene"];
  model: string;
  text: string;
  durationSec: number;
  transcript: string;
  captions: CaptionItem[];
};

function readDeepgramKey(): string {
  const cfgPath = join(homedir(), ".config", "smc", "deepgram.toml");
  const raw = readFileSync(cfgPath, "utf8");
  const parsed = Bun.TOML.parse(raw) as {
    default?: string;
    keys?: Record<string, { api_key?: string; key?: string }>;
  };
  const section = parsed.default ?? "primary";
  const entry = parsed.keys?.[section];
  const apiKey = entry?.api_key ?? entry?.key;
  if (!apiKey) {
    throw new Error(
      `Could not locate Deepgram api_key for [${section}] in ${cfgPath} (keys present: ${Object.keys(parsed.keys ?? {}).join(", ")})`,
    );
  }
  return apiKey;
}

function cacheHash(text: string): string {
  return createHash("sha256")
    .update(`${VOICE_MODEL}|${ENCODING}|${SAMPLE_RATE}|${SPEED}|${text}`)
    .digest("hex")
    .slice(0, 20);
}

function probeDurationSec(wavPath: string): number {
  const out = execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      wavPath,
    ],
    { encoding: "utf8" },
  ).trim();
  const dur = Number.parseFloat(out);
  if (!Number.isFinite(dur) || dur <= 0) {
    throw new Error(`Invalid ffprobe duration for ${wavPath}: ${out}`);
  }
  return Number(dur.toFixed(3));
}

async function synthesizeTts(
  apiKey: string,
  text: string,
): Promise<Uint8Array> {
  const url = `https://api.deepgram.com/v1/speak?model=${VOICE_MODEL}&encoding=${ENCODING}&container=${CONTAINER}&sample_rate=${SAMPLE_RATE}`;
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Token ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text }),
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Deepgram TTS ${resp.status}: ${errText}`);
  }
  return new Uint8Array(await resp.arrayBuffer());
}

type DeepgramWord = {
  word: string;
  punctuated_word?: string;
  start: number;
  end: number;
  confidence?: number;
};

type DeepgramListenResult = {
  results?: {
    channels?: Array<{
      alternatives?: Array<{
        transcript?: string;
        words?: DeepgramWord[];
      }>;
    }>;
  };
};

function normalizeCaptionToken(raw: string): string {
  return raw
    .replace(/\b(?:Mullim|Mu['’]all?im|Mu['’]?ah-?lim|Muallime?)\b/gi, (m) =>
      m[0] === m[0]?.toUpperCase() ? "Mualim" : "mualim",
    )
    .replace(/\b(?:moelim|muallime?)\.app\b/gi, "mualim.app")
    .replace(/\baya\b/gi, (m) =>
      m[0] === m[0]?.toUpperCase() ? "Ayah" : "ayah",
    );
}

async function transcribeWav(
  apiKey: string,
  wavBytes: Uint8Array,
): Promise<{ transcript: string; captions: CaptionItem[] }> {
  const url =
    "https://api.deepgram.com/v1/listen?model=nova-3&smart_format=true&punctuate=true";
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Token ${apiKey}`,
      "Content-Type": "audio/wav",
    },
    body: Buffer.from(wavBytes),
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Deepgram STT ${resp.status}: ${errText}`);
  }
  const data = (await resp.json()) as DeepgramListenResult;
  const alt = data.results?.channels?.[0]?.alternatives?.[0];
  const transcript = normalizeCaptionToken(alt?.transcript?.trim() ?? "");
  const words = alt?.words ?? [];
  const captions: CaptionItem[] = words.map((w, idx) => {
    const startMs = Math.round(w.start * 1000);
    const endMs = Math.max(startMs + 40, Math.round(w.end * 1000));
    const display = normalizeCaptionToken((w.punctuated_word ?? w.word).trim());
    return {
      text: idx === 0 ? display : ` ${display}`,
      startMs,
      endMs,
      timestampMs: Math.round((startMs + endMs) / 2),
      confidence:
        typeof w.confidence === "number"
          ? Number(w.confidence.toFixed(4))
          : null,
    };
  });
  return { transcript, captions };
}

async function main(): Promise<void> {
  mkdirSync(CACHE_DIR, { recursive: true });
  mkdirSync(TTS_PUBLIC_DIR, { recursive: true });
  const apiKey = readDeepgramKey();
  const manifest: Array<CachedSidecar & { src: string }> = [];

  for (const cue of CUES) {
    const hash = cacheHash(cue.text);
    const cachedWav = join(CACHE_DIR, `${hash}.wav`);
    const cachedMeta = join(CACHE_DIR, `${hash}.json`);
    const publicRel = `audio/tts/${cue.id}.wav`;
    const publicAbs = join(ROOT, "public", publicRel);

    let sidecar: CachedSidecar;
    if (existsSync(cachedWav) && existsSync(cachedMeta)) {
      const loaded = JSON.parse(
        readFileSync(cachedMeta, "utf8"),
      ) as CachedSidecar;
      sidecar = {
        ...loaded,
        transcript: normalizeCaptionToken(loaded.transcript),
        captions: loaded.captions.map((c) => ({
          ...c,
          text: normalizeCaptionToken(c.text),
        })),
      };
      console.log(
        `[cache hit] ${cue.id} (${sidecar.durationSec}s, ${sidecar.captions.length} words): "${sidecar.transcript}"`,
      );
    } else {
      const wavBytes = await synthesizeTts(apiKey, cue.text);
      writeFileSync(cachedWav, wavBytes);
      const durationSec = probeDurationSec(cachedWav);
      const { transcript, captions } = await transcribeWav(apiKey, wavBytes);
      sidecar = {
        id: cue.id,
        scene: cue.scene,
        model: VOICE_MODEL,
        text: cue.text,
        durationSec,
        transcript,
        captions,
      };
      writeFileSync(cachedMeta, JSON.stringify(sidecar, null, 2));
      console.log(
        `[generated] ${cue.id} (${durationSec}s, ${captions.length} words): "${transcript}"`,
      );
    }

    copyFileSync(cachedWav, publicAbs);
    manifest.push({ ...sidecar, src: publicRel });
  }

  const tsLines = [
    `import type { Caption } from "@remotion/captions";`,
    ``,
    `export type VoiceoverSceneId =`,
    `  | "coldOpen"`,
    `  | "reader"`,
    `  | "numbers"`,
    `  | "audio"`,
    `  | "hifz"`,
    `  | "align"`,
    `  | "search"`,
    `  | "offline"`,
    `  | "endCard";`,
    ``,
    `export type VoiceoverCue = {`,
    `  id: string;`,
    `  scene: VoiceoverSceneId;`,
    `  model: string;`,
    `  src: string;`,
    `  text: string;`,
    `  transcript: string;`,
    `  durationSec: number;`,
    `  captions: Caption[];`,
    `};`,
    ``,
    `export const VOICEOVER_CUES: Record<VoiceoverSceneId, VoiceoverCue> = {`,
    ...manifest.map(
      (item) =>
        `  ${item.scene}: ${JSON.stringify(
          {
            id: item.id,
            scene: item.scene,
            model: item.model,
            src: item.src,
            text: item.text,
            transcript: item.transcript,
            durationSec: item.durationSec,
            captions: item.captions,
          },
          null,
          2,
        )
          .split("\n")
          .map((l, idx) => (idx === 0 ? l : `  ${l}`))
          .join("\n")},`,
    ),
    `};`,
    ``,
    `export const VOICEOVER_LIST: VoiceoverCue[] = Object.values(VOICEOVER_CUES);`,
    ``,
  ];

  writeFileSync(OUTPUT_TS, tsLines.join("\n"));
  console.log(`\nWrote ${OUTPUT_TS} (${manifest.length} cues).`);
}

await main();
