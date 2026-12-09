import { NextRequest, NextResponse } from "next/server";
import type { CityCoordinate } from "@/types";
import {
  cleanLocationQuery,
  formatDisplayName,
  normalizeCityKey,
} from "@/data/cities";

type GeocodeSource = "photon" | "nominatim";

interface GeocodeSuccess {
  coordinate: CityCoordinate;
  source: GeocodeSource;
}

type GeocodeOutcome =
  | { status: "found"; data: GeocodeSuccess }
  | { status: "not_found" }
  | { status: "error" };

interface PhotonProperties {
  name?: string;
  countrycode?: string;
  osm_key?: string;
  osm_value?: string;
  type?: string;
  city?: string;
  county?: string;
  state?: string;
}

interface PhotonFeature {
  geometry?: {
    type?: string;
    coordinates?: [number, number];
  };
  properties?: PhotonProperties;
}

interface PhotonResponse {
  features?: PhotonFeature[];
}

interface NominatimResult {
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
  class?: string;
  type?: string;
}

const MIN_LON = 94.5;
const MAX_LON = 141.5;
const MIN_LAT = -11.5;
const MAX_LAT = 6.5;
const ID_BBOX = `${MIN_LON},${MIN_LAT},${MAX_LON},${MAX_LAT}`;
const REQUEST_TIMEOUT_MS = 8000;
const NOMINATIM_MIN_INTERVAL_MS = 1100;

const resultCache = new Map<string, GeocodeSuccess | null>();
const inFlight = new Map<string, Promise<GeocodeOutcome>>();

let nominatimQueue: Promise<void> = Promise.resolve();
let lastNominatimAt = 0;

function isWithinIndonesia(lon: number, lat: number): boolean {
  return (
    Number.isFinite(lon) &&
    Number.isFinite(lat) &&
    lon >= MIN_LON &&
    lon <= MAX_LON &&
    lat >= MIN_LAT &&
    lat <= MAX_LAT
  );
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchesQueryTokens(candidateName: string | undefined, query: string): boolean {
  if (!candidateName) return false;
  const normalizedCandidate = normalizeText(candidateName);
  const tokens = normalizeText(query)
    .split(" ")
    .filter((t) => t.length >= 2);

  if (tokens.length === 0) return false;
  return tokens.every((token) => normalizedCandidate.includes(token));
}

function isExactNameMatch(candidateName: string | undefined, query: string): boolean {
  if (!candidateName) return false;
  const cand = normalizeText(candidateName);
  const q = normalizeText(query);
  return cand === q || cand === `stasiun ${q}`;
}

async function fetchJsonWithTimeout<T>(url: string, headers?: Record<string, string>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers,
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function queryPhoton(
  rawQuery: string,
  cleanQuery: string
): Promise<{ ok: boolean; match: GeocodeSuccess | null }> {
  const displayName = formatDisplayName(rawQuery);
  let anySucceeded = false;

  // 1a: Railway station / halt priority
  try {
    const stationUrl =
      `https://photon.komoot.io/api/?q=${encodeURIComponent(cleanQuery)}` +
      `&bbox=${ID_BBOX}&osm_tag=railway&limit=8`;
    const data = await fetchJsonWithTimeout<PhotonResponse>(stationUrl);
    anySucceeded = true;

    const candidates = (data.features ?? [])
      .map((f) => {
        const coords = f.geometry?.coordinates;
        const props = f.properties;
        if (!coords || coords.length < 2 || !props) return null;
        const [lon, lat] = coords;
        if (!isWithinIndonesia(lon, lat)) return null;
        if (props.countrycode && props.countrycode.toUpperCase() !== "ID") return null;
        const osmVal = props.osm_value?.toLowerCase();
        if (osmVal !== "station" && osmVal !== "halt") return null;
        if (!matchesQueryTokens(props.name, cleanQuery)) return null;

        let score = 100;
        if (isExactNameMatch(props.name, cleanQuery)) score += 50;
        if (osmVal === "station") score += 10;
        return { lon, lat, score };
      })
      .filter((c): c is { lon: number; lat: number; score: number } => c !== null)
      .sort((a, b) => b.score - a.score);

    if (candidates.length > 0) {
      return {
        ok: true,
        match: {
          coordinate: {
            name: displayName,
            longitude: candidates[0].lon,
            latitude: candidates[0].lat,
          },
          source: "photon",
        },
      };
    }
  } catch (err) {
    console.warn("[geocode] Photon railway query failed:", err);
  }

  // 1b: General Indonesia place / station fallback
  try {
    const generalUrl =
      `https://photon.komoot.io/api/?q=${encodeURIComponent(cleanQuery)}` +
      `&bbox=${ID_BBOX}&limit=8`;
    const data = await fetchJsonWithTimeout<PhotonResponse>(generalUrl);
    anySucceeded = true;

    const candidates = (data.features ?? [])
      .map((f) => {
        const coords = f.geometry?.coordinates;
        const props = f.properties;
        if (!coords || coords.length < 2 || !props) return null;
        const [lon, lat] = coords;
        if (!isWithinIndonesia(lon, lat)) return null;
        if (props.countrycode && props.countrycode.toUpperCase() !== "ID") return null;

        const osmKey = props.osm_key?.toLowerCase() ?? "";
        const osmVal = props.osm_value?.toLowerCase() ?? "";
        const tokenMatch = matchesQueryTokens(props.name, cleanQuery);
        const isPlaceOrBoundary = osmKey === "place" || osmKey === "boundary";

        if (!tokenMatch && !isPlaceOrBoundary) return null;

        let score = 0;
        if (osmKey === "railway" && (osmVal === "station" || osmVal === "halt") && tokenMatch) {
          score += 120;
        } else if (
          osmKey === "place" &&
          (osmVal === "city" || osmVal === "town" || osmVal === "municipality")
        ) {
          score += 90;
        } else if (osmKey === "boundary" && osmVal === "administrative") {
          score += 80;
        } else if (osmKey === "place") {
          score += 65;
        } else {
          score += 30;
        }

        if (isExactNameMatch(props.name, cleanQuery)) score += 35;
        else if (tokenMatch) score += 20;

        if (!tokenMatch && score < 80) return null;

        return { lon, lat, score };
      })
      .filter((c): c is { lon: number; lat: number; score: number } => c !== null)
      .sort((a, b) => b.score - a.score);

    if (candidates.length > 0) {
      return {
        ok: true,
        match: {
          coordinate: {
            name: displayName,
            longitude: candidates[0].lon,
            latitude: candidates[0].lat,
          },
          source: "photon",
        },
      };
    }
  } catch (err) {
    console.warn("[geocode] Photon general query failed:", err);
  }

  return { ok: anySucceeded, match: null };
}

function scheduleNominatim<T>(task: () => Promise<T>): Promise<T> {
  const run = nominatimQueue.then(async () => {
    const elapsed = Date.now() - lastNominatimAt;
    if (elapsed < NOMINATIM_MIN_INTERVAL_MS) {
      await new Promise((resolve) => setTimeout(resolve, NOMINATIM_MIN_INTERVAL_MS - elapsed));
    }
    lastNominatimAt = Date.now();
    return task();
  });
  nominatimQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

async function queryNominatim(
  rawQuery: string,
  cleanQuery: string
): Promise<{ ok: boolean; match: GeocodeSuccess | null }> {
  const displayName = formatDisplayName(rawQuery);
  const headers = {
    "User-Agent": "gis-desire-lines/1.0 (+https://github.com/rizkyngrh23)",
    "Accept-Language": "id,en",
  };
  let anySucceeded = false;

  // 2a: Station search
  try {
    const stationUrl =
      `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=id&limit=5` +
      `&q=${encodeURIComponent(`Stasiun ${cleanQuery}`)}`;
    const items = await scheduleNominatim(() =>
      fetchJsonWithTimeout<NominatimResult[]>(stationUrl, headers)
    );
    anySucceeded = true;

    for (const item of items) {
      const lon = Number(item.lon);
      const lat = Number(item.lat);
      if (!isWithinIndonesia(lon, lat)) continue;
      if (item.class !== "railway" || (item.type !== "station" && item.type !== "halt")) continue;
      if (!matchesQueryTokens(item.name || item.display_name, cleanQuery)) continue;

      return {
        ok: true,
        match: {
          coordinate: { name: displayName, longitude: lon, latitude: lat },
          source: "nominatim",
        },
      };
    }
  } catch (err) {
    console.warn("[geocode] Nominatim station query failed:", err);
  }

  // 2b: General place search
  try {
    const generalUrl =
      `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=id&limit=5` +
      `&q=${encodeURIComponent(cleanQuery)}`;
    const items = await scheduleNominatim(() =>
      fetchJsonWithTimeout<NominatimResult[]>(generalUrl, headers)
    );
    anySucceeded = true;

    const scored = items
      .map((item) => {
        const lon = Number(item.lon);
        const lat = Number(item.lat);
        if (!isWithinIndonesia(lon, lat)) return null;
        const label = item.name || item.display_name;
        if (!matchesQueryTokens(label, cleanQuery)) return null;

        let score = 0;
        if (item.class === "railway" && (item.type === "station" || item.type === "halt")) {
          score += 120;
        } else if (item.class === "place" || item.class === "boundary") {
          score += 90;
        } else {
          score += 40;
        }
        if (isExactNameMatch(item.name, cleanQuery)) score += 30;
        return { lon, lat, score };
      })
      .filter((c): c is { lon: number; lat: number; score: number } => c !== null)
      .sort((a, b) => b.score - a.score);

    if (scored.length > 0) {
      return {
        ok: true,
        match: {
          coordinate: { name: displayName, longitude: scored[0].lon, latitude: scored[0].lat },
          source: "nominatim",
        },
      };
    }
  } catch (err) {
    console.warn("[geocode] Nominatim general query failed:", err);
  }

  return { ok: anySucceeded, match: null };
}

async function resolveGeocode(rawQuery: string, cleanQuery: string): Promise<GeocodeOutcome> {
  const photon = await queryPhoton(rawQuery, cleanQuery);
  if (photon.match) {
    return { status: "found", data: photon.match };
  }

  const nominatim = await queryNominatim(rawQuery, cleanQuery);
  if (nominatim.match) {
    return { status: "found", data: nominatim.match };
  }

  if (photon.ok || nominatim.ok) {
    return { status: "not_found" };
  }

  return { status: "error" };
}

export async function GET(request: NextRequest) {
  const rawQuery = (request.nextUrl.searchParams.get("q") ?? "").trim();
  if (rawQuery.length < 1 || rawQuery.length > 120) {
    return NextResponse.json(
      { found: false, coordinate: null, error: "Invalid query parameter 'q'" },
      { status: 400 }
    );
  }

  const cleanQuery = cleanLocationQuery(rawQuery) || rawQuery;
  const cacheKey = normalizeCityKey(cleanQuery);

  if (resultCache.has(cacheKey)) {
    const cached = resultCache.get(cacheKey) ?? null;
    if (cached) {
      return NextResponse.json({
        found: true,
        coordinate: {
          ...cached.coordinate,
          name: formatDisplayName(rawQuery),
        },
        source: cached.source,
      });
    }
    return NextResponse.json({ found: false, coordinate: null });
  }

  let pending = inFlight.get(cacheKey);
  if (!pending) {
    pending = resolveGeocode(rawQuery, cleanQuery).finally(() => {
      inFlight.delete(cacheKey);
    });
    inFlight.set(cacheKey, pending);
  }

  const outcome = await pending;

  if (outcome.status === "found") {
    resultCache.set(cacheKey, outcome.data);
    return NextResponse.json({
      found: true,
      coordinate: {
        ...outcome.data.coordinate,
        name: formatDisplayName(rawQuery),
      },
      source: outcome.data.source,
    });
  }

  if (outcome.status === "not_found") {
    resultCache.set(cacheKey, null);
    return NextResponse.json({ found: false, coordinate: null });
  }

  return NextResponse.json(
    { found: false, coordinate: null, error: "Geocoding service unavailable" },
    { status: 502 }
  );
}
