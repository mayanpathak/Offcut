// V6.10 (v6.10implementation D-1111, §7.1): the one rule that turns the colour a person chose into the one
// that is drawn. It lives here, not in the scene, because Settings shows "on your shorts" without loading the
// render module; `fixtures/brand/colors.json` holds inputs and results, and the scene's test reads it too.
// Pure; it imports types only.

import type { BrandKit, DrawnBrand } from "../state/brand-store";

/** The least contrast a drawn colour has with the dark panel. 5.5 in P536; TE-82 on real pictures raised it once (P543, §7.1). */
export const BRAND_MIN_CONTRAST = 6.5;
/** Under this OKLCH chroma a colour is a grey, black or white: it is drawn white. */
export const NEUTRAL_CHROMA = 0.03;
/** Under this contrast with white a coloured word does not stand out from the white ones (Editorial's cream has 1.29). */
export const NEAR_WHITE = 1.25;
/** From this OKLCH chroma up a colour that light is seen as a colour of its own: pure yellow has 0.21, the palest yellows 0.12 (CP 2, Q5). */
export const PALE_CHROMA = 0.13;
/** The panel, and the outline, every style draws a word on. */
export const PANEL = "#101014";

/** The colours a person can choose by name (D-1156), in the order they are shown; their names are in `copy/brand.ts`. */
export const NAMED_COLORS = {
  red: "#ff3b30",
  orange: "#ff8a00",
  yellow: "#ffd60a",
  green: "#34c759",
  teal: "#14b8a6",
  blue: "#2f80ff",
  purple: "#9b51e0",
  pink: "#ff5fa2",
} as const;
export type NamedColor = keyof typeof NAMED_COLORS;

const WHITE = "#ffffff";
/** Halvings of an interval of 1: far finer than one step of an 8-bit channel. */
const HALVINGS = 24;

/** Why the drawn colour is what it is: the person's own, their colour made lighter, or white for a grey. */
export type DrawnWhy = "exact" | "lifted" | "neutral";
export type DrawnColor = { readonly hex: string; readonly why: DrawnWhy };

type Triple = readonly [number, number, number];

/** "#rrggbb", six digits, in either case. */
export function isHex(text: string): boolean {
  return /^#[0-9a-f]{6}$/iu.test(text);
}

/** "#abc" as "#aabbcc"; anything but three digits as it is. */
export function threeToSix(text: string): string {
  const [, r, g, b] = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/iu.exec(text) ?? [];
  return r === undefined || g === undefined || b === undefined ? text : `#${r}${r}${g}${g}${b}${b}`;
}

function toLinear(value: number): number {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function toByte(linear: number): number {
  const c = Math.min(1, Math.max(0, linear));
  return Math.round((c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055) * 255);
}

function linearOf(hex: string): Triple {
  const value = Number.parseInt(hex.slice(1), 16);
  return [toLinear((value >> 16) & 255), toLinear((value >> 8) & 255), toLinear(value & 255)];
}

function hexOf([r, g, b]: Triple): string {
  return `#${[r, g, b].map((c) => toByte(c).toString(16).padStart(2, "0")).join("")}`;
}

/** WCAG's relative luminance, and the contrast of two colours. */
function luminance(hex: string): number {
  const [r, g, b] = linearOf(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Linear sRGB to OKLab and back, by its published matrices (B. Ottosson, 2020). */
function toOklab([r, g, b]: Triple): Triple {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromOklab([lightness, a, b]: Triple): Triple {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** Lightness, chroma, and the hue in degrees, 0 to 360. */
export function oklch(hex: string): { readonly l: number; readonly c: number; readonly h: number } {
  const [l, a, b] = toOklab(linearOf(hex));
  return { l, c: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
}

/** The colour of this lightness and hue with as much of `chroma` as a screen shows. */
function shown(lightness: number, chroma: number, hue: number): string {
  const angle = (hue * Math.PI) / 180;
  const at = (c: number): Triple => fromOklab([lightness, c * Math.cos(angle), c * Math.sin(angle)]);
  const fits = (c: number): boolean => at(c).every((v) => v >= -1e-6 && v <= 1 + 1e-6);
  if (fits(chroma)) {
    return hexOf(at(chroma));
  }
  let [low, high] = [0, chroma];
  for (let i = 0; i < HALVINGS; i += 1) {
    const middle = (low + high) / 2;
    [low, high] = fits(middle) ? [middle, high] : [low, middle];
  }
  return hexOf(at(low));
}

/**
 * The colour that is drawn for the chosen `hex` ("#rrggbb"), by §7.1: a grey is white; a colour that reads on
 * the panel is itself; a darker one is raised in lightness, its hue kept, until it reads.
 */
export function drawnColor(hex: string): DrawnColor {
  const chosen = hex.toLowerCase();
  const { l, c, h } = oklch(chosen);
  if (c < NEUTRAL_CHROMA) {
    return { hex: WHITE, why: "neutral" };
  }
  if (contrast(chosen, PANEL) >= BRAND_MIN_CONTRAST) {
    return { hex: chosen, why: "exact" };
  }
  let [low, high] = [l, 1];
  for (let i = 0; i < HALVINGS; i += 1) {
    const middle = (low + high) / 2;
    [low, high] = contrast(shown(middle, c, h), PANEL) >= BRAND_MIN_CONTRAST ? [low, middle] : [middle, high];
  }
  return { hex: shown(high, c, h), why: "lifted" };
}

/** Whether a drawn colour is too close to white for a coloured word to be told from the white ones: as light, and pale (§7.1). */
export function closeToWhite(hex: string): boolean {
  return contrast(hex, WHITE) < NEAR_WHITE && oklch(hex).c < PALE_CHROMA;
}

/** What is drawn of a kit (§7.1): its colours as they are drawn, and only what changes something; `null` when nothing does. */
export function drawnOf(kit: BrandKit | null): DrawnBrand | null {
  if (kit === null) {
    return null;
  }
  const { main, second, font, logo, logoOn, corner } = kit;
  const drawn: DrawnBrand = {
    ...(main !== undefined && { main: drawnColor(main).hex }),
    // A second colour is drawn only beside a main one (§6.1).
    ...(main !== undefined && second !== undefined && { second: drawnColor(second).hex }),
    ...(font !== "modern" && { font }),
    ...(logo !== undefined && logoOn && { logo: { ...logo, corner } }),
  };
  return Object.keys(drawn).length === 0 ? null : drawn;
}
