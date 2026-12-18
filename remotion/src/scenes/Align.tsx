import React from "react";
import { AbsoluteFill } from "remotion";
import { RingAlign } from "../components/remocn/ring-align";
import { FRAUNCES_FAMILY } from "../fonts";
import { cream, gold } from "../theme";

/**
 * Scene 6: Lock-in alignment beat using remocn's ring-align with Mualim's
 * loaded Fraunces display face.
 */
export const Align: React.FC<{ accent?: string }> = ({ accent = gold }) => (
  <AbsoluteFill>
    <RingAlign
      word="Mualim"
      rings={6}
      accent={accent}
      ink={cream}
      background="transparent"
      fontFamily={FRAUNCES_FAMILY}
      glow={["#fff8e6", "#f2d29a", accent, "rgba(13,46,38,0.05)"]}
      grain={false}
    />
  </AbsoluteFill>
);
