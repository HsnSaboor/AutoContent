/**
 * Lightweight Protocol Buffer decoder for Mualim Quran recitation timing data (.pb).
 * Matches Mualim-Quran's `recitation.proto` schema:
 *   WordSegment { word_index_0_based = 1, word_index_1_based = 2, timestamp_from = 3, timestamp_to = 4 }
 *   SurahTimestamps { map<string, VerseSegments> verses = 1; }
 */

export interface WordTiming {
  w: number;
  start: number;
  end: number;
  text?: string;
}

export type VerseTimingMap = Record<string, WordTiming[]>;

function readVarint(
  buf: Uint8Array,
  pos: number,
): { value: number; newPos: number } {
  let result = 0;
  let shift = 0;
  let byte = 0;
  let bytesRead = 0;
  do {
    if (pos >= buf.length) throw new Error("Truncated varint");
    byte = buf[pos++] ?? 0;
    bytesRead++;
    if (bytesRead > 10) throw new Error("Overlong varint");
    result |= (byte & 0x7f) << shift;
    shift += 7;
  } while (byte & 0x80);
  return { value: result >>> 0, newPos: pos };
}

function readLengthDelimited(
  buf: Uint8Array,
  pos: number,
): { data: Uint8Array; newPos: number } {
  const { value: len, newPos: p } = readVarint(buf, pos);
  if (p + len > buf.length) {
    throw new Error("Truncated length-delimited field");
  }
  return { data: buf.subarray(p, p + len), newPos: p + len };
}

function skipFixed(buf: Uint8Array, pos: number, size: 4 | 8): number {
  if (pos + size > buf.length) throw new Error("Truncated fixed field");
  return pos + size;
}

const utf8Decoder = new TextDecoder();

function decodeWordSegment(buf: Uint8Array): WordTiming {
  let pos = 0;
  let wordIndex0 = 0;
  let wordIndex1 = 0;
  let from = 0;
  let to = 0;
  let text: string | undefined;

  while (pos < buf.length) {
    const startPos = pos;
    const { value: tag, newPos: p1 } = readVarint(buf, pos);
    pos = p1;
    const fieldNumber = tag >>> 3;
    const wireType = tag & 0x7;

    if (wireType === 0) {
      const { value, newPos: p2 } = readVarint(buf, pos);
      pos = p2;
      if (fieldNumber === 1) wordIndex0 = value;
      else if (fieldNumber === 2) wordIndex1 = value;
      else if (fieldNumber === 3) from = value;
      else if (fieldNumber === 4) to = value;
    } else if (wireType === 2) {
      const { data, newPos: p2 } = readLengthDelimited(buf, pos);
      pos = p2;
      if (fieldNumber === 2) {
        text = utf8Decoder.decode(data);
      }
    } else if (wireType === 1) {
      pos = skipFixed(buf, pos, 8);
    } else if (wireType === 5) {
      pos = skipFixed(buf, pos, 4);
    } else {
      throw new Error(`Unsupported protobuf wire type: ${wireType}`);
    }

    if (pos <= startPos) throw new Error("Parser loop did not advance");
  }

  return {
    w: wordIndex1 || wordIndex0 + 1,
    start: from,
    end: to,
    ...(text !== undefined ? { text } : {}),
  };
}

function decodeVerseSegments(buf: Uint8Array): WordTiming[] {
  const segments: WordTiming[] = [];
  let pos = 0;

  while (pos < buf.length) {
    const startPos = pos;
    const { value: tag, newPos: p1 } = readVarint(buf, pos);
    pos = p1;
    const fieldNumber = tag >>> 3;
    const wireType = tag & 0x7;

    if (wireType === 2 && fieldNumber === 1) {
      const { data, newPos: p2 } = readLengthDelimited(buf, pos);
      pos = p2;
      segments.push(decodeWordSegment(data));
    } else if (wireType === 0) {
      pos = readVarint(buf, pos).newPos;
    } else if (wireType === 2) {
      pos = readLengthDelimited(buf, pos).newPos;
    } else if (wireType === 1) {
      pos = skipFixed(buf, pos, 8);
    } else if (wireType === 5) {
      pos = skipFixed(buf, pos, 4);
    } else {
      throw new Error(`Unsupported protobuf wire type: ${wireType}`);
    }

    if (pos <= startPos) throw new Error("Parser loop did not advance");
  }

  return segments;
}

export function parseSurahTimestampsPb(
  arrayBuffer: ArrayBuffer,
): VerseTimingMap {
  const buf = new Uint8Array(arrayBuffer);
  const result: VerseTimingMap = {};
  let pos = 0;

  while (pos < buf.length) {
    const startPos = pos;
    const { value: tag, newPos: p1 } = readVarint(buf, pos);
    pos = p1;
    const fieldNumber = tag >>> 3;
    const wireType = tag & 0x7;

    if (wireType === 2 && fieldNumber === 1) {
      const { data: entryBuf, newPos: p2 } = readLengthDelimited(buf, pos);
      pos = p2;

      let ePos = 0;
      let key = "";
      let segments: WordTiming[] = [];
      while (ePos < entryBuf.length) {
        const eStart = ePos;
        const { value: eTag, newPos: ep1 } = readVarint(entryBuf, ePos);
        ePos = ep1;
        const eField = eTag >>> 3;
        const eWire = eTag & 0x7;

        if (eWire === 2 && eField === 1) {
          const { data, newPos: ep2 } = readLengthDelimited(entryBuf, ePos);
          ePos = ep2;
          key = utf8Decoder.decode(data);
        } else if (eWire === 2 && eField === 2) {
          const { data, newPos: ep2 } = readLengthDelimited(entryBuf, ePos);
          ePos = ep2;
          segments = decodeVerseSegments(data);
        } else if (eWire === 0) {
          ePos = readVarint(entryBuf, ePos).newPos;
        } else if (eWire === 2) {
          ePos = readLengthDelimited(entryBuf, ePos).newPos;
        } else if (eWire === 1) {
          ePos = skipFixed(entryBuf, ePos, 8);
        } else if (eWire === 5) {
          ePos = skipFixed(entryBuf, ePos, 4);
        } else {
          throw new Error(`Unsupported protobuf wire type: ${eWire}`);
        }
        if (ePos <= eStart) throw new Error("Map entry did not advance");
      }

      if (key) {
        result[key] = segments;
      }
    } else if (wireType === 0) {
      pos = readVarint(buf, pos).newPos;
    } else if (wireType === 2) {
      pos = readLengthDelimited(buf, pos).newPos;
    } else if (wireType === 1) {
      pos = skipFixed(buf, pos, 8);
    } else if (wireType === 5) {
      pos = skipFixed(buf, pos, 4);
    } else {
      throw new Error(`Unsupported protobuf wire type: ${wireType}`);
    }

    if (pos <= startPos) throw new Error("Parser loop did not advance");
  }

  return result;
}
