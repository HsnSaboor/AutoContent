import React from "react";
import { AbsoluteFill, OffthreadVideo, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { BlackStage } from "./ParticleStage";

export const ScenicStage: React.FC<{
  bgVideo?: string;
  scrim?: number;
  particles?: number;
  children?: React.ReactNode;
}> = ({ bgVideo, scrim = 0.54, particles = 90, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (!bgVideo) {
    return <BlackStage particles={particles}>{children}</BlackStage>;
  }

  // Enforce a contrast floor so white/gold/emerald typography stays readable
  // even over bright snow, sunlit skies, or window highlights.
  const veil = Math.min(0.82, Math.max(0.5, scrim));
  // Subtle cinematic breathing drift so static scenic shots feel alive.
  const driftScale = 1.015 + Math.sin((frame / (fps * 14)) * Math.PI * 2) * 0.015;

  return (
    <AbsoluteFill style={{ backgroundColor: "#000000", overflow: "hidden" }}>
      <OffthreadVideo
        src={staticFile(bgVideo)}
        muted
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: `scale(${driftScale.toFixed(4)})`,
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
            "linear-gradient(180deg, rgba(3, 8, 7, 0.72) 0%, rgba(3, 8, 7, 0.14) 22%, rgba(3, 8, 7, 0.18) 70%, rgba(3, 8, 7, 0.78) 100%)",
          pointerEvents: "none",
        }}
      />
      {/* Center readability cushion + subtle outer vignette */}
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(95% 58% at 50% 45%, rgba(2, 7, 6, 0.28) 0%, rgba(2, 7, 6, 0.12) 55%, rgba(2, 6, 5, 0.56) 100%)",
          pointerEvents: "none",
        }}
      />
      {children}
    </AbsoluteFill>
  );
};
