/**
 * Build the Surah 1 data module from real sources:
 *  - Yasser Al-Dosari recitation clips + 001.pb (word timings, ms)
 *  - Sahih International translation text (toon page 1) + audio pack 001.opus/.pb
 *  - Urdu Maududi (Tafheem-ul-Quran) text + audio pack 001.opus/.pb
 *
 * CDN paths are signed with AUDIO_SIGN_SECRET from the repo .env. The packs are
 * cached under public/cache and cut per verse with ffmpeg.
 *
 * Run: bun scripts/build-surah1.ts
 */
import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const PROJECT = join(import.meta.dir, "..");
const CDN = "https://cdn.mualim.app";
const TOON = "https://cdn.jsdelivr.net/gh/HsnSaboor/quran-api-toon@main";
const CACHE = join(PROJECT, "public/cache");

/** Secrets come from the environment (CI) or a local remotion/.env. */
function readEnvFile(file: string): Record<string, string> {
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, "utf8")
      .split("\n")
      .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
      .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
  );
}
const env = { ...readEnvFile(join(PROJECT, ".env")), ...process.env };
const SECRET = env.AUDIO_SIGN_SECRET;
if (!SECRET) throw new Error("AUDIO_SIGN_SECRET missing (env or remotion/.env)");

const signed = (path: string) => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const sig = createHmac("sha256", SECRET).update(`audio:${path}:${exp}`).digest("hex");
  return `${CDN}/${path}?exp=${exp}&sig=${sig}`;
};

async function download(path: string, dest: string) {
  if (existsSync(dest)) return;
  mkdirSync(join(dest, ".."), { recursive: true });
  const res = await fetch(signed(path));
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
  writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
  console.log("fetched", path, "->", dest);
}

function readVarint(buf: Uint8Array, pos: number): [number, number] {
  let result = 0;
  let shift = 0;
  for (;;) {
    if (pos >= buf.length) throw new Error("truncated varint");
    const byte = buf[pos++]!;
    result |= (byte & 0x7f) << shift;
    if (!(byte & 0x80)) return [result >>> 0, pos];
    shift += 7;
  }
}

function readBytes(buf: Uint8Array, pos: number): [Uint8Array, number] {
  const [len, p] = readVarint(buf, pos);
  return [buf.subarray(p, p + len), p + len];
}

const td = new TextDecoder();

type Seg = { w: number; start: number; end: number; text: string };

/** The pack .pb: #1 surah, #2 total ms, #3 map entries {#1 key, #2 segments}. */
function parsePack(buf: Uint8Array): { totalMs: number; verses: Record<string, Seg[]> } {
  let pos = 0;
  let totalMs = 0;
  const verses: Record<string, Seg[]> = {};
  while (pos < buf.length) {
    let tag: number;
    [tag, pos] = readVarint(buf, pos);
    const field = tag >>> 3;
    const wire = tag & 7;
    if (wire === 0) {
      let v: number;
      [v, pos] = readVarint(buf, pos);
      if (field === 2) totalMs = v;
    } else if (wire === 2) {
      let entry: Uint8Array;
      [entry, pos] = readBytes(buf, pos);
      if (field !== 3) continue;
      let e = 0;
      let key = "";
      const segs: Seg[] = [];
      while (e < entry.length) {
        let eTag: number;
        [eTag, e] = readVarint(entry, e);
        const eField = eTag >>> 3;
        const eWire = eTag & 7;
        if (eWire === 2) {
          let data: Uint8Array;
          [data, e] = readBytes(entry, e);
          if (eField === 1) key = td.decode(data);
          else if (eField === 2) {
            // The verse message holds repeated word messages at field 1.
            let c = 0;
            while (c < data.length) {
              let cTag: number;
              [cTag, c] = readVarint(data, c);
              const cField = cTag >>> 3;
              const cWire = cTag & 7;
              if (cWire !== 2 || cField !== 1) throw new Error(`verse field ${cField}/${cWire}`);
              let wordMsg: Uint8Array;
              [wordMsg, c] = readBytes(data, c);
              let s = 0;
              const seg: Seg = { w: 0, start: 0, end: 0, text: "" };
              while (s < wordMsg.length) {
                let sTag: number;
                [sTag, s] = readVarint(wordMsg, s);
                const sField = sTag >>> 3;
                const sWire = sTag & 7;
                if (sWire === 2) {
                  let d: Uint8Array;
                  [d, s] = readBytes(wordMsg, s);
                  if (sField === 2) seg.text = td.decode(d);
                } else if (sWire === 0) {
                  let v: number;
                  [v, s] = readVarint(wordMsg, s);
                  if (sField === 1) seg.w = v;
                  else if (sField === 3) seg.start = v;
                  else if (sField === 4) seg.end = v;
                } else throw new Error("wire " + sWire);
              }
              segs.push(seg);
            }
          }
        } else if (eWire === 0) {
          let v: number;
          [v, e] = readVarint(entry, e);
          void v;
        } else throw new Error("entry wire " + eWire);
      }
      if (key) verses[key] = segs;
    } else throw new Error("top wire " + wire);
  }
  return { totalMs, verses };
}

const probe = (file: string) =>
  Number(
    execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file])
      .toString()
      .trim(),
  );

function cut(src: string, dest: string, startSec: number, durSec: number) {
  execFileSync("ffmpeg", [
    "-y", "-v", "error",
    "-ss", startSec.toFixed(3),
    "-i", src,
    "-t", durSec.toFixed(3),
    "-c:a", "libopus", "-b:a", "64k",
    dest,
  ]);
  return probe(dest);
}

/** Read `quran[n]{c,v,t,f}:` verse rows, respecting quoted CSV fields. */
function parseQuranToon(text: string): Array<{ c: number; v: number; t: string }> {
  const rows: Array<{ c: number; v: number; t: string }> = [];
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("quran[")) continue;
    const fields: string[] = [];
    let cur = "";
    let quoted = false;
    for (let i = 0; i < trimmed.length; i++) {
      const ch = trimmed[i]!;
      if (ch === "\\" && quoted && i + 1 < trimmed.length) {
        cur += trimmed[++i];
      } else if (ch === '"') {
        quoted = !quoted;
      } else if (ch === "," && !quoted) {
        fields.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
    fields.push(cur);
    const c = Number(fields[0]);
    const v = Number(fields[1]);
    if (c && v) rows.push({ c, v, t: fields[2] ?? "" });
  }
  return rows;
}

async function translationText(slug: string): Promise<Record<string, string>> {
  const res = await fetch(`${TOON}/translations/${slug}/pages/1.toon`);
  if (!res.ok) throw new Error(`toon ${slug} -> ${res.status}`);
  const out: Record<string, string> = {};
  for (const rec of parseQuranToon(await res.text())) {
    const { c, v, t } = rec;
    if (c !== 1 || !v || !t) continue;
    // Footnote markers are not part of the recited sentence.
    out[`1:${v}`] = t
      .replace(/\{\d+\}/g, "")
      .replace(/\s+/g, " ")
      // A space before punctuation would tokenize as its own word and steal a
      // timing slot (the Urdu pack has "ہے .").
      .replace(/\s+([.,!?;:،؛۔])/g, "$1")
      .trim();
  }
  return out;
}

const round = (n: number, d = 3) => Math.round(n * 10 ** d) / 10 ** d;

/**
 * Some verses have no audio in the upstream pack (Sahih International omits
 * 1:1 and 1:7). Fall back to Deepgram Aura reading the translation text, with
 * Nova-3 word timings, so every verse in an audio variant is narrated.
 */
function deepgramKey(): string {
  if (process.env.DEEPGRAM_API_KEY) return process.env.DEEPGRAM_API_KEY;
  const toml = readFileSync(join(homedir(), ".config/smc/deepgram.toml"), "utf8");
  const match = toml.match(/api_key\s*=\s*"([^"]+)"/);
  if (!match?.[1]) throw new Error("No Deepgram key in ~/.config/smc/deepgram.toml");
  return match[1];
}

async function speak(text: string, wav: string): Promise<void> {
  const res = await fetch(
    "https://api.deepgram.com/v1/speak?model=aura-2-odysseus-en&encoding=linear16&sample_rate=48000&container=wav",
    {
      method: "POST",
      headers: { Authorization: `Token ${deepgramKey()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    },
  );
  if (!res.ok) throw new Error(`TTS ${res.status}: ${await res.text()}`);
  writeFileSync(wav, Buffer.from(await res.arrayBuffer()));
}

async function wordTimes(wav: string): Promise<Seg[]> {
  const res = await fetch("https://api.deepgram.com/v1/listen?model=nova-3&punctuate=false&smart_format=false", {
    method: "POST",
    headers: { Authorization: `Token ${deepgramKey()}`, "Content-Type": "audio/wav" },
    body: readFileSync(wav),
  });
  if (!res.ok) throw new Error(`STT ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as {
    results: { channels: { alternatives: { words?: { word: string; start: number; end: number }[] }[] }[] };
  };
  const words = json.results.channels[0]?.alternatives[0]?.words ?? [];
  return words.map((w, i) => ({ w: i + 1, start: w.start, end: w.end, text: w.word }));
}

/** Cached STT timings for the synthesized verses, committed with the data. */
const TTS_TIMINGS = join(PROJECT, "src/recitation/data/ttsTimings.json");
const ttsCache: Record<string, Seg[]> = existsSync(TTS_TIMINGS)
  ? (JSON.parse(readFileSync(TTS_TIMINGS, "utf8")) as Record<string, Seg[]>)
  : {};

const hasTtsKey = () => Boolean(process.env.DEEPGRAM_API_KEY) || existsSync(join(homedir(), ".config/smc/deepgram.toml"));

/** No key and no cached timings: spread the words over the audio by length. */
function spreadTimings(text: string, durationSec: number): Seg[] {
  const words = text.split(/\s+/).filter(Boolean);
  const weights = words.map((w) => Math.max(2, w.replace(/[^\p{L}\p{N}]/gu, "").length));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  let t = 0;
  return words.map((word, i) => {
    const d = (durationSec * (weights[i] ?? 1)) / total;
    const seg = { w: i + 1, start: round(t), end: round(t + d), text: word };
    t += d;
    return seg;
  });
}

const YASSER_DIR = join(CACHE, "recitation/yasser-al-dosari-murattal/001");
const EN_DIR = join(CACHE, "translation/english-sahih");
const UR_DIR = join(CACHE, "translation/urdu-maududi");

await download("yasser-al-dosari-murattal/001/001.pb", join(YASSER_DIR, "001.pb"));
for (let ayah = 1; ayah <= 7; ayah++) {
  await download(
    `yasser-al-dosari-murattal/001/00100${ayah}.opus`,
    join(YASSER_DIR, `00100${ayah}.opus`),
  );
}
await download("translation/urdu-maududi/001.opus", join(UR_DIR, "001.opus"));
await download("translation/urdu-maududi/001.pb", join(UR_DIR, "001.pb"));

const yasser = parsePack(readFileSync(join(YASSER_DIR, "001.pb")));
const enPb = parsePack(readFileSync(join(EN_DIR, "001.pb")));
const urPb = parsePack(readFileSync(join(UR_DIR, "001.pb")));
const enText = await translationText("english-saheeh-international");
const urText = await translationText("urdu-tafheem-ul-quran");

type Span = { first: number; last: number; words: number; silent: boolean };

/**
 * Per-verse audio windows. A verse is "silent" when the pack has no audio for
 * it: its pb window is under 100 ms per word (Sahih International omits 1:1
 * and 1:7, verified by STT). Silent windows are folded into their neighbour so
 * the cut never clips a spoken verse.
 */
function spansOf(pb: { totalMs: number; verses: Record<string, Seg[]> }): Span[] {
  return Array.from({ length: 7 }, (_, i) => {
    const segs = pb.verses[`1:${i + 1}`] ?? [];
    const first = segs[0]?.start ?? 0;
    const last = segs[segs.length - 1]?.end ?? 0;
    return { first, last, words: segs.length, silent: segs.length > 0 && (last - first) / segs.length < 100 };
  });
}
const enSpans = spansOf(enPb);
const urSpans = spansOf(urPb);
const spanFor = { en: enSpans, ur: urSpans } as const;
const packTotal = { en: enPb.totalMs, ur: urPb.totalMs } as const;

type VerseOut = {
  key: string;
  ayah: number;
  arabicWords: string[];
  words: { w: number; start: number; end: number }[];
  recitationAudio: string;
  recitationDurationSec: number;
};

type TranslationOut = {
  name: string;
  languageId: string;
  countryCode: string;
  text: string;
  audioUrl: string;
  audioDurationSec: number;
  timings: { w: number; start: number; end: number }[];
  tts?: boolean;
};

const verses: VerseOut[] = [];
const en: TranslationOut[] = [];
const ur: TranslationOut[] = [];

for (let ayah = 1; ayah <= 7; ayah++) {
  const key = `1:${ayah}`;
  const clip = join(YASSER_DIR, `00100${ayah}.opus`);
  const yWords = yasser.verses[key];
  if (!yWords?.length) throw new Error(`no recitation timings for ${key}`);
  verses.push({
    key,
    ayah,
    arabicWords: yWords.map((w) => w.text),
    words: yWords.map((w) => ({ w: w.w, start: w.start, end: w.end })),
    recitationAudio: `cache/recitation/yasser-al-dosari-murattal/001/00100${ayah}.opus`,
    recitationDurationSec: round(probe(clip)),
  });

  for (const [pack, out, dir, slug, pb, text, meta] of [
    ["en", en, EN_DIR, "english-sahih", enPb, enText, { name: "Sahih International", languageId: "en", countryCode: "US" }],
    ["ur", ur, UR_DIR, "urdu-maududi", urPb, urText, { name: "Maududi", languageId: "ur", countryCode: "PK" }],
  ] as const) {
    const segs = pb.verses[key];
    if (!segs?.length) throw new Error(`no translation timings for ${slug} ${key}`);
    const spans = spanFor[pack];
    const i = ayah - 1;
    const span = spans[i]!;
    if (span.silent) {
      out.push({ ...meta, text: text[key] ?? "", audioUrl: "", audioDurationSec: 0, timings: [] });
      continue;
    }
    // A silent predecessor's window actually holds this verse's opening, so
    // start from its beginning; otherwise start at this verse's first word.
    const cutStartMs = i > 0 && spans[i - 1]!.silent ? spans[i - 1]!.first : span.first;
    const next = spans.findIndex((sp, j) => j > i && !sp.silent);
    // The last verse ends at its own timing (later audio is untimed commentary,
    // as in the Urdu pack's 1:7 footnote); a verse before a silent tail runs to
    // the end of the file (the English pack's 1:6 speech does).
    const cutEndMs =
      next !== -1 ? spans[next]!.first : i === 6 ? span.last + 120 : packTotal[pack];
    const dest = join(dir, `001-v${ayah}.opus`);
    const duration = cut(join(dir, "001.opus"), dest, cutStartMs / 1000, (cutEndMs - cutStartMs) / 1000);
    // Word times are absolute in the pack; make them relative to the cut and
    // align them with the speech (the pack's own first-word offset).
    out.push({
      ...meta,
      text: text[key] ?? "",
      audioUrl: `cache/translation/${slug}/001-v${ayah}.opus`,
      audioDurationSec: round(duration),
      timings: segs.map((s) => ({
        w: s.w,
        start: Math.max(0, Math.min(duration, round((s.start - span.first) / 1000))),
        end: Math.max(0, Math.min(duration, round((s.end - span.first) / 1000))),
      })),
    });
  }
}

// Fill the verses the upstream packs do not read with synthesized narration.
for (const [arr, slug] of [
  [en, "english-sahih"],
  [ur, "urdu-maududi"],
] as const) {
  for (let i = 0; i < arr.length; i++) {
    const verse = arr[i]!;
    if (verse.audioUrl) continue;
    const wav = join(CACHE, `translation/${slug}/001-v${i + 1}-tts.wav`);
    const dest = join(CACHE, `translation/${slug}/001-v${i + 1}-tts.opus`);
    if (!existsSync(dest)) {
      if (!existsSync(wav)) await speak(verse.text, wav);
      execFileSync("ffmpeg", ["-y", "-v", "error", "-i", wav, "-c:a", "libopus", "-b:a", "64k", dest]);
    }
    verse.audioUrl = `cache/translation/${slug}/001-v${i + 1}-tts.opus`;
    verse.audioDurationSec = round(probe(dest));
    const timingKey = `${slug}:${i + 1}`;
    if (!ttsCache[timingKey]) {
      if (hasTtsKey()) {
        if (!existsSync(wav)) await speak(verse.text, wav);
        ttsCache[timingKey] = await wordTimes(wav);
      } else {
        ttsCache[timingKey] = spreadTimings(verse.text, verse.audioDurationSec);
      }
      writeFileSync(TTS_TIMINGS, `${JSON.stringify(ttsCache, null, 2)}\n`);
    }
    verse.timings = ttsCache[timingKey]!.map(({ w, start, end }) => ({ w, start, end }));
    verse.tts = true;
    console.log("tts", slug, `1:${i + 1}`, verse.audioDurationSec + "s");
  }
}

const header = `// Generated by scripts/build-surah1.ts. Do not edit by hand.
// Sources: cdn.mualim.app (Yasser Al-Dosari recitation + translation audio packs),
// quran-api-toon (Sahih International + Urdu Maududi text). Times in ms for
// Arabic words, seconds for translation timings.
`;

const output = `${header}
export type SurahVerse = {
  key: string;
  ayah: number;
  arabicWords: string[];
  words: { w: number; start: number; end: number }[];
  recitationAudio: string;
  recitationDurationSec: number;
};

export type TranslationVerse = {
  name: string;
  languageId: string;
  countryCode: string;
  text: string;
  audioUrl: string;
  audioDurationSec: number;
  timings: { w: number; start: number; end: number }[];
  tts?: boolean;
};

export const YASSER_SURAH1: SurahVerse[] = ${JSON.stringify(verses, null, 2)};

export const SAHIH_INTERNATIONAL: TranslationVerse[] = ${JSON.stringify(en, null, 2)};

export const URDU_MAUDUDI: TranslationVerse[] = ${JSON.stringify(ur, null, 2)};

export const SURAH1_TOTAL_RECITATION_SEC = ${round(verses.reduce((n, v) => n + v.recitationDurationSec, 0))};
`;

writeFileSync(join(PROJECT, "src/recitation/data/surah1Full.ts"), output);
console.log("wrote src/recitation/data/surah1Full.ts");
for (const v of verses) console.log(v.key, v.arabicWords.length, "words", v.recitationDurationSec + "s");
for (const [name, arr] of [["en", en], ["ur", ur]] as const)
  console.log(name, arr.map((v) => v.audioDurationSec + "s").join(" "));
