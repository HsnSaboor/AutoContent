import React from "react";
import { Audio, Sequence, staticFile } from "remotion";
import type { RecitationTrack } from "../data/recitation";
import { TOTAL_FRAMES } from "../timeline";

/**
 * Mounts the 48kHz stereo master mix built by scripts/mix-master-audio.ts
 * (ducked music bed + 9 Deepgram Odysseus cues + live cdn.mualim.app Quran
 * recitations + 62 Mixkit/Kenney/Remotion SFX cues) via Remotion's native
 * <Audio> so both Remotion Studio and faster-remotion render identical audio.
 */
export const Soundtrack: React.FC<{
  total?: number;
  recitations?: RecitationTrack[];
}> = ({ total = TOTAL_FRAMES }) => (
  <Sequence durationInFrames={total} name="Master soundtrack" layout="none">
    <Audio
      name="Mualim master mix"
      src={staticFile("audio/soundtrack-master.wav")}
      durationInFrames={total}
    />
  </Sequence>
);
