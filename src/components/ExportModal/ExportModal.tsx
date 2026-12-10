"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type {
  ArcDatum,
  CorridorSummary,
  DirectionColors,
  LineWeightMode,
} from "@/types";
import {
  clampExportSize,
  EXPORT_SIZE_PRESETS,
  getExportLogicalSize,
  MAX_EXPORT_HEIGHT,
  MAX_EXPORT_WIDTH,
  MIN_EXPORT_HEIGHT,
  MIN_EXPORT_WIDTH,
  renderExportCanvas,
  type ExportConfig,
  type ExportFormat,
  type ExportResolution,
  type ExportTemplate,
  type ExportThemeMode,
} from "@/utils/exportRenderer";

interface ExportModalProps {
  mapCanvas: HTMLCanvasElement;
  arcs: ArcDatum[];
  corridors: CorridorSummary[];
  directionColors: DirectionColors;
  lineWeightMode: LineWeightMode;
  basemapIsLight: boolean;
  attribution: string;
  onClose: () => void;
}

const TEMPLATES: ReadonlyArray<{ id: ExportTemplate; label: string }> = [
  { id: "report-corridor", label: "Report · Koridor" },
  { id: "report-table", label: "Report · Tabel OD" },
  { id: "map-overlay", label: "Map Overlay" },
];

export default function ExportModal({
  mapCanvas,
  arcs,
  corridors,
  directionColors,
  lineWeightMode,
  basemapIsLight,
  attribution,
  onClose,
}: ExportModalProps) {
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  const [config, setConfig] = useState<ExportConfig>(() => {
    const dateStr = new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(new Date());
    return {
      template: "report-corridor",
      themeMode: "auto",
      width: 1600,
      height: 960,
      showTitle: true,
      title: "Peta Pergerakan Penumpang (Desire Lines)",
      showSubtitle: true,
      subtitle: `${corridors.length} koridor · ${arcs.length} rute aktif`,
      showPanelHeader: true,
      panelTitle: "Koridor Terpadat",
      panelSubtitle: "Porsi volume penumpang tiap arah",
      legendTitle: "LEGENDA",
      showFooter: true,
      sourceNote: "Sumber: Data Origin–Destination Kereta Api",
      footerRight: `Diekspor ${dateStr} · Desire Lines Mapper`,
      fontScale: 1,
      showLegend: true,
      showNorthArrow: true,
      showKpis: true,
      resolution: 2,
      format: "png",
    };
  });

  const isMinimalMode =
    !config.showTitle && !config.showSubtitle && !config.showKpis && !config.showFooter;

  function applyMinimalPreset(): void {
    if (isMinimalMode) {
      setConfig((c) => ({
        ...c,
        showTitle: true,
        showSubtitle: true,
        showKpis: true,
        showFooter: true,
        showPanelHeader: true,
        showLegend: true,
        showNorthArrow: true,
      }));
    } else {
      setConfig((c) => ({
        ...c,
        showTitle: false,
        showSubtitle: false,
        showKpis: false,
        showFooter: false,
        showPanelHeader: true,
        showLegend: true,
        showNorthArrow: true,
      }));
    }
  }

  const logicalSize = useMemo(
    () => getExportLogicalSize(config),
    [config]
  );

  function updateDimensions(nextW: number, nextH: number): void {
    setConfig((c) => ({ ...c, width: nextW, height: nextH }));
  }

  function handleBlurDimensions(): void {
    const clamped = clampExportSize(config.width, config.height);
    if (clamped.width !== config.width || clamped.height !== config.height) {
      setConfig((c) => ({ ...c, width: clamped.width, height: clamped.height }));
    }
  }

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    renderExportCanvas(
      canvas,
      {
        mapCanvas,
        arcs,
        corridors,
        directionColors,
        lineWeightMode,
        basemapIsLight,
        attribution,
        config,
      },
      1
    );
  }, [
    mapCanvas,
    arcs,
    corridors,
    directionColors,
    lineWeightMode,
    basemapIsLight,
    attribution,
    config,
  ]);

  function handleSave(): void {
    const out = document.createElement("canvas");
    renderExportCanvas(
      out,
      {
        mapCanvas,
        arcs,
        corridors,
        directionColors,
        lineWeightMode,
        basemapIsLight,
        attribution,
        config,
      },
      config.resolution
    );

    const mime =
      config.format === "jpg"
        ? "image/jpeg"
        : config.format === "webp"
          ? "image/webp"
          : "image/png";
    const dataUrl = out.toDataURL(mime, 0.95);
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `desire-lines-${config.template}-${Date.now()}.${config.format}`;
    a.click();
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="bg-panel border border-border rounded-xl shadow-2xl flex flex-col overflow-hidden w-full max-w-6xl h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-border shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold text-white">Export Map</span>
            <span className="text-xs font-mono text-muted bg-surface border border-border px-2 py-0.5 rounded tabular-nums">
              {logicalSize.width * config.resolution} × {logicalSize.height * config.resolution} px
            </span>
          </div>
          <button
            onClick={onClose}
            className="text-muted hover:text-white transition-colors text-lg leading-none px-1"
            title="Close"
          >
            ×
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          <div className="flex-1 min-w-0 min-h-0 bg-surface/90 p-5 flex items-center justify-center overflow-auto">
            <canvas
              ref={previewCanvasRef}
              className="max-w-full max-h-full object-contain rounded-lg shadow-2xl border border-border/60"
            />
          </div>

          <aside className="w-full lg:w-80 shrink-0 border-t lg:border-t-0 lg:border-l border-border bg-panel p-4 overflow-y-auto scrollbar-themed space-y-4">
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-muted uppercase tracking-wider">
                Template
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setConfig((c) => ({ ...c, template: tpl.id }))}
                    className={`text-left px-3 py-2 rounded-lg text-xs border transition-colors ${
                      config.template === tpl.id
                        ? "bg-accent/15 border-accent text-white font-semibold"
                        : "bg-surface border-border text-muted hover:text-white"
                    }`}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-xs font-medium text-muted uppercase tracking-wider">
                  Size (Width × Height)
                </div>
                <span className="text-[11px] font-mono text-muted/70 tabular-nums">
                  {logicalSize.width}×{logicalSize.height}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1">
                {EXPORT_SIZE_PRESETS.map((preset) => {
                  const active =
                    logicalSize.width === preset.width &&
                    logicalSize.height === preset.height;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => updateDimensions(preset.width, preset.height)}
                      title={`${preset.width} × ${preset.height}`}
                      className={`py-1 text-[11px] rounded-md border transition-colors ${
                        active
                          ? "bg-accent border-accent text-white font-semibold"
                          : "bg-surface border-border text-muted hover:text-white"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-end gap-1.5">
                <div className="flex-1">
                  <label className="block text-[11px] text-muted mb-1">Width (px)</label>
                  <input
                    type="number"
                    min={MIN_EXPORT_WIDTH}
                    max={MAX_EXPORT_WIDTH}
                    step={20}
                    value={config.width}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      updateDimensions(Number.isNaN(val) ? MIN_EXPORT_WIDTH : val, config.height);
                    }}
                    onBlur={handleBlurDimensions}
                    className="w-full bg-surface border border-border rounded-lg px-2 py-1 text-xs text-white font-mono tabular-nums focus:outline-none focus:border-accent"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => updateDimensions(logicalSize.height, logicalSize.width)}
                  title="Swap width and height"
                  className="mb-0.5 px-2 py-1 rounded-lg bg-surface border border-border text-xs text-muted hover:text-white hover:border-accent transition-colors"
                >
                  ⇄
                </button>
                <div className="flex-1">
                  <label className="block text-[11px] text-muted mb-1">Height (px)</label>
                  <input
                    type="number"
                    min={MIN_EXPORT_HEIGHT}
                    max={MAX_EXPORT_HEIGHT}
                    step={20}
                    value={config.height}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      updateDimensions(config.width, Number.isNaN(val) ? MIN_EXPORT_HEIGHT : val);
                    }}
                    onBlur={handleBlurDimensions}
                    className="w-full bg-surface border border-border rounded-lg px-2 py-1 text-xs text-white font-mono tabular-nums focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div className="space-y-1.5 pt-0.5">
                <div>
                  <div className="flex justify-between text-[11px] text-muted/80 mb-0.5">
                    <span>Width</span>
                    <span className="font-mono tabular-nums">{logicalSize.width}px</span>
                  </div>
                  <input
                    type="range"
                    min={MIN_EXPORT_WIDTH}
                    max={2400}
                    step={20}
                    value={Math.min(2400, logicalSize.width)}
                    onChange={(e) => updateDimensions(Number(e.target.value), logicalSize.height)}
                    className="w-full accent-indigo-500 h-1.5"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-muted/80 mb-0.5">
                    <span>Height</span>
                    <span className="font-mono tabular-nums">{logicalSize.height}px</span>
                  </div>
                  <input
                    type="range"
                    min={MIN_EXPORT_HEIGHT}
                    max={2400}
                    step={20}
                    value={Math.min(2400, logicalSize.height)}
                    onChange={(e) => updateDimensions(logicalSize.width, Number(e.target.value))}
                    className="w-full accent-indigo-500 h-1.5"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="text-xs font-medium text-muted uppercase tracking-wider">
                  Text &amp; Elements
                </div>
                <button
                  type="button"
                  onClick={applyMinimalPreset}
                  className="text-[11px] text-accent hover:text-accent-hover transition-colors"
                  title="Toggle between clean map+panel (no header/footer) and full report"
                >
                  {isMinimalMode ? "Show All" : "Minimal"}
                </button>
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-muted/80 mb-0.5">
                  <span>Text Size</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(config.fontScale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.4}
                  step={0.05}
                  value={config.fontScale}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, fontScale: Number(e.target.value) }))
                  }
                  className="w-full accent-indigo-500 h-1.5"
                />
              </div>

              {/* Title */}
              <div className="rounded-lg bg-surface border border-border/60 p-2 space-y-1.5">
                <label className="flex items-center justify-between cursor-pointer text-xs text-white/90">
                  <span>Title</span>
                  <input
                    type="checkbox"
                    checked={config.showTitle}
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, showTitle: e.target.checked }))
                    }
                    className="accent-indigo-500"
                  />
                </label>
                {config.showTitle && (
                  <input
                    type="text"
                    value={config.title}
                    onChange={(e) => setConfig((c) => ({ ...c, title: e.target.value }))}
                    placeholder="Enter map title…"
                    className="w-full bg-panel border border-border rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-accent"
                  />
                )}
              </div>

              {/* Subtitle */}
              <div className="rounded-lg bg-surface border border-border/60 p-2 space-y-1.5">
                <label className="flex items-center justify-between cursor-pointer text-xs text-white/90">
                  <span>Subtitle</span>
                  <input
                    type="checkbox"
                    checked={config.showSubtitle}
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, showSubtitle: e.target.checked }))
                    }
                    className="accent-indigo-500"
                  />
                </label>
                {config.showSubtitle && (
                  <input
                    type="text"
                    value={config.subtitle}
                    onChange={(e) => setConfig((c) => ({ ...c, subtitle: e.target.value }))}
                    placeholder="Enter subtitle / period…"
                    className="w-full bg-panel border border-border rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-accent"
                  />
                )}
              </div>

              {/* KPI Summary */}
              <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-surface border border-border/60 cursor-pointer text-xs text-white/90">
                <span>KPI Summary</span>
                <input
                  type="checkbox"
                  checked={config.showKpis}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, showKpis: e.target.checked }))
                  }
                  className="accent-indigo-500"
                />
              </label>

              {/* Panel Header */}
              {config.template === "report-corridor" && (
                <div className="rounded-lg bg-surface border border-border/60 p-2 space-y-1.5">
                  <label className="flex items-center justify-between cursor-pointer text-xs text-white/90">
                    <span>Panel Header</span>
                    <input
                      type="checkbox"
                      checked={config.showPanelHeader}
                      onChange={(e) =>
                        setConfig((c) => ({ ...c, showPanelHeader: e.target.checked }))
                      }
                      className="accent-indigo-500"
                    />
                  </label>
                  {config.showPanelHeader && (
                    <div className="space-y-1.5">
                      <input
                        type="text"
                        value={config.panelTitle}
                        onChange={(e) =>
                          setConfig((c) => ({ ...c, panelTitle: e.target.value }))
                        }
                        placeholder="Panel title…"
                        className="w-full bg-panel border border-border rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-accent"
                      />
                      <input
                        type="text"
                        value={config.panelSubtitle}
                        onChange={(e) =>
                          setConfig((c) => ({ ...c, panelSubtitle: e.target.value }))
                        }
                        placeholder="Panel subtitle…"
                        className="w-full bg-panel border border-border rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-accent"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Legend */}
              <div className="rounded-lg bg-surface border border-border/60 p-2 space-y-1.5">
                <label className="flex items-center justify-between cursor-pointer text-xs text-white/90">
                  <span>Legend</span>
                  <input
                    type="checkbox"
                    checked={config.showLegend}
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, showLegend: e.target.checked }))
                    }
                    className="accent-indigo-500"
                  />
                </label>
                {config.showLegend && (
                  <input
                    type="text"
                    value={config.legendTitle}
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, legendTitle: e.target.value }))
                    }
                    placeholder="Legend heading (optional)…"
                    className="w-full bg-panel border border-border rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-accent"
                  />
                )}
              </div>

              {/* North Arrow */}
              <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-surface border border-border/60 cursor-pointer text-xs text-white/90">
                <span>North Arrow</span>
                <input
                  type="checkbox"
                  checked={config.showNorthArrow}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, showNorthArrow: e.target.checked }))
                  }
                  className="accent-indigo-500"
                />
              </label>

              {/* Footer */}
              <div className="rounded-lg bg-surface border border-border/60 p-2 space-y-1.5">
                <label className="flex items-center justify-between cursor-pointer text-xs text-white/90">
                  <span>Footer</span>
                  <input
                    type="checkbox"
                    checked={config.showFooter}
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, showFooter: e.target.checked }))
                    }
                    className="accent-indigo-500"
                  />
                </label>
                {config.showFooter && (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={config.sourceNote}
                      onChange={(e) =>
                        setConfig((c) => ({ ...c, sourceNote: e.target.value }))
                      }
                      placeholder="Source / left footer…"
                      className="w-full bg-panel border border-border rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-accent"
                    />
                    <input
                      type="text"
                      value={config.footerRight}
                      onChange={(e) =>
                        setConfig((c) => ({ ...c, footerRight: e.target.value }))
                      }
                      placeholder="Right footer text…"
                      className="w-full bg-panel border border-border rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-accent"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-medium text-muted uppercase tracking-wider">
                Theme
              </div>
              <div className="flex gap-1 p-0.5 bg-surface rounded-lg border border-border/60">
                {(["auto", "light", "dark"] as ExportThemeMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setConfig((c) => ({ ...c, themeMode: mode }))}
                    className={`flex-1 py-1 text-xs rounded-md capitalize transition-colors ${
                      config.themeMode === mode
                        ? "bg-accent text-white font-semibold"
                        : "text-muted hover:text-white"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-muted uppercase tracking-wider">
                  Scale
                </div>
                <div className="flex gap-1 p-0.5 bg-surface rounded-lg border border-border/60">
                  {([1, 2] as ExportResolution[]).map((res) => (
                    <button
                      key={res}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, resolution: res }))}
                      className={`flex-1 py-1 text-xs rounded-md transition-colors ${
                        config.resolution === res
                          ? "bg-accent text-white font-semibold"
                          : "text-muted hover:text-white"
                      }`}
                    >
                      {res}×
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-medium text-muted uppercase tracking-wider">
                  Format
                </div>
                <div className="flex gap-1 p-0.5 bg-surface rounded-lg border border-border/60">
                  {(["png", "jpg", "webp"] as ExportFormat[]).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, format: fmt }))}
                      className={`flex-1 py-1 text-xs rounded-md uppercase transition-colors ${
                        config.format === fmt
                          ? "bg-accent text-white font-semibold"
                          : "text-muted hover:text-white"
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-2 flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-border text-muted hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="flex-1 px-4 py-2 text-xs rounded-lg bg-accent hover:bg-accent-hover text-white font-semibold transition-colors"
              >
                Download {config.format.toUpperCase()}
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
