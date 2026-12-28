import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { font } from "../ds/tokens";

const BURST_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * Animated Follow + Like engagement pill driven purely by Remotion frame math
 * (spring + interpolate). Positioned cleanly above Shorts/Reels/TikTok HUDs.
 */
export const EngagementPrompt: React.FC<{
  vertical: boolean;
  durationInFrames?: number;
}> = ({ vertical, durationInFrames = 135 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Entrance & exit spring
  const enter = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 150, mass: 0.7 },
    durationInFrames: 22,
  });
  const exitStart = Math.max(40, durationInFrames - 20);
  const exit = spring({
    frame: frame - exitStart,
    fps,
    config: { damping: 20, stiffness: 140 },
    durationInFrames: 20,
  });

  const opacity = enter * (1 - exit);
  const translateY = interpolate(enter, [0, 1], [32, 0]) + interpolate(exit, [0, 1], [0, 22]);
  const scale = interpolate(enter, [0, 1], [0.9, 1]) * interpolate(exit, [0, 1], [1, 0.94]);

  // Phase 2: Like heart pop at frame 28
  const likeFrame = frame - 28;
  const liked = likeFrame >= 0;
  const likePop = liked
    ? spring({ frame: likeFrame, fps, config: { damping: 10, stiffness: 260, mass: 0.6 }, durationInFrames: 24 })
    : 0;
  const heartScale = liked
    ? 1 + Math.sin(Math.min(1, likePop) * Math.PI) * 0.34
    : 1;
  const burstProgress = liked ? interpolate(likeFrame, [0, 22], [0, 1], { extrapolateRight: "clamp" }) : 0;

  // Phase 3: Follow button click at frame 62
  const followFrame = frame - 62;
  const followed = followFrame >= 0;
  const followPop = followed
    ? spring({ frame: followFrame, fps, config: { damping: 14, stiffness: 220, mass: 0.6 }, durationInFrames: 22 })
    : 0;
  const followScale = followed
    ? 1 - Math.sin(Math.min(1, followPop) * Math.PI) * 0.08
    : 1;
  const sheenX = followed
    ? interpolate(followFrame, [0, 22], [-120, 220], { extrapolateRight: "clamp" })
    : -120;

  const s = vertical ? 1 : 0.96;

  return (
    <div
      style={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        opacity,
        transform: `translateY(${translateY}px) scale(${scale})`,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 18 * s,
          padding: `${12 * s}px ${20 * s}px`,
          borderRadius: 999,
          background:
            "linear-gradient(155deg, rgba(10, 19, 17, 0.84) 0%, rgba(6, 11, 10, 0.90) 100%)",
          border: "1.5px solid rgba(255, 224, 150, 0.36)",
          boxShadow:
            "0 14px 36px rgba(0,0,0,0.58), 0 0 24px rgba(220,165,76,0.16), inset 0 1px 0 rgba(255,255,255,0.28)",
          backdropFilter: "blur(16px) saturate(160%)",
        }}
      >
        {/* Like button with starburst */}
        <div
          style={{
            position: "relative",
            display: "inline-flex",
            alignItems: "center",
            gap: 10 * s,
            padding: `${8 * s}px ${16 * s}px`,
            borderRadius: 999,
            backgroundColor: liked ? "rgba(251, 113, 133, 0.16)" : "rgba(255, 255, 255, 0.06)",
            border: liked
              ? "1px solid rgba(251, 113, 133, 0.55)"
              : "1px solid rgba(255, 255, 255, 0.16)",
          }}
        >
          <div style={{ position: "relative", width: 24 * s, height: 24 * s, display: "flex", alignItems: "center", justifyContent: "center" }}>
            {liked && burstProgress < 1
              ? BURST_ANGLES.map((deg) => {
                  const rad = (deg * Math.PI) / 180;
                  const dist = interpolate(burstProgress, [0, 1], [6, 22 * s]);
                  const dotOpacity = interpolate(burstProgress, [0, 0.25, 1], [0, 1, 0]);
                  return (
                    <span
                      key={deg}
                      style={{
                        position: "absolute",
                        width: 4.5 * s,
                        height: 4.5 * s,
                        borderRadius: "50%",
                        backgroundColor: deg % 90 === 0 ? "#fb7185" : "#ffd57a",
                        transform: `translate(${Math.cos(rad) * dist}px, ${Math.sin(rad) * dist}px)`,
                        opacity: dotOpacity,
                      }}
                    />
                  );
                })
              : null}
            <svg
              width={22 * s}
              height={22 * s}
              viewBox="0 0 24 24"
              style={{ transform: `scale(${heartScale})`, overflow: "visible" }}
            >
              <path
                d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                fill={liked ? "#fb7185" : "none"}
                stroke={liked ? "#fb7185" : "#f4efe4"}
                strokeWidth={2}
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <span
            style={{
              fontFamily: font.sans,
              fontSize: 20 * s,
              fontWeight: 700,
              color: liked ? "#fecdd3" : "#f4efe4",
              textShadow: "0 2px 8px rgba(0,0,0,0.85)",
              letterSpacing: "0.01em",
            }}
          >
            {liked ? "Liked" : "Like"}
          </span>
        </div>

        {/* Follow button with animated state + sheen */}
        <div
          style={{
            position: "relative",
            overflow: "hidden",
            display: "inline-flex",
            alignItems: "center",
            gap: 9 * s,
            padding: `${9 * s}px ${22 * s}px`,
            borderRadius: 999,
            background: followed
              ? "linear-gradient(135deg, #259e75 0%, #34d399 100%)"
              : "linear-gradient(135deg, #d89b3c 0%, #f5c96e 100%)",
            color: "#06140f",
            boxShadow: followed
              ? "0 6px 20px rgba(52, 211, 153, 0.35)"
              : "0 6px 20px rgba(220, 165, 76, 0.35)",
            transform: `scale(${followScale})`,
          }}
        >
          {followed ? (
            <span
              style={{
                position: "absolute",
                top: "-30%",
                bottom: "-30%",
                width: "45%",
                transform: `translateX(${sheenX}%) rotate(14deg)`,
                background:
                  "linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.45) 50%, rgba(255,255,255,0) 100%)",
              }}
            />
          ) : null}
          <svg width={18 * s} height={18 * s} viewBox="0 0 24 24" fill="none">
            {followed ? (
              <path
                d="M5 13l4 4L19 7"
                stroke="#06140f"
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : (
              <path
                d="M12 5v14M5 12h14"
                stroke="#06140f"
                strokeWidth={3}
                strokeLinecap="round"
              />
            )}
          </svg>
          <span
            style={{
              position: "relative",
              fontFamily: font.sans,
              fontSize: 20 * s,
              fontWeight: 800,
              letterSpacing: "0.01em",
            }}
          >
            {followed ? "Following" : "Follow for Daily Quran"}
          </span>
        </div>
      </div>
    </div>
  );
};
