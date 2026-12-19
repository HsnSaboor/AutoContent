/**
 * Build the content catalog from the Mualim-Quran app data.
 *
 * Run locally (CI never runs this):
 *   MUALIM_APP_DIR=~/code/Mualim-Quran bun scripts/build-catalog.ts
 *
 * Ordering rules, top = most mainstream:
 *  - reciters: the app's TOP_RECITER_SLUGS first, then a curated second tier
 *    of widely known voices, then alphabetically.
 *  - translation audio / translations: language reach across the Muslim
 *    world (the app's own language order), then the flagship edition of that
 *    language, then editions that have narration audio, then alphabetical.
 */
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const APP = process.env.MUALIM_APP_DIR ?? join(homedir(), "code/Mualim-Quran");
const OUT = join(import.meta.dir, "../catalog");

const read = (p: string) => readFileSync(join(APP, p), "utf8");
const field = (line: string, name: string) => {
  const match = line.match(new RegExp(`${name}:\\s*(?:"((?:\\\\.|[^"])*)"|'((?:\\\\.|[^'])*)')`));
  return (match?.[1] ?? match?.[2] ?? "").replace(/\\'/g, "'");
};

// Languages in reach order (same order the app and the recitation data use).
const LANGUAGE_ORDER = [
  "Indonesian", "Arabic", "Bengali", "Urdu", "Turkish", "Persian", "English",
  "Hindi", "Malay", "Hausa", "Swahili", "Pashto", "Tamil", "Sindhi", "Kurdish",
  "Somali", "Uzbek", "Punjabi", "French", "German", "Russian", "Chinese",
  "Korean", "Italian", "Portuguese", "Bosnian", "Azerbaijani", "Gojri",
  "Kashmiri", "Marathi", "Potohari", "Seraiki", "Balochi", "Spanish", "Dutch",
];

// Widely known reciters the app does not rank, in rough fame order.
const SECOND_TIER = [
  "abdullah-ali-jabir-murattal",
  "muhammad-al-ghazali-murattal",
  "mohamed-ellhidan-murattal",
  "adel-kalbani-murattal",
  "khalid-al-qahtani-murattal",
  "abdulmuhsin-al-qasim-murattal",
  "immas-of-al-masjed-al-haram-murattal",
  "abdullah-awad-al-juhani-murattal",
  "abdullah-basfar-murattal",
  "faisal-alhajri-murattal",
  "haitham-al-dukhin-murattal",
  "haitham-al-jadaani-murattal",
  "osama-al-safi-murattal",
  "youssef-al-aidarous-murattal",
  "sahl-yasin-murattal",
  "muhammad-hassan-murattal",
  "mostafa-ismaeel-murattal",
  "asim-al-luhaidan-murattal",
  "mansour-al-salmi-murattal",
  "mohamed-ayoub-murattal",
  "nasser-al-qatami-murattal",
  "salah-al-budair-murattal",
  "salah-bukhatir-murattal",
  "okasha-kameny-murattal",
  "muhammad-jibreel-murattal",
  "fares-abbad-murattal",
];

// Flagship translation per language, promoted to the top of its language.
const FLAGSHIP: Record<string, string[]> = {
  English: ["Saheeh International", "Abul A'la Maududi"],
  Urdu: ["Syed Abul A'la Maududi", "Muhammad Junagarhi", "Mufti Muhammad Taqi Usmani", "Ahmed Raza Khan Barelvi"],
  Indonesian: ["The Sabiq Company"],
  Turkish: ["Diyanet İşleri Başkanlığı"],
  Persian: ["Mohammad Mahdi Fooladvand", "Naser Makarem Shirazi"],
  Bengali: ["Muhiuddin Khan", "Muhammad Marmaduke Pickthall"],
  Pashto: ["Rawwd Translation", "Maulana Muhammad Idrees"],
  Punjabi: ["Roshan Kakar", "Hadayat Ullah"],
  Sindhi: ["Taj Mehmood Amroti"],
};

// Flagship narration voices per language, promoted within that language.
const AUDIO_FLAGSHIP: Record<string, string[]> = {
  English: ["Sahih International", "Abul A'la Maududi"],
  Urdu: ["Syed Abul A'la Maududi", "Muhammad Junagarhi", "Mufti Taqi Usmani"],
  Indonesian: ["The Sabiq Company"],
  Persian: ["Fooladvand Hedayatfar", "Makarem Kabiri"],
  Pashto: ["Rawwd Translation", "Maulana Muhammad Idrees"],
  Punjabi: ["Roshan Kakar", "Hadayat Ullah"],
  Sindhi: ["Taj Mehmood Amroti"],
};

// Curated front of the queue: the editions the app and this pipeline lead with.
const TOP_AUDIO = [
  "english-sahih", "urdu-maududi", "indonesian-the-sabiq-company",
  "bengali-sharif-bayzid", "persian-fooladvand-hedayatfar",
  "pashto-rawwd-translation", "punjabi-roshan-kakar", "sindhi-amroti",
  "french-hamidullah", "german-amir-zaidan", "russian-unknown", "chinese-unknown",
];
const TOP_TRANSLATIONS = [
  "english-saheeh-international", "urdu-tafheem-ul-quran",
  "indonesian-sabiq", "bengali-muhiuddin-khan", "turkish-diyanet",
  "persian-fooladvand",
];

const langRank = (language: string) => {
  const i = LANGUAGE_ORDER.indexOf(language);
  return i === -1 ? LANGUAGE_ORDER.length : i;
};

// ---- Reciters -------------------------------------------------------------
const reciterSrc = read("src/data/options/reciters.ts");
const recitationBlock = reciterSrc.slice(0, reciterSrc.indexOf("export const RECITER_ID_EXCLUSIONS"));
const translationBlock = reciterSrc.slice(reciterSrc.indexOf("export const selectableTranslationReciters"));
const prioritySrc = read("src/data/options/reciterPriority.ts");
const topSlugs: string[] = [...prioritySrc.matchAll(/^\s+'([a-z0-9-]+)',?$/gm)].map((m) => m[1]!);

const reciters: Array<Record<string, unknown>> = [];
for (const line of recitationBlock.split("\n")) {
  if (!/^\s+\d+: \{ id: \d+, reciter:/.test(line)) continue;
  const id = Number(line.match(/id: (\d+)/)?.[1]);
  const category = field(line, "category");
  const slug = field(line, "cdnSlug");
  if (!id || !slug) continue;
  reciters.push({
    id,
    name: field(line, "reciter"),
    style: field(line, "style"),
    category,
    cdnSlug: slug,
    image: field(line, "image"),
  });
}
const rankOf = (slug: string) => {
  const top = topSlugs.indexOf(slug);
  if (top !== -1) return top;
  const second = SECOND_TIER.indexOf(slug);
  if (second !== -1) return topSlugs.length + second;
  return topSlugs.length + SECOND_TIER.length;
};
reciters.sort((a, b) => rankOf(String(a.cdnSlug)) - rankOf(String(b.cdnSlug)) || String(a.name).localeCompare(String(b.name)) || Number(a.id) - Number(b.id));
reciters.forEach((r, i) => (r.rank = i + 1));

// ---- Translation audio voices --------------------------------------------
const audioMapSrc = read("src/data/translationAudioMap.ts");
const audioMapBlock = audioMapSrc.slice(
  audioMapSrc.indexOf("translationAudioToTextResource"),
  audioMapSrc.indexOf("export const textResourceToTranslationAudio"),
);
const audioToText: Record<string, number> = Object.fromEntries(
  [...audioMapBlock.matchAll(/^\s+(\d+):\s*(\d+),?\s*\/\//gm)].map((m) => [m[1]!, Number(m[2])]),
);
const translationReciters: Array<Record<string, unknown>> = [];
for (const line of translationBlock.split("\n")) {
  if (!/^\s+\d+:\s+\{ id: \d+,\s+reciter:/.test(line)) continue;
  const id = Number(line.match(/id: (\d+)/)?.[1]);
  const slug = field(line, "cdnSlug");
  if (!id || !slug) continue;
  const label = field(line, "reciter");
  const [language = "", name = label] = label.split(" - ");
  translationReciters.push({ id, label, language, name, cdnSlug: slug, textResourceId: audioToText[String(id)] ?? null });
}
translationReciters.sort((a, b) => {
  const ta = TOP_AUDIO.indexOf(String(a.cdnSlug));
  const tb = TOP_AUDIO.indexOf(String(b.cdnSlug));
  if (ta !== -1 || tb !== -1) return (ta === -1 ? 999 : ta) - (tb === -1 ? 999 : tb);
  const la = langRank(String(a.language)) - langRank(String(b.language));
  if (la) return la;
  const fa = (AUDIO_FLAGSHIP[String(a.language)] ?? []).findIndex((n) => String(a.name).startsWith(n));
  const fb = (AUDIO_FLAGSHIP[String(b.language)] ?? []).findIndex((n) => String(b.name).startsWith(n));
  const ra = fa === -1 ? 99 : fa;
  const rb = fb === -1 ? 99 : fb;
  return ra - rb || String(a.name).localeCompare(String(b.name));
});
translationReciters.forEach((r, i) => (r.rank = i + 1));

// ---- Translations ---------------------------------------------------------
const audioTextIds = new Set<number>();
for (const m of read("src/data/translationAudioMap.ts").matchAll(/^\s+\d+:\s*(\d+),?\s*\/\//gm)) {
  audioTextIds.add(Number(m[1]));
}
const translations: Array<Record<string, unknown>> = [];
for (const file of readdirSync(join(APP, "src/data/options/translations"))) {
  if (!file.endsWith(".ts")) continue;
  let current: Record<string, unknown> | null = null;
  for (const line of read("src/data/options/translations/" + file).split("\n")) {
    const idMatch = line.match(/^\s+(\d+): \{/);
    if (idMatch) {
      if (current) translations.push(current);
      current = { id: Number(idMatch[1]) };
      continue;
    }
    if (!current) continue;
    if (/resource_name:/.test(line)) current.name = field(line, "resource_name");
    if (/language_id:/.test(line)) current.language = field(line, "language_id");
    if (/slug:/.test(line)) current.slug = field(line, "slug").replace(/^translations\//, "");
  }
  if (current) translations.push(current);
}
for (const t of translations) t.hasAudio = audioTextIds.has(Number(t.id));
translations.sort((a, b) => {
  const ta = TOP_TRANSLATIONS.indexOf(String(a.slug));
  const tb = TOP_TRANSLATIONS.indexOf(String(b.slug));
  if (ta !== -1 || tb !== -1) return (ta === -1 ? 999 : ta) - (tb === -1 ? 999 : tb);
  const la = langRank(String(a.language)) - langRank(String(b.language));
  if (la) return la;
  const seeds = FLAGSHIP[String(a.language)] ?? [];
  const fa = seeds.findIndex((n) => String(a.name).startsWith(n));
  const fb = seeds.findIndex((n) => String(b.name).startsWith(n));
  const ra = fa === -1 ? 99 : fa;
  const rb = fb === -1 ? 99 : fb;
  return ra - rb || Number(b.hasAudio) - Number(a.hasAudio) || String(a.name).localeCompare(String(b.name));
});
translations.forEach((t, i) => (t.rank = i + 1));

// ---- Write ----------------------------------------------------------------
const meta = { generatedAt: new Date().toISOString(), source: "Mualim-Quran app data", rules: "see scripts/build-catalog.ts" };
writeFileSync(join(OUT, "reciters.json"), JSON.stringify({ meta, count: reciters.length, items: reciters }, null, 2) + "\n");
writeFileSync(join(OUT, "translationAudio.json"), JSON.stringify({ meta, count: translationReciters.length, items: translationReciters }, null, 2) + "\n");
writeFileSync(join(OUT, "translations.json"), JSON.stringify({ meta, count: translations.length, items: translations }, null, 2) + "\n");
console.log(`reciters ${reciters.length}, translation audio ${translationReciters.length}, translations ${translations.length}`);
