"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import DeckGL from "@deck.gl/react";
import { ArcLayer, PathLayer, IconLayer, TextLayer, ScatterplotLayer } from "@deck.gl/layers";
import { Map } from "react-map-gl/maplibre";
import type { MapViewState, PickingInfo } from "@deck.gl/core";
import type { ArcDatum, ArrowStyle, DirectionColors, FlowDirection, LineWeightMode } from "@/types";
import { hexToRgb, readableOnDark } from "@/utils/directionColors";
import { buildCorridors, getCorridorKey } from "@/utils/corridorBuilder";
import ExportModal from "@/components/ExportModal/ExportModal";

const VIEW_STATE_3D: MapViewState = {
  longitude: 112.0,
  latitude: -6.8,
  zoom: 5.5,
  pitch: 45,
  bearing: 0,
  transitionDuration: 600,
};

const VIEW_STATE_2D: MapViewState = {
  longitude: 112.0,
  latitude: -6.8,
  zoom: 5.5,
  pitch: 0,
  bearing: 0,
  transitionDuration: 600,
};

const BASEMAPS = [
  { id: "dark",       label: "Dark",         url: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",            attribution: "© CARTO · © OpenStreetMap contributors" },
  { id: "dark-clean", label: "Dark Clean",   url: "https://basemaps.cartocdn.com/gl/dark-matter-nolabels-gl-style/style.json",   attribution: "© CARTO · © OpenStreetMap contributors" },
  { id: "light",      label: "Light",        url: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",               attribution: "© CARTO · © OpenStreetMap contributors" },
  { id: "light-clean",label: "Light Clean",  url: "https://basemaps.cartocdn.com/gl/positron-nolabels-gl-style/style.json",      attribution: "© CARTO · © OpenStreetMap contributors" },
  { id: "voyager",    label: "Voyager",      url: "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json",                attribution: "© CARTO · © OpenStreetMap contributors" },
  { id: "blank",      label: "Blank",        url: "https://demotiles.maplibre.org/style.json",                                   attribution: "© MapLibre" },
] as const;
type BasemapId = (typeof BASEMAPS)[number]["id"];

interface TooltipData {
  x: number;
  y: number;
  from: string;
  to: string;
  passengers: number;
  rank: number;
  direction: FlowDirection;
}

const ARROW_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><polygon points="32,4 56,60 32,46 8,60" fill="white"/></svg>`;
const ARROW_ICON_URL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(ARROW_SVG)}`;
const ARROW_ICON_MAPPING = { arrow: { x: 0, y: 0, width: 64, height: 64, mask: true } };

function getBearing(from: [number, number], to: [number, number]): number {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  return -(Math.atan2(dx, dy) * (180 / Math.PI));
}

function perpOffset(
  from: [number, number],
  to: [number, number],
  scale: number
): [number, number] {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  return [(-dy / len) * scale, (dx / len) * scale];
}

function buildCurvedPath(
  from: [number, number],
  to: [number, number],
  side: number,
  segments = 20
): [number, number][] {
  const cFrom = from[0] <= to[0] ? from : to;
  const cTo = from[0] <= to[0] ? to : from;
  const mx = (cFrom[0] + cTo[0]) / 2;
  const my = (cFrom[1] + cTo[1]) / 2;
  const dist = Math.sqrt((cTo[0] - cFrom[0]) ** 2 + (cTo[1] - cFrom[1]) ** 2);
  const bulge = Math.max(0.08, dist * 0.15) * side;
  const [px, py] = perpOffset(cFrom, cTo, bulge);
  const cx = mx + px;
  const cy = my + py;
  const pts: [number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const u = 1 - t;
    const x = u * u * from[0] + 2 * u * t * cx + t * t * to[0];
    const y = u * u * from[1] + 2 * u * t * cy + t * t * to[1];
    pts.push([x, y]);
  }
  return pts;
}

interface DesireLineMapProps {
  arcs: ArcDatum[];
  maxArcWidth: number;
  lineWeightMode: LineWeightMode;
  arrowStyle: ArrowStyle;
  directionColors: DirectionColors;
  highlightedCorridorKey: string | null;
  onCorridorSelect: (key: string | null) => void;
}

export default function DesireLineMap({
  arcs,
  maxArcWidth,
  lineWeightMode,
  arrowStyle,
  directionColors,
  highlightedCorridorKey,
  onCorridorSelect,
}: DesireLineMapProps) {
  const [mounted, setMounted] = useState(false);
  const [is3D, setIs3D] = useState(true);
  const [viewState, setViewState] = useState<MapViewState>(VIEW_STATE_3D);
  const [tooltip, setTooltip] = useState<TooltipData | null>(null);
  const [basemapId, setBasemapId] = useState<BasemapId>("dark");
  const currentBasemap = BASEMAPS.find((b) => b.id === basemapId)!;
  const mapStyle = currentBasemap.url;
  const basemapIsLight = basemapId === "light" || basemapId === "light-clean" || basemapId === "voyager";
  const [showLabels, setShowLabels] = useState(true);
  const [exportCanvas, setExportCanvas] = useState<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const deckSnapshotRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  function toggleView(): void {
    const next = !is3D;
    setIs3D(next);
    setViewState((prev) => ({
      ...prev,
      ...(next ? VIEW_STATE_3D : VIEW_STATE_2D),
    }));
  }

  const maxPassengers = useMemo(
    () => Math.max(...arcs.map((a) => a.totalPassengers), 1),
    [arcs]
  );

  const maxRankByDir = useMemo(() => {
    const map: Record<string, number> = {};
    for (const a of arcs) {
      const dir = a.direction ?? "NONE";
      map[dir] = Math.max(map[dir] ?? 0, a.rank);
    }
    return map;
  }, [arcs]);

  const cityNodes = useMemo(() => {
    const seen: Record<string, { name: string; coordinates: [number, number] }> = {};
    for (const arc of arcs) {
      if (!seen[arc.from.name]) seen[arc.from.name] = arc.from;
      if (!seen[arc.to.name])   seen[arc.to.name]   = arc.to;
    }
    return Object.values(seen);
  }, [arcs]);

  const hoverHandler = (info: PickingInfo) => {
    if (info.object) {
      setTooltip({
        x: info.x,
        y: info.y,
        from: info.object.from.name,
        to: info.object.to.name,
        passengers: info.object.totalPassengers,
        rank: info.object.rank,
        direction: info.object.direction ?? "NONE",
      });
    } else {
      setTooltip(null);
    }
  };

  const rankWeight = (rank: number, dir: string): number => {
    const maxR = maxRankByDir[dir] ?? rank;
    if (maxR <= 1) return 1;
    return 1 - ((rank - 1) / (maxR - 1)) * 0.85;
  };

  const isArcHighlighted = (d: ArcDatum): boolean =>
    highlightedCorridorKey === null ||
    getCorridorKey(d.from.name, d.to.name) === highlightedCorridorKey;

  const resolveWidth = (d: ArcDatum) => {
    const base =
      lineWeightMode === "weighted"
        ? Math.max(1, rankWeight(d.rank, d.direction ?? "NONE") * maxArcWidth)
        : 2;
    if (highlightedCorridorKey !== null && isArcHighlighted(d)) {
      return Math.max(base * 1.25, 4);
    }
    return base;
  };

  const resolveAlpha = (d: ArcDatum) => {
    if (highlightedCorridorKey !== null) {
      return isArcHighlighted(d) ? 255 : 28;
    }
    return lineWeightMode === "weighted"
      ? Math.round(60 + rankWeight(d.rank, d.direction ?? "NONE") * 185)
      : 180;
  };

  const resolveColor = (
    d: ArcDatum
  ): [number, number, number, number] => {
    const [r, g, b] = hexToRgb(directionColors[d.direction ?? "NONE"]);
    return [r, g, b, resolveAlpha(d)];
  };

  const clickHandler = (info: PickingInfo) => {
    if (!info.object) return;
    const datum = info.object as ArcDatum;
    const key = getCorridorKey(datum.from.name, datum.to.name);
    onCorridorSelect(key === highlightedCorridorKey ? null : key);
  };

  const layers = useMemo(() => {
    const trigger = { lineWeightMode, maxArcWidth, maxPassengers, directionColors, highlightedCorridorKey };

    const highlightedCities = highlightedCorridorKey
      ? new Set(highlightedCorridorKey.split("::"))
      : null;

    const dirSide = (d: ArcDatum) => d.direction === "KELUAR" ? 1 : d.direction === "MASUK" ? -1 : 0;

    const lineLayer = is3D
      ? new ArcLayer<ArcDatum>({
          id: "desire-lines-arc",
          data: arcs,
          pickable: true,
          getWidth: (d) => resolveWidth(d),
          getSourcePosition: (d) => d.from.coordinates,
          getTargetPosition: (d) => d.to.coordinates,
          getHeight: (d) => d.direction === "KELUAR" ? 1.0 : d.direction === "MASUK" ? 0.6 : 0.8,
          getSourceColor: (d) => resolveColor(d),
          getTargetColor: (d) => resolveColor(d),
          onHover: hoverHandler,
          onClick: clickHandler,
          updateTriggers: {
            getWidth: trigger,
            getSourceColor: trigger,
            getTargetColor: trigger,
          },
        })
      : new PathLayer<ArcDatum>({
          id: "desire-lines-curved",
          data: arcs,
          pickable: true,
          getPath: (d) => buildCurvedPath(d.from.coordinates, d.to.coordinates, dirSide(d)),
          getWidth: (d) => resolveWidth(d),
          getColor: (d) => resolveColor(d),
          widthUnits: "pixels",
          widthMinPixels: 1,
          jointRounded: true,
          capRounded: true,
          onHover: hoverHandler,
          onClick: clickHandler,
          updateTriggers: {
            getPath: trigger,
            getWidth: trigger,
            getColor: trigger,
          },
        });

    const arrowLayer =
      arrowStyle === "arrowhead"
        ? new IconLayer<ArcDatum>({
            id: "desire-lines-arrows",
            data: arcs,
            pickable: false,
            billboard: true,
            iconAtlas: ARROW_ICON_URL,
            iconMapping: ARROW_ICON_MAPPING,
            getIcon: () => "arrow",
            getPosition: (d) => d.to.coordinates,
            getSize: lineWeightMode === "weighted"
              ? (d) => Math.max(18, rankWeight(d.rank, d.direction ?? "NONE") * 40)
              : 22,
            sizeMinPixels: 16,
            getColor: (d) => resolveColor(d),
            getAngle: (d) => getBearing(d.from.coordinates, d.to.coordinates),
            updateTriggers: {
              getSize: trigger,
              getColor: trigger,
              getAngle: {},
            },
          })
        : null;

    const nodeCircleLayer = cityNodes.length > 0
      ? new ScatterplotLayer({
          id: "city-nodes",
          data: cityNodes,
          getPosition: (d) => d.coordinates,
          getRadius: 6000,
          radiusUnits: "meters",
          radiusMinPixels: 5,
          radiusMaxPixels: 22,
          getFillColor: (d) =>
            !highlightedCities || highlightedCities.has(d.name.toUpperCase())
              ? [255, 240, 180, highlightedCities ? 120 : 60]
              : [255, 240, 180, 20],
          getLineColor: (d) =>
            !highlightedCities || highlightedCities.has(d.name.toUpperCase())
              ? [255, 235, 160, highlightedCities ? 255 : 220]
              : [255, 235, 160, 50],
          stroked: true,
          filled: true,
          lineWidthMinPixels: 1.5,
          pickable: false,
          updateTriggers: {
            getFillColor: highlightedCorridorKey,
            getLineColor: highlightedCorridorKey,
          },
        })
      : null;

    const labelLayer = showLabels && cityNodes.length > 0
      ? new TextLayer({
          id: "city-labels",
          data: cityNodes,
          getPosition: (d) => d.coordinates,
          getText: (d) => d.name,
          getSize: 12,
          getColor: (d) =>
            !highlightedCities || highlightedCities.has(d.name.toUpperCase())
              ? [255, 255, 255, highlightedCities ? 245 : 210]
              : [255, 255, 255, 75],
          getBackgroundColor: [15, 17, 23, 180],
          background: true,
          backgroundPadding: [3, 2, 3, 2],
          getBorderColor: [42, 45, 62, 200],
          getBorderWidth: 1,
          fontFamily: '"Inter", system-ui, sans-serif',
          fontWeight: 600,
          getTextAnchor: "middle",
          getAlignmentBaseline: "bottom",
          getPixelOffset: [0, -6],
          pickable: false,
          billboard: true,
          parameters: { depthTest: false },
          updateTriggers: {
            getColor: highlightedCorridorKey,
          },
        })
      : null;

    return [lineLayer, arrowLayer, nodeCircleLayer, labelLayer].filter(Boolean);
  }, [arcs, maxPassengers, maxRankByDir, maxArcWidth, is3D, lineWeightMode, arrowStyle, showLabels, cityNodes, directionColors, highlightedCorridorKey]);

  const exportCorridors = useMemo(() => buildCorridors(arcs), [arcs]);

  function openExportModal(): void {
    const container = containerRef.current;
    if (!container) return;
    const mapCanvas = container.querySelector<HTMLCanvasElement>(".maplibregl-canvas");
    if (!mapCanvas) return;
    const out = document.createElement("canvas");
    out.width = mapCanvas.width;
    out.height = mapCanvas.height;
    const ctx = out.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(mapCanvas, 0, 0);
    if (deckSnapshotRef.current) {
      ctx.drawImage(deckSnapshotRef.current, 0, 0);
    }
    setExportCanvas(out);
  }

  function handleAfterRender(): void {
    const container = containerRef.current;
    if (!container) return;
    const allCanvases = Array.from(container.querySelectorAll<HTMLCanvasElement>("canvas"));
    const deckCanvas = allCanvases.find((c) => !c.classList.contains("maplibregl-canvas"));
    if (!deckCanvas || deckCanvas.width === 0) return;
    if (!deckSnapshotRef.current) {
      deckSnapshotRef.current = document.createElement("canvas");
    }
    const snap = deckSnapshotRef.current;
    if (snap.width !== deckCanvas.width || snap.height !== deckCanvas.height) {
      snap.width = deckCanvas.width;
      snap.height = deckCanvas.height;
    }
    const ctx = snap.getContext("2d")!;
    ctx.clearRect(0, 0, snap.width, snap.height);
    ctx.drawImage(deckCanvas, 0, 0);
  }

  if (!mounted) return null;

  return (
    <div ref={containerRef} className="relative w-full h-full">
      <DeckGL
        viewState={viewState}
        onViewStateChange={({ viewState: vs }) =>
          setViewState(vs as MapViewState)
        }
        controller={{ scrollZoom: { speed: 0.004, smooth: true } }}
        layers={layers}
        onAfterRender={handleAfterRender}
      >
        <Map mapStyle={mapStyle} preserveDrawingBuffer />
      </DeckGL>

      <div className="absolute bottom-6 left-4 z-10 flex flex-col gap-1">
        <div className="text-xs text-white/40 px-1 mb-0.5 select-none">Basemap</div>
        <div className="flex flex-col gap-0.5">
          {BASEMAPS.map((bm) => (
            <button
              key={bm.id}
              onClick={() => setBasemapId(bm.id)}
              className={`text-left px-2.5 py-1 text-xs rounded-md transition-colors ${
                basemapId === bm.id
                  ? "bg-accent text-white font-semibold"
                  : "bg-panel/80 text-muted hover:text-white border border-border/60"
              }`}
            >
              {bm.label}
            </button>
          ))}
        </div>
      </div>

      <div className="absolute bottom-16 right-4 z-10">
        <button
          onClick={openExportModal}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-panel border border-border rounded-lg text-muted hover:text-white hover:border-accent transition-colors shadow-lg"
          title="Export map"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 1v7M3.5 5.5L6 8l2.5-2.5" />
            <path d="M1 10h10" />
          </svg>
          Export
        </button>
      </div>

      <div className="absolute bottom-6 right-4 z-10 flex items-center gap-2">
        <button
          onClick={() => setShowLabels((v) => !v)}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors shadow-lg ${
            showLabels
              ? "bg-accent border-accent text-white"
              : "bg-panel border-border text-muted hover:text-white"
          }`}
          title={showLabels ? "Hide city labels" : "Show city labels"}
        >
          <svg width="11" height="11" viewBox="0 0 11 11" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <circle cx="5.5" cy="4" r="2" />
            <line x1="5.5" y1="6" x2="5.5" y2="10" />
          </svg>
          Labels
        </button>

        <div className="flex rounded-lg overflow-hidden border border-border shadow-lg">
        {(["2D", "3D"] as const).map((label) => (
          <button
            key={label}
            onClick={toggleView}
            className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
              (label === "3D") === is3D
                ? "bg-accent text-white"
                : "bg-panel text-muted hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
        </div>
      </div>

      {exportCanvas && (
        <ExportModal
          mapCanvas={exportCanvas}
          arcs={arcs}
          corridors={exportCorridors}
          directionColors={directionColors}
          lineWeightMode={lineWeightMode}
          basemapIsLight={basemapIsLight}
          attribution={currentBasemap.attribution}
          onClose={() => setExportCanvas(null)}
        />
      )}

      {tooltip && (
        <div
          className="absolute z-50 pointer-events-none bg-panel border border-border rounded-lg px-3 py-2 text-xs shadow-xl"
          style={{ left: tooltip.x + 12, top: tooltip.y - 8 }}
        >
          <div className="text-muted mb-0.5">Rank #{tooltip.rank}</div>
          <div className="font-semibold text-white">
            {tooltip.from} → {tooltip.to}
          </div>
          <div className="text-accent mt-0.5">
            {tooltip.passengers.toLocaleString()} passengers
          </div>
          {tooltip.direction && tooltip.direction !== "NONE" && (
            <div
              className="mt-1 flex items-center gap-1.5 text-xs font-semibold"
              style={{
                color: readableOnDark(directionColors[tooltip.direction]),
              }}
            >
              <span
                className="w-2 h-2 rounded-full border border-white/25 inline-block"
                style={{ background: directionColors[tooltip.direction] }}
              />
              {tooltip.direction}
            </div>
          )}
        </div>
      )}

      {arcs.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="bg-panel/80 border border-border rounded-xl px-6 py-4 text-center">
            <div className="text-muted text-sm">No desire lines to display.</div>
            <div className="text-muted/60 text-xs mt-1">
              Add data in the panel to visualize flows.
            </div>
          </div>
        </div>
      )}

      <div className="absolute bottom-1 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 pointer-events-none select-none">
        <span className="text-[10px] text-white/30">
          {BASEMAPS.find(b => b.id === basemapId)?.attribution}
        </span>
        <span className="text-white/20 text-[10px]">·</span>
        <a
          href="https://github.com/rizkyngrh23"
          target="_blank"
          rel="noopener noreferrer"
          className="text-[10px] text-white/30 hover:text-white/60 transition-colors pointer-events-auto"
        >
          © github.com/rizkyngrh23
        </a>
      </div>
    </div>
  );
}
