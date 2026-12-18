/**
 * End card narration, Deepgram Aura (orion). Cached in public/tts.
 * "Mu-ah-lim" is the owner-approved pronunciation spelling (choice 03 of
 * eight auditioned takes): Aura reads "Mualim" as "muleem" otherwise.
 * A TTS to STT round trip transcribes this line back as "mualim.app".
 */
export const CTA_TTS = {
  audioFile: "tts/cta.wav",
  durationSec: 3.64,
  text: "Start reading free at Mualim dot app.",
  spokenText: "Start reading free at Mu-ah-lim dot app.",
} as const;
