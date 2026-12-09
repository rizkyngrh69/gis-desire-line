"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import type { DesireLineRecord, AppMode, CityCoordinate, CorridorLimit, DirectionColors, FlowDirection } from "@/types";
import { buildArcData } from "@/utils/arcBuilder";
import { buildCorridors, filterArcsByCorridorLimit } from "@/utils/corridorBuilder";
import { normalizeCityKey } from "@/data/cities";
import {
  DEFAULT_DIRECTION_COLORS,
  isValidHexColor,
  loadSavedDirectionColors,
  saveDirectionColors,
} from "@/utils/directionColors";
import {
  geocodeCity,
  loadCachedCoordinates,
  saveCachedCoordinates,
} from "@/utils/geocoder";
import ControlPanel from "@/components/ControlPanel/ControlPanel";
import CorridorRecap from "@/components/CorridorRecap/CorridorRecap";
import TrainProcessorPanel from "@/components/TrainProcessor/TrainProcessorPanel";
import Launcher from "@/components/Launcher/Launcher";

const DesireLineMap = dynamic(
  () => import("@/components/Map/DesireLineMap"),
  { ssr: false }
);

export default function HomePage() {
  const [appMode, setAppMode] = useState<AppMode>("launcher");
  const [records, setRecords] = useState<DesireLineRecord[]>([]);
  const [maxArcWidth, setMaxArcWidth] = useState<number>(12);
  const [lineWeightMode, setLineWeightMode] = useState<import("@/types").LineWeightMode>("weighted");
  const [arrowStyle, setArrowStyle] = useState<import("@/types").ArrowStyle>("none");
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [recapOpen, setRecapOpen] = useState<boolean>(true);
  const [corridorLimit, setCorridorLimit] = useState<CorridorLimit>(20);
  const [highlightedCorridorKey, setHighlightedCorridorKey] = useState<string | null>(null);
  const [directionColors, setDirectionColors] = useState<DirectionColors>(() => ({
    ...DEFAULT_DIRECTION_COLORS,
  }));
  const [dynamicCoords, setDynamicCoords] = useState<Record<string, CityCoordinate>>({});
  const [cacheReady, setCacheReady] = useState<boolean>(false);
  const [resolvingKeys, setResolvingKeys] = useState<Set<string>>(() => new Set());
  const [failedKeys, setFailedKeys] = useState<Record<string, "not_found" | "error">>({});
  const [retryVersion, setRetryVersion] = useState<number>(0);

  const inFlightRef = useRef<Set<string>>(new Set());
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    const savedColors = loadSavedDirectionColors();
    setDirectionColors(savedColors);
    const cached = loadCachedCoordinates();
    if (Object.keys(cached).length > 0) {
      setDynamicCoords(cached);
    }
    setCacheReady(true);
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleDirectionColorChange = useCallback((dir: FlowDirection, hex: string) => {
    if (!isValidHexColor(hex)) return;
    setDirectionColors((prev) => {
      const next = { ...prev, [dir]: hex };
      saveDirectionColors(next);
      return next;
    });
  }, []);

  const handleResetDirectionColors = useCallback(() => {
    const reset = { ...DEFAULT_DIRECTION_COLORS };
    setDirectionColors(reset);
    saveDirectionColors(reset);
  }, []);

  const { arcs, unknownCities } = useMemo(
    () => buildArcData(records, dynamicCoords),
    [records, dynamicCoords]
  );

  const corridors = useMemo(() => buildCorridors(arcs), [arcs]);

  const visibleArcs = useMemo(
    () => filterArcsByCorridorLimit(arcs, corridors, corridorLimit),
    [arcs, corridors, corridorLimit]
  );

  const visibleCorridors = useMemo(
    () => (corridorLimit === "all" ? corridors : corridors.slice(0, corridorLimit)),
    [corridors, corridorLimit]
  );

  const effectiveHighlight = useMemo(() => {
    if (!highlightedCorridorKey) return null;
    return visibleCorridors.some((c) => c.key === highlightedCorridorKey)
      ? highlightedCorridorKey
      : null;
  }, [highlightedCorridorKey, visibleCorridors]);

  const stats = useMemo(() => {
    const keluar = visibleArcs.filter((a) => a.direction === "KELUAR");
    const masuk  = visibleArcs.filter((a) => a.direction === "MASUK");
    const none   = visibleArcs.filter((a) => a.direction === "NONE");
    return {
      total: visibleArcs.length,
      keluarCount: keluar.length,
      masukCount:  masuk.length,
      noneCount:   none.length,
      keluarPax:   keluar.reduce((s, a) => s + a.totalPassengers, 0),
      masukPax:    masuk.reduce((s, a) => s + a.totalPassengers, 0),
      nonePax:     none.reduce((s, a) => s + a.totalPassengers, 0),
      totalPax:    visibleArcs.reduce((s, a) => s + a.totalPassengers, 0),
    };
  }, [visibleArcs]);

  useEffect(() => {
    if (!cacheReady || unknownCities.length === 0) return;

    const toResolve: Array<{ raw: string; key: string }> = [];
    const seenKeys = new Set<string>();

    for (const city of unknownCities) {
      const key = normalizeCityKey(city);
      if (!key || seenKeys.has(key)) continue;
      if (failedKeys[key] || inFlightRef.current.has(key)) continue;
      seenKeys.add(key);
      toResolve.push({ raw: city, key });
    }

    if (toResolve.length === 0) return;

    for (const item of toResolve) {
      inFlightRef.current.add(item.key);
    }
    setResolvingKeys((prev) => {
      const next = new Set(prev);
      for (const item of toResolve) next.add(item.key);
      return next;
    });

    const CONCURRENCY = 3;
    let cursor = 0;

    async function worker(): Promise<void> {
      while (cursor < toResolve.length) {
        const item = toResolve[cursor++];
        try {
          const res = await geocodeCity(item.raw);
          if (!mountedRef.current) return;

          if (res.status === "found") {
            setDynamicCoords((prev) => {
              const merged = { ...prev, [item.key]: res.coordinate };
              saveCachedCoordinates(merged);
              return merged;
            });
          } else {
            setFailedKeys((prev) => ({ ...prev, [item.key]: res.status }));
          }
        } finally {
          inFlightRef.current.delete(item.key);
          if (mountedRef.current) {
            setResolvingKeys((prev) => {
              if (!prev.has(item.key)) return prev;
              const next = new Set(prev);
              next.delete(item.key);
              return next;
            });
          }
        }
      }
    }

    const workers = Array.from(
      { length: Math.min(CONCURRENCY, toResolve.length) },
      () => worker()
    );
    void Promise.all(workers);
  }, [unknownCities, cacheReady, failedKeys, retryVersion]);

  const { resolvingCities, unresolvedCities } = useMemo(() => {
    const resolving: string[] = [];
    const unresolved: string[] = [];
    for (const city of unknownCities) {
      const key = normalizeCityKey(city);
      if (!cacheReady || resolvingKeys.has(key)) {
        resolving.push(city);
      } else if (failedKeys[key]) {
        unresolved.push(city);
      } else {
        resolving.push(city);
      }
    }
    return { resolvingCities: resolving, unresolvedCities: unresolved };
  }, [unknownCities, cacheReady, resolvingKeys, failedKeys]);

  const handleRetryGeocode = useCallback(() => {
    setFailedKeys({});
    setRetryVersion((v) => v + 1);
  }, []);

  if (appMode === "launcher") {
    return <Launcher onSelect={setAppMode} />;
  }

  if (appMode === "train-processor") {
    return (
      <div className="flex h-screen w-screen overflow-hidden bg-surface text-white">
        <TrainProcessorPanel onBack={() => setAppMode("launcher")} />
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-surface text-white">
      <div
        className={`transition-all duration-300 ease-in-out overflow-hidden shrink-0 ${
          sidebarOpen ? "w-80" : "w-0"
        }`}
      >
        <ControlPanel
          records={records}
          onRecordsChange={setRecords}
          maxArcWidth={maxArcWidth}
          onMaxArcWidthChange={setMaxArcWidth}
          lineWeightMode={lineWeightMode}
          onLineWeightModeChange={setLineWeightMode}
          arrowStyle={arrowStyle}
          onArrowStyleChange={setArrowStyle}
          unknownCities={unresolvedCities}
          resolvingCities={resolvingCities}
          onRetryGeocode={handleRetryGeocode}
          directionColors={directionColors}
          onDirectionColorChange={handleDirectionColorChange}
          onResetDirectionColors={handleResetDirectionColors}
          onSwitchMode={() => setAppMode("launcher")}
        />
      </div>

      <main className="flex-1 relative h-full">
        <DesireLineMap
          arcs={visibleArcs}
          maxArcWidth={maxArcWidth}
          lineWeightMode={lineWeightMode}
          arrowStyle={arrowStyle}
          directionColors={directionColors}
          highlightedCorridorKey={effectiveHighlight}
          onCorridorSelect={setHighlightedCorridorKey}
        />

        <button
          onClick={() => setSidebarOpen((v) => !v)}
          className="absolute top-4 left-4 z-20 bg-panel/90 border border-border rounded-lg w-8 h-8 flex items-center justify-center text-muted hover:text-white hover:border-accent transition-colors backdrop-blur-sm shadow-lg"
          title={sidebarOpen ? "Hide sidebar" : "Show sidebar"}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            {sidebarOpen ? (
              <>
                <line x1="1" y1="2" x2="1" y2="12" />
                <polyline points="9,4 5,7 9,10" />
              </>
            ) : (
              <>
                <line x1="1" y1="2" x2="1" y2="12" />
                <polyline points="5,4 9,7 5,10" />
              </>
            )}
          </svg>
        </button>

        {arcs.length > 0 && !recapOpen && (
          <button
            onClick={() => setRecapOpen(true)}
            className="absolute top-4 right-4 z-20 bg-panel/90 border border-border rounded-lg px-3 py-1.5 text-xs font-semibold text-muted hover:text-white hover:border-accent transition-colors backdrop-blur-sm shadow-lg"
            title="Show corridor recap"
          >
            Koridor ({corridors.length})
          </button>
        )}
      </main>

      {arcs.length > 0 && (
        <div
          className={`transition-all duration-300 ease-in-out overflow-hidden shrink-0 ${
            recapOpen ? "w-80" : "w-0"
          }`}
        >
          <CorridorRecap
            corridors={corridors}
            corridorLimit={corridorLimit}
            onCorridorLimitChange={setCorridorLimit}
            highlightedCorridorKey={effectiveHighlight}
            onHighlightCorridor={setHighlightedCorridorKey}
            directionColors={directionColors}
            stats={stats}
            onClose={() => setRecapOpen(false)}
          />
        </div>
      )}
    </div>
  );
}
