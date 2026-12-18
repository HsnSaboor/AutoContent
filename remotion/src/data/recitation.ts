import {
  parseSurahTimestampsPb,
  type WordTiming,
} from "../lib/protobufTimingParser";

export const CDN_BASE = "https://cdn.mualim.app";

export interface RecitationTrack {
  id: string;
  reciter: string;
  style: string;
  cdnSlug: string;
  avatar: string;
  verseKey: string;
  audioUrl: string;
  pbUrl: string;
  durationSec: number;
  words: WordTiming[];
}

export const CDN_VERSE_URLS = {
  afasy96_1: `${CDN_BASE}/mishari-rashid-al-afasy-murattal/Verses/096/096001.opus`,
  afasy96_pb: `${CDN_BASE}/mishari-rashid-al-afasy-murattal/Verses/096/096.pb?v=2`,
  afasy1_1: `${CDN_BASE}/mishari-rashid-al-afasy-murattal/Verses/001/001001.opus`,
  afasy1_pb: `${CDN_BASE}/mishari-rashid-al-afasy-murattal/Verses/001/001.pb?v=2`,
  alnufais1_1: `${CDN_BASE}/ahmad-alnufais-murattal/Verses/001/001001.opus`,
  alnufais1_pb: `${CDN_BASE}/ahmad-alnufais-murattal/Verses/001/001.pb?v=2`,
  husary1_1: `${CDN_BASE}/mahmoud-khalil-al-husary-murattal/Verses/001/001001.opus`,
  husary1_pb: `${CDN_BASE}/mahmoud-khalil-al-husary-murattal/Verses/001/001.pb?v=2`,
} as const;

/**
 * Verified timings parsed directly from cdn.mualim.app *.pb?v=2 sidecars.
 * Used as defaultProps and fallback; calculateMetadata refreshes these live
 * from cdn.mualim.app via parseSurahTimestampsPb().
 */
export const DEFAULT_RECITATIONS: RecitationTrack[] = [
  {
    id: "afasy-96-1",
    reciter: "Mishary Rashid Alafasy",
    style: "Murattal",
    cdnSlug: "mishari-rashid-al-afasy-murattal",
    avatar: "images/reciters/mishari-rashid-al-afasy.webp",
    verseKey: "96:1",
    audioUrl: CDN_VERSE_URLS.afasy96_1,
    pbUrl: CDN_VERSE_URLS.afasy96_pb,
    durationSec: 4.319,
    words: [
      { w: 1, start: 150, end: 1101, text: "ٱقْرَأْ" },
      { w: 2, start: 1153, end: 1812, text: "بِٱسْمِ" },
      { w: 3, start: 1865, end: 2942, text: "رَبِّكَ" },
      { w: 4, start: 2994, end: 3402, text: "ٱلَّذِى" },
      { w: 5, start: 3454, end: 4168, text: "خَلَقَ" },
    ],
  },
  {
    id: "afasy-1-1",
    reciter: "Mishary Rashid Alafasy",
    style: "Murattal",
    cdnSlug: "mishari-rashid-al-afasy-murattal",
    avatar: "images/reciters/mishari-rashid-al-afasy.webp",
    verseKey: "1:1",
    audioUrl: CDN_VERSE_URLS.afasy1_1,
    pbUrl: CDN_VERSE_URLS.afasy1_pb,
    durationSec: 6.038,
    words: [
      { w: 1, start: 150, end: 934, text: "بِسْمِ" },
      { w: 2, start: 987, end: 1771, text: "ٱللَّهِ" },
      { w: 3, start: 1824, end: 2985, text: "ٱلرَّحْمَـٰنِ" },
      { w: 4, start: 3037, end: 5887, text: "ٱلرَّحِيمِ" },
    ],
  },
  {
    id: "alnufais-1-1",
    reciter: "Ahmad Alnufais",
    style: "Murattal",
    cdnSlug: "ahmad-alnufais-murattal",
    avatar: "images/reciters/ahmad-al-nufais.webp",
    verseKey: "1:1",
    audioUrl: CDN_VERSE_URLS.alnufais1_1,
    pbUrl: CDN_VERSE_URLS.alnufais1_pb,
    durationSec: 3.641,
    words: [
      { w: 1, start: 220, end: 1188, text: "بِسْمِ" },
      { w: 2, start: 1188, end: 1468, text: "ٱللَّهِ" },
      { w: 3, start: 1788, end: 2388, text: "ٱلرَّحْمَـٰنِ" },
      { w: 4, start: 2708, end: 3297, text: "ٱلرَّحِيمِ" },
    ],
  },
  {
    id: "husary-1-1",
    reciter: "Mahmoud Khalil Al-Husary",
    style: "Murattal",
    cdnSlug: "mahmoud-khalil-al-husary-murattal",
    avatar: "images/reciters/mahmoud-khalil-al-husary.webp",
    verseKey: "1:1",
    audioUrl: CDN_VERSE_URLS.husary1_1,
    pbUrl: CDN_VERSE_URLS.husary1_pb,
    durationSec: 5.126,
    words: [
      { w: 1, start: 130, end: 994, text: "بِسْمِ" },
      { w: 2, start: 1042, end: 1830, text: "ٱللَّهِ" },
      { w: 3, start: 1878, end: 3046, text: "ٱلرَّحْمَـٰنِ" },
      { w: 4, start: 3094, end: 5126, text: "ٱلرَّحِيمِ" },
    ],
  },
];

/**
 * Fetch and decode live protobuf word timings from cdn.mualim.app.
 * Falls back gracefully to the verified CDN snapshot if offline.
 */
export async function fetchLiveRecitations(
  fallback: RecitationTrack[] = DEFAULT_RECITATIONS,
): Promise<RecitationTrack[]> {
  try {
    const cache = new Map<
      string,
      Promise<Record<string, WordTiming[]> | null>
    >();
    const loadMap = (pbUrl: string) => {
      let pending = cache.get(pbUrl);
      if (!pending) {
        pending = (async () => {
          try {
            const resp = await fetch(pbUrl, {
              signal: AbortSignal.timeout(2500),
            });
            if (!resp.ok) return null;
            return parseSurahTimestampsPb(await resp.arrayBuffer());
          } catch {
            return null;
          }
        })();
        cache.set(pbUrl, pending);
      }
      return pending;
    };

    const resolved = await Promise.all(
      fallback.map(async (track) => {
        const map = await loadMap(track.pbUrl);
        if (!map) return track;
        const liveWords = map[track.verseKey];
        if (!liveWords || liveWords.length === 0) return track;
        return { ...track, words: liveWords };
      }),
    );
    return resolved;
  } catch {
    return fallback;
  }
}

/** Return the 0-based active word index for a given playback offset in ms. */
export function activeWordAtMs(
  words: readonly WordTiming[],
  ms: number,
): number {
  if (ms < 0 || words.length === 0) return -1;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!w) continue;
    if (ms >= w.start && ms <= w.end) return i;
  }
  // Between adjacent word boundaries: keep the previous word highlighted until the next starts.
  for (let i = words.length - 1; i >= 0; i--) {
    const w = words[i];
    if (w && ms > w.end) {
      return i === words.length - 1 && ms > w.end + 250 ? -1 : i;
    }
  }
  return -1;
}
