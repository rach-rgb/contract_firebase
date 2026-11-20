// Visual tokens for the demo video. Colours match the app (src/styles/base.css) so recordings and
// motion graphics read as one product. Teal = data on this device, indigo = online.
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadSans } from "@remotion/google-fonts/SchibstedGrotesk";
import { loadFont as loadSerif } from "@remotion/google-fonts/SourceSerif4";

const sans = loadSans("normal", { weights: ["400", "500", "600", "700"], subsets: ["latin"] });
const serif = loadSerif("normal", { weights: ["400", "600"], subsets: ["latin"] });
const serifItalic = loadSerif("italic", { weights: ["400", "600"], subsets: ["latin"] });
const mono = loadMono("normal", { weights: ["500", "700"], subsets: ["latin"] });

export const FONTS = {
  sans: sans.fontFamily,
  serif: serif.fontFamily || serifItalic.fontFamily,
  mono: mono.fontFamily,
};

export const C = {
  paper: "#eef2f1",
  sheet: "#fbfcfb",
  ink: "#16222a",
  muted: "#5b6b73",
  rule: "#d5dedc",
  device: "#0b6b66",
  deviceTint: "#d6ece9",
  cloud: "#2b3478",
  cloudTint: "#dfe2f3",
  shadow: "#1b2a33",
} as const;

export const W = 1920;
export const H = 1080;

/** The recording card inside the data-location frame (output pixels). */
export const CARD = { x: 240, y: 84, w: 1440, h: 810 } as const;
/** Recordings are cut at 1920×1080; overlays are written in those pixels and scaled into the card. */
export const CLIP_SCALE = CARD.w / 1920;
/** Caption band under the card. */
export const CAPTION_Y = 918;
export const BAND = 60;
