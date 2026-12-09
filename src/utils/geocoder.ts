import type { CityCoordinate } from "@/types";

const STORAGE_KEY = "gis-desire-lines:geocoded-coords:v1";

export type GeocodeClientResult =
  | { status: "found"; coordinate: CityCoordinate }
  | { status: "not_found" }
  | { status: "error" };

function isValidCityCoordinate(value: unknown): value is CityCoordinate {
  if (!value || typeof value !== "object") return false;
  const rec = value as Record<string, unknown>;
  return (
    typeof rec.name === "string" &&
    rec.name.trim().length > 0 &&
    typeof rec.longitude === "number" &&
    Number.isFinite(rec.longitude) &&
    typeof rec.latitude === "number" &&
    Number.isFinite(rec.latitude)
  );
}

export function loadCachedCoordinates(): Record<string, CityCoordinate> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};

    const clean: Record<string, CityCoordinate> = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (isValidCityCoordinate(val)) {
        clean[key] = val;
      }
    }
    return clean;
  } catch (err) {
    console.warn("[geocoder] Failed to read cached coordinates:", err);
    return {};
  }
}

export function saveCachedCoordinates(coords: Record<string, CityCoordinate>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(coords));
  } catch (err) {
    console.warn("[geocoder] Failed to save cached coordinates:", err);
  }
}

export async function geocodeCity(cityName: string): Promise<GeocodeClientResult> {
  try {
    const res = await fetch(`/api/geocode?q=${encodeURIComponent(cityName)}`, {
      cache: "no-store",
    });
    if (!res.ok) {
      return { status: "error" };
    }
    const data: unknown = await res.json();
    if (!data || typeof data !== "object") {
      return { status: "error" };
    }
    const payload = data as { found?: unknown; coordinate?: unknown };
    if (payload.found === true && isValidCityCoordinate(payload.coordinate)) {
      return { status: "found", coordinate: payload.coordinate };
    }
    if (payload.found === false) {
      return { status: "not_found" };
    }
    return { status: "error" };
  } catch (err) {
    console.warn(`[geocoder] Request failed for "${cityName}":`, err);
    return { status: "error" };
  }
}
