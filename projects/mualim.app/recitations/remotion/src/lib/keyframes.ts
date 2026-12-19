import { Easing, interpolate } from "remotion";

type Stop = {
  at: number;
  value: number;
  ease?: (t: number) => number;
};

/**
 * Multi-stop keyframe track. Each stop carries the easing used to reach it,
 * so one track can hold an overshoot and a settle.
 */
export const keyframes = (frame: number, stops: Stop[]): number => {
  const first = stops[0];
  const last = stops[stops.length - 1];
  if (!first || !last) return 0;
  if (frame <= first.at) return first.value;
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1];
    const b = stops[i];
    if (!a || !b) continue;
    if (frame <= b.at) {
      return interpolate(frame, [a.at, b.at], [a.value, b.value], {
        easing: b.ease ?? Easing.bezier(0.33, 0, 0.2, 1),
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      });
    }
  }
  return last.value;
};

export const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
export const EASE_IN_OUT = Easing.bezier(0.65, 0, 0.35, 1);
export const EASE_SNAP = Easing.bezier(0.16, 1, 0.3, 1);
