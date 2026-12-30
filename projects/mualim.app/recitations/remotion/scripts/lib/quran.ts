/**
 * Shared Quran media helpers for the build scripts.
 *
 * Everything is fetched from the public CDN with a signed URL (the secret
 * never leaves the environment) and cached under public/cache, which is
 * gitignored. Nothing here runs in the browser.
 */
import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const PROJECT = join(import.meta.dir, "../.."); // the Remotion project
export const APP = join(PROJECT, "../.."); // projects/mualim.app
export const CATALOG = join(APP, "catalog");
export const CACHE = join(PROJECT, "public/cache");
export const CDN = "https://cdn.mualim.app";
export const TOON = "https://cdn.jsdelivr.net/gh/HsnSaboor/quran-api-toon@main";

export const round = (n: number, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
export const sss = (surah: number) => String(surah).padStart(3, "0");
export const aaa = (ayah: number) => String(ayah).padStart(3, "0");

function readEnvFile(file: string): Record<string, string> {
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, "utf8")
      .split("\n")
      .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
      .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
  );
}

/** Environment first (CI), then a local remotion/.env. */
export const env = { ...readEnvFile(join(PROJECT, ".env")), ...process.env };
const SECRET = env.AUDIO_SIGN_SECRET;

export function signed(path: string): string {
  if (!SECRET) throw new Error("AUDIO_SIGN_SECRET missing (env or remotion/.env)");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const sig = createHmac("sha256", SECRET).update(`audio:${path}:${exp}`).digest("hex");
  return `${CDN}/${path}?exp=${exp}&sig=${sig}`;
}

/** Download a CDN path (signed) or URL into dest with retries & atomic write; no-op when cached. */
export async function download(pathOrUrl: string, dest: string): Promise<void> {
  if (existsSync(dest)) return;
  const delays = [0, 600, 1800, 4000];
  let lastErr: unknown;
  for (let attempt = 0; attempt < delays.length; attempt++) {
    if (delays[attempt]! > 0) await new Promise((r) => setTimeout(r, delays[attempt]));
    const url = pathOrUrl.startsWith("http") ? pathOrUrl : signed(pathOrUrl);
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (res.ok) {
        mkdirSync(dirname(dest), { recursive: true });
        const tmp = `${dest}.${process.pid}.${attempt}.tmp`;
        try {
          writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
          renameSync(tmp, dest);
        } catch (err) {
          try {
            unlinkSync(tmp);
          } catch {}
          throw err;
        }
        return;
      }
      lastErr = new Error(`${pathOrUrl} -> ${res.status}`);
      if (res.status === 404 || res.status === 403 || res.status === 401) break;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(`${pathOrUrl}: ${String(lastErr)}`);
}

export function probe(file: string): number {
  return Number(
    execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file])
      .toString()
      .trim(),
  );
}

/** Cut [startSec, startSec+durSec) out of src, re-encoded to opus. */
export function cut(src: string, dest: string, startSec: number, durSec: number): number {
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

// ---- Pack .pb --------------------------------------------------------------
// #1 surah, #2 total, #3 map entries {#1 verse key, #2 repeated word messages}.
// Each word: #1 index, #2 text, #3 start, #4 end (milliseconds).
export type Seg = { w: number; start: number; end: number; text: string };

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

function parseWord(message: Uint8Array): Seg {
  let pos = 0;
  const seg: Seg = { w: 0, start: 0, end: 0, text: "" };
  while (pos < message.length) {
    let tag: number;
    [tag, pos] = readVarint(message, pos);
    const field = tag >>> 3;
    const wire = tag & 7;
    if (wire === 2) {
      let data: Uint8Array;
      [data, pos] = readBytes(message, pos);
      if (field === 2) seg.text = td.decode(data);
    } else if (wire === 0) {
      let v: number;
      [v, pos] = readVarint(message, pos);
      if (field === 1) seg.w = v;
      else if (field === 3) seg.start = v;
      else if (field === 4) seg.end = v;
    } else throw new Error("word wire " + wire);
  }
  return seg;
}

export function parsePack(buf: Uint8Array): { totalMs: number; verses: Record<string, Seg[]> } {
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
            let c = 0;
            while (c < data.length) {
              let cTag: number;
              [cTag, c] = readVarint(data, c);
              if ((cTag & 7) !== 2 || cTag >>> 3 !== 1) throw new Error("verse field");
              let word: Uint8Array;
              [word, c] = readBytes(data, c);
              segs.push(parseWord(word));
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

// ---- Toon text -------------------------------------------------------------
export type ToonRow = { c: number; v: number; t: string };

/** Parse `quran[n]{c,v,t,f}:` verse rows, respecting quoted CSV fields. */
export function parseQuranToon(text: string): ToonRow[] {
  const rows: ToonRow[] = [];
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("quran[")) continue;
    const fields: string[] = [];
    let cur = "";
    let quoted = false;
    for (let i = 0; i < trimmed.length; i++) {
      const ch = trimmed[i]!;
      if (ch === "\\" && quoted && i + 1 < trimmed.length) cur += trimmed[++i];
      else if (ch === '"') quoted = !quoted;
      else if (ch === "," && !quoted) {
        fields.push(cur);
        cur = "";
      } else cur += ch;
    }
    fields.push(cur);
    const c = Number(fields[0]);
    const v = Number(fields[1]);
    if (c && v) rows.push({ c, v, t: fields[2] ?? "" });
  }
  return rows;
}

/** Footnote markers out, spaces normalised, punctuation attached. */
export function cleanTranslation(text: string): string {
  return text
    .replace(/\{\d+\}/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,!?;:،؛۔])/g, "$1")
    .trim();
}

// ---- Catalog ---------------------------------------------------------------
export type SurahMeta = {
  id: number;
  arabic: string;
  english: string;
  transliteration: string;
  verses: number;
  revelation: number;
  startPage: number;
};

export function surahs(): SurahMeta[] {
  return (JSON.parse(readFileSync(join(CATALOG, "surahs.json"), "utf8")) as { items: SurahMeta[] }).items;
}

export function surahMeta(surah: number): SurahMeta {
  const meta = surahs().find((s) => s.id === surah);
  if (!meta) throw new Error(`unknown surah ${surah}`);
  return meta;
}

export type CatalogItem = Record<string, unknown> & { rank: number };
export function catalog(name: string): CatalogItem[] {
  return (JSON.parse(readFileSync(join(CATALOG, `${name}.json`), "utf8")) as { items: CatalogItem[] }).items;
}

// ---- Translation text ------------------------------------------------------
const pagePath = (slug: string, page: number) => join(CACHE, `translations/${slug}/pages/${page}.toon`);

/** One mushaf page of a translation, cached on disk. */
export async function translationPage(slug: string, page: number): Promise<ToonRow[]> {
  const dest = pagePath(slug, page);
  if (!existsSync(dest)) {
    // jsDelivr is fast but rate-limits shared runner IPs (403); GitHub raw is
    // the authoritative fallback.
    const urls = [
      `${TOON}/translations/${slug}/pages/${page}.toon`,
      `https://raw.githubusercontent.com/HsnSaboor/quran-api-toon/main/translations/${slug}/pages/${page}.toon`,
    ];
    let last = 0;
    const delays = [0, 600, 1800, 4000];
    outer: for (let attempt = 0; attempt < delays.length; attempt++) {
      if (delays[attempt]! > 0) await new Promise((r) => setTimeout(r, delays[attempt]!));
      for (const url of urls) {
        try {
          const res = await fetch(url);
          if (res.ok) {
            mkdirSync(dirname(dest), { recursive: true });
            writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
            last = 200;
            break outer;
          }
          last = res.status;
        } catch {
          last = 599;
        }
      }
    }
    if (last !== 200) throw new Error(`${slug} page ${page} -> ${last}`);
  }
  return parseQuranToon(readFileSync(dest, "utf8"));
}

/** Binary search the mushaf page holding the first verse of a range. */
async function pageOf(slug: string, surah: number, ayah: number): Promise<number> {
  let lo = 1;
  let hi = 604;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    const rows = await translationPage(slug, mid);
    const last = rows[rows.length - 1];
    if (!last) {
      lo = mid + 1;
    } else if (last.c < surah || (last.c === surah && last.v < ayah)) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

/** Cleaned translation text for every verse in [from, to]. */
export async function translationVerses(
  slug: string,
  surah: number,
  from: number,
  to: number,
): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (let page = await pageOf(slug, surah, from); page <= 604; page++) {
    const rows = await translationPage(slug, page);
    for (const row of rows) {
      if (row.c === surah && row.v >= from && row.v <= to) out[`${surah}:${row.v}`] = cleanTranslation(row.t);
    }
    const last = rows[rows.length - 1];
    if (last && (last.c > surah || (last.c === surah && last.v >= to))) break;
  }
  return out;
}
