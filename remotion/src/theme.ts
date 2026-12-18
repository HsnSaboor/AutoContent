import { FRAUNCES_FAMILY, INTER_FAMILY, MONO_FAMILY } from "./fonts";

/** Brand palette, read from the live site's theme tokens. */
export const ink = "#04100d";
export const deep = "#071a16";
export const green = "#123a31";
export const greenMid = "#1d5a4a";
export const gold = "#dca54c";
export const goldLight = "#f2d29a";
export const cream = "#efe7d8";
export const muted = "#9db3ab";
export const paper = "#e9e3d7";

export const display = `"${FRAUNCES_FAMILY}", Georgia, serif`;
export const ui = `"${INTER_FAMILY}", system-ui, sans-serif`;
export const mono = `"${MONO_FAMILY}", ui-monospace, monospace`;
/** Lateef: the app's general Arabic face. */
export const arabic =
  '"Lateef", "Noto Naskh Arabic", "Traditional Arabic", serif';
/** Uthmani-Hafs: the COLRv1 face mualim.app uses for mushaf text. */
export const quran = '"Uthmani-Hafs", "Lateef", "Noto Naskh Arabic", serif';
