"use client";

import type { CorridorLimit, CorridorSummary, DirectionColors } from "@/types";
import { readableOnDark } from "@/utils/directionColors";

interface CorridorStats {
  total: number;
  keluarCount: number;
  masukCount: number;
  noneCount: number;
  keluarPax: number;
  masukPax: number;
  nonePax: number;
  totalPax: number;
}

interface CorridorRecapProps {
  corridors: CorridorSummary[];
  corridorLimit: CorridorLimit;
  onCorridorLimitChange: (limit: CorridorLimit) => void;
  highlightedCorridorKey: string | null;
  onHighlightCorridor: (key: string | null) => void;
  directionColors: DirectionColors;
  stats: CorridorStats;
  onClose: () => void;
}

const LIMIT_OPTIONS: ReadonlyArray<{ value: CorridorLimit; label: string }> = [
  { value: 10, label: "10" },
  { value: 20, label: "20" },
  { value: 40, label: "40" },
  { value: "all", label: "All" },
];

export default function CorridorRecap({
  corridors,
  corridorLimit,
  onCorridorLimitChange,
  highlightedCorridorKey,
  onHighlightCorridor,
  directionColors,
  stats,
  onClose,
}: CorridorRecapProps) {
  const visibleCorridors =
    corridorLimit === "all" ? corridors : corridors.slice(0, corridorLimit);
  const weightLegendColor = readableOnDark(directionColors.KELUAR);

  function resolveSplitColors(c: CorridorSummary): { leftColor: string; rightColor: string } {
    const leftColor =
      c.aToBDirection !== "NONE"
        ? directionColors[c.aToBDirection]
        : directionColors.NONE;

    let rightColor: string;
    if (c.bToADirection !== "NONE" && c.bToADirection !== c.aToBDirection) {
      rightColor = directionColors[c.bToADirection];
    } else {
      rightColor =
        c.aToBDirection === "MASUK" ? directionColors.KELUAR : directionColors.MASUK;
    }

    return { leftColor, rightColor };
  }

  return (
    <aside className="w-80 shrink-0 h-full bg-panel border-l border-border flex flex-col overflow-hidden">
      <div className="px-4 py-2.5 border-b border-border shrink-0 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted">Koridor ditampilkan</span>
          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-0.5 p-0.5 bg-surface rounded-lg border border-border/60">
              {LIMIT_OPTIONS.map((opt) => (
                <button
                  key={String(opt.value)}
                  onClick={() => onCorridorLimitChange(opt.value)}
                  className={`px-2 py-0.5 text-xs rounded-md transition-colors tabular-nums ${
                    corridorLimit === opt.value
                      ? "bg-accent text-white font-semibold"
                      : "text-muted hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              onClick={onClose}
              title="Hide corridor recap"
              className="w-6 h-6 rounded-md border border-border/80 flex items-center justify-center text-muted hover:text-white hover:border-border transition-colors"
            >
              <svg
                width="10"
                height="10"
                viewBox="0 0 10 10"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              >
                <line x1="2" y1="2" x2="8" y2="8" />
                <line x1="8" y1="2" x2="2" y2="8" />
              </svg>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-4 text-[11px] text-muted">
          <div className="flex items-center gap-1.5">
            <span
              className="inline-block w-4 h-1.5 rounded-full"
              style={{ background: weightLegendColor }}
            />
            <span>terpadat</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className="inline-block w-4 h-[3px] rounded-full opacity-80"
              style={{ background: weightLegendColor }}
            />
            <span>menengah</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className="inline-block w-4 h-[1.5px] rounded-full opacity-55"
              style={{ background: weightLegendColor }}
            />
            <span>lainnya</span>
          </div>
        </div>

        <div className="rounded-lg bg-surface/80 border border-border/70 px-3 py-2 space-y-1.5">
          <div className="flex items-baseline justify-between">
            <span className="text-[11px] text-muted">
              {stats.total} lines · {visibleCorridors.length} corridors
            </span>
            <span className="text-xs font-bold text-white tabular-nums">
              {stats.totalPax.toLocaleString("id-ID")} pax
            </span>
          </div>
          <div className="flex items-center gap-3 flex-wrap text-[11px]">
            {stats.keluarCount > 0 && (
              <div className="flex items-center gap-1">
                <span
                  className="w-2 h-2 rounded-full border border-white/20 shrink-0"
                  style={{ background: directionColors.KELUAR }}
                />
                <span className="text-muted">KELUAR</span>
                <span
                  className="font-semibold tabular-nums"
                  style={{ color: readableOnDark(directionColors.KELUAR) }}
                >
                  {stats.keluarPax.toLocaleString("id-ID")}
                </span>
              </div>
            )}
            {stats.masukCount > 0 && (
              <div className="flex items-center gap-1">
                <span
                  className="w-2 h-2 rounded-full border border-white/20 shrink-0"
                  style={{ background: directionColors.MASUK }}
                />
                <span className="text-muted">MASUK</span>
                <span
                  className="font-semibold tabular-nums"
                  style={{ color: readableOnDark(directionColors.MASUK) }}
                >
                  {stats.masukPax.toLocaleString("id-ID")}
                </span>
              </div>
            )}
            {stats.noneCount > 0 && (
              <div className="flex items-center gap-1">
                <span
                  className="w-2 h-2 rounded-full border border-white/20 shrink-0"
                  style={{ background: directionColors.NONE }}
                />
                <span className="text-muted">Untagged</span>
                <span
                  className="font-semibold tabular-nums"
                  style={{ color: readableOnDark(directionColors.NONE) }}
                >
                  {stats.nonePax.toLocaleString("id-ID")}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="px-4 pt-3 pb-2 border-b border-border/60 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white tracking-tight">
            Koridor terpadat
          </h2>
          {highlightedCorridorKey && (
            <button
              onClick={() => onHighlightCorridor(null)}
              className="text-xs text-accent hover:text-accent-hover transition-colors"
            >
              Reset
            </button>
          )}
        </div>
        <p className="text-[11px] text-muted/80 mt-0.5">
          Klik untuk menyorot di peta · Bilah = porsi tiap arah
        </p>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto scrollbar-themed divide-y divide-border/40">
        {visibleCorridors.map((c, idx) => {
          const isHighlighted = highlightedCorridorKey === c.key;
          const isDimmed = highlightedCorridorKey !== null && !isHighlighted;
          const leftPct =
            c.totalPassengers > 0 ? (c.aToB / c.totalPassengers) * 100 : 0;
          const rightPct = Math.max(0, 100 - leftPct);
          const { leftColor, rightColor } = resolveSplitColors(c);

          return (
            <button
              key={c.key}
              type="button"
              onClick={() => onHighlightCorridor(isHighlighted ? null : c.key)}
              className={`w-full text-left px-4 py-2.5 transition-all ${
                isHighlighted
                  ? "bg-accent/15 ring-1 ring-inset ring-accent/50"
                  : "hover:bg-white/[0.03]"
              } ${isDimmed ? "opacity-45" : "opacity-100"}`}
            >
              <div className="flex items-baseline justify-between gap-2 mb-1.5">
                <span className="text-xs font-semibold text-white truncate">
                  {idx + 1}. {c.cityA} ↔ {c.cityB}
                </span>
                <span className="text-xs font-bold text-white tabular-nums shrink-0">
                  {c.totalPassengers.toLocaleString("id-ID")}
                </span>
              </div>

              <div className="h-2 w-full rounded-full bg-surface overflow-hidden flex border border-white/5 mb-1.5">
                {leftPct > 0 && (
                  <div
                    className="h-full transition-all"
                    style={{ width: `${leftPct}%`, background: leftColor }}
                  />
                )}
                {rightPct > 0 && (
                  <div
                    className="h-full transition-all"
                    style={{ width: `${rightPct}%`, background: rightColor }}
                  />
                )}
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-muted tabular-nums">
                <span className="truncate">
                  → {c.cityB} {c.aToB.toLocaleString("id-ID")}
                </span>
                <span className="truncate text-right">
                  → {c.cityA} {c.bToA.toLocaleString("id-ID")}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
