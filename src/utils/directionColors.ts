import type { DirectionColors, FlowDirection } from "@/types";

export const DEFAULT_DIRECTION_COLORS: DirectionColors = {
  KELUAR: "#800000",
  MASUK: "#246A4A",
  NONE: "#6366f1",
};

const STORAGE_KEY = "gis-desire-lines:direction-colors:v1";

export function isValidHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function hexToRgb(hex: string): [number, number, number] {
  const normalized = hex.trim();
  if (!isValidHexColor(normalized)) {
    return [99, 102, 241];
  }
  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);
  return [r, g, b];
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

function channelLuminance(c255: number): number {
  const srgb = c255 / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

export function readableOnDark(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const lum =
    0.2126 * channelLuminance(r) +
    0.7152 * channelLuminance(g) +
    0.0722 * channelLuminance(b);

  if (lum >= 0.18) {
    return isValidHexColor(hex) ? hex.trim() : DEFAULT_DIRECTION_COLORS.NONE;
  }

  // Blend toward white until luminance is comfortable on dark surfaces while preserving hue
  let nr = r;
  let ng = g;
  let nb = b;
  for (let step = 1; step <= 10; step++) {
    const t = step * 0.08;
    nr = Math.round(r + (255 - r) * t);
    ng = Math.round(g + (255 - g) * t);
    nb = Math.round(b + (255 - b) * t);
    const nextLum =
      0.2126 * channelLuminance(nr) +
      0.7152 * channelLuminance(ng) +
      0.0722 * channelLuminance(nb);
    if (nextLum >= 0.22) break;
  }

  const toHex = (n: number) => n.toString(16).padStart(2, "0");
  return `#${toHex(nr)}${toHex(ng)}${toHex(nb)}`;
}

export function loadSavedDirectionColors(): DirectionColors {
  if (typeof window === "undefined") {
    return { ...DEFAULT_DIRECTION_COLORS };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_DIRECTION_COLORS };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ...DEFAULT_DIRECTION_COLORS };
    }
    const rec = parsed as Partial<Record<FlowDirection, unknown>>;
    return {
      KELUAR: isValidHexColor(rec.KELUAR) ? rec.KELUAR.trim() : DEFAULT_DIRECTION_COLORS.KELUAR,
      MASUK: isValidHexColor(rec.MASUK) ? rec.MASUK.trim() : DEFAULT_DIRECTION_COLORS.MASUK,
      NONE: isValidHexColor(rec.NONE) ? rec.NONE.trim() : DEFAULT_DIRECTION_COLORS.NONE,
    };
  } catch (err) {
    console.warn("[directionColors] Failed to read saved colors:", err);
    return { ...DEFAULT_DIRECTION_COLORS };
  }
}

export function saveDirectionColors(colors: DirectionColors): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(colors));
  } catch (err) {
    console.warn("[directionColors] Failed to save colors:", err);
  }
}
