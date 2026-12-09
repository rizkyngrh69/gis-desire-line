"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type {
  ArcDatum,
  CorridorSummary,
  DirectionColors,
  LineWeightMode,
} from "@/types";
import {
  getExportLogicalSize,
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

  const [config, setConfig] = useState<ExportConfig>(() => ({
    template: "report-corridor",
    themeMode: "auto",
    title: "Peta Pergerakan Penumpang (Desire Lines)",
    subtitle: `${corridors.length} koridor · ${arcs.length} rute aktif`,
    sourceNote: "Sumber: Data Origin–Destination Kereta Api",
    showLegend: true,
    showNorthArrow: true,
    showKpis: true,
    resolution: 2,
    format: "png",
  }));

  const logicalSize = useMemo(
    () => getExportLogicalSize(config.template, mapCanvas),
    [config.template, mapCanvas]
  );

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

            <div className="space-y-2.5">
              <div className="text-xs font-medium text-muted uppercase tracking-wider">
                Labels
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">Title</label>
                <input
                  type="text"
                  value={config.title}
                  onChange={(e) => setConfig((c) => ({ ...c, title: e.target.value }))}
                  className="w-full bg-surface border border-border rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">Subtitle / Periode</label>
                <input
                  type="text"
                  value={config.subtitle}
                  onChange={(e) => setConfig((c) => ({ ...c, subtitle: e.target.value }))}
                  className="w-full bg-surface border border-border rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">Source / Catatan</label>
                <input
                  type="text"
                  value={config.sourceNote}
                  onChange={(e) => setConfig((c) => ({ ...c, sourceNote: e.target.value }))}
                  className="w-full bg-surface border border-border rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-accent"
                />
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

            <div className="space-y-1.5">
              <div className="text-xs font-medium text-muted uppercase tracking-wider">
                Elements
              </div>
              <div className="space-y-1.5">
                {(
                  [
                    { key: "showKpis", label: "KPI Summary" },
                    { key: "showLegend", label: "Legend" },
                    { key: "showNorthArrow", label: "North Arrow" },
                  ] as const
                ).map(({ key, label }) => (
                  <label
                    key={key}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-surface border border-border/60 cursor-pointer text-xs text-white/90"
                  >
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={config[key]}
                      onChange={(e) =>
                        setConfig((c) => ({ ...c, [key]: e.target.checked }))
                      }
                      className="accent-indigo-500"
                    />
                  </label>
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
