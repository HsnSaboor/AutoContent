import React from "react";
import { AbsoluteFill, OffthreadVideo, staticFile } from "remotion";
import { BlackStage } from "./ParticleStage";

export const ScenicStage: React.FC<{
  bgVideo?: string;
  scrim?: number;
  particles?: number;
  children?: React.ReactNode;
}> = ({ bgVideo, scrim = 0.5, particles = 90, children }) => {
  if (!bgVideo) {
    return <BlackStage particles={particles}>{children}</BlackStage>;
  }

  const veil = Math.min(0.85, Math.max(0.2, scrim));

  return (
    <AbsoluteFill style={{ backgroundColor: "#000000" }}>
      <OffthreadVideo
        src={staticFile(bgVideo)}
        muted
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
        }}
      />
      {/* Uniform dark atmospheric veil for overall text contrast */}
      <AbsoluteFill
        style={{
          backgroundColor: `rgba(4, 10, 9, ${veil})`,
          pointerEvents: "none",
        }}
      />
      {/* Top & bottom soft edge gradients protecting Header and Footer/BottomRail */}
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(180deg, rgba(4, 10, 9, 0.55) 0%, rgba(4, 10, 9, 0) 24%, rgba(4, 10, 9, 0) 74%, rgba(4, 10, 9, 0.62) 100%)",
          pointerEvents: "none",
        }}
      />
      {/* Subtle radial vignette focusing attention on the center ayah */}
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(115% 80% at 50% 48%, transparent 38%, rgba(2, 6, 5, 0.58) 100%)",
          pointerEvents: "none",
        }}
      />
      {children}
    </AbsoluteFill>
  );
};
