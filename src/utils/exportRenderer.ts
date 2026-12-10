import type {
  ArcDatum,
  CorridorSummary,
  DirectionColors,
  FlowDirection,
  LineWeightMode,
} from "@/types";
import { hexToRgba, readableOnDark } from "@/utils/directionColors";

export type ExportTemplate = "report-corridor" | "report-table" | "map-overlay";
export type ExportThemeMode = "auto" | "light" | "dark";
export type ExportFormat = "png" | "jpg" | "webp";
export type ExportResolution = 1 | 2;

export const MIN_EXPORT_WIDTH = 800;
export const MAX_EXPORT_WIDTH = 3200;
export const MIN_EXPORT_HEIGHT = 600;
export const MAX_EXPORT_HEIGHT = 3200;

export const EXPORT_SIZE_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  width: number;
  height: number;
}> = [
  { id: "5:3", label: "5:3", width: 1600, height: 960 },
  { id: "16:9", label: "16:9", width: 1600, height: 900 },
  { id: "a4-l", label: "A4 L", width: 1754, height: 1240 },
  { id: "a4-p", label: "A4 P", width: 1240, height: 1754 },
  { id: "1:1", label: "1:1", width: 1200, height: 1200 },
];

export interface ExportConfig {
  template: ExportTemplate;
  themeMode: ExportThemeMode;
  width: number;
  height: number;
  showTitle: boolean;
  title: string;
  showSubtitle: boolean;
  subtitle: string;
  showPanelHeader: boolean;
  panelTitle: string;
  panelSubtitle: string;
  legendTitle: string;
  showFooter: boolean;
  sourceNote: string;
  footerRight: string;
  fontScale: number;
  showLegend: boolean;
  showNorthArrow: boolean;
  showKpis: boolean;
  resolution: ExportResolution;
  format: ExportFormat;
}

export interface ExportRenderInput {
  mapCanvas: HTMLCanvasElement;
  arcs: ArcDatum[];
  corridors: CorridorSummary[];
  directionColors: DirectionColors;
  lineWeightMode: LineWeightMode;
  basemapIsLight: boolean;
  attribution: string;
  config: ExportConfig;
}

interface Palette {
  isLight: boolean;
  pageBg: string;
  cardBg: string;
  cardAltBg: string;
  overlayBg: string;
  border: string;
  hairline: string;
  titleText: string;
  bodyText: string;
  mutedText: string;
  barTrack: string;
}

const FONT_SANS = '"Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export function clampExportSize(
  width: number,
  height: number
): { width: number; height: number } {
  const safeW = Number.isFinite(width)
    ? Math.max(MIN_EXPORT_WIDTH, Math.min(MAX_EXPORT_WIDTH, Math.round(width)))
    : 1600;
  const safeH = Number.isFinite(height)
    ? Math.max(MIN_EXPORT_HEIGHT, Math.min(MAX_EXPORT_HEIGHT, Math.round(height)))
    : 960;
  return { width: safeW, height: safeH };
}

export function getExportLogicalSize(
  config: Pick<ExportConfig, "width" | "height">
): { width: number; height: number } {
  return clampExportSize(config.width, config.height);
}

function resolvePalette(mode: ExportThemeMode, basemapIsLight: boolean): Palette {
  const isLight = mode === "auto" ? basemapIsLight : mode === "light";
  if (isLight) {
    return {
      isLight: true,
      pageBg: "#f5f6f9",
      cardBg: "#ffffff",
      cardAltBg: "#f8fafc",
      overlayBg: "rgba(255, 255, 255, 0.92)",
      border: "#d9dee8",
      hairline: "#e6eaf2",
      titleText: "#111827",
      bodyText: "#1f2937",
      mutedText: "#64748b",
      barTrack: "#e5e7eb",
    };
  }
  return {
    isLight: false,
    pageBg: "#0f1117",
    cardBg: "#171a29",
    cardAltBg: "#1e2235",
    overlayBg: "rgba(18, 21, 34, 0.9)",
    border: "#2c3148",
    hairline: "#25293d",
    titleText: "#f8fafc",
    bodyText: "#e2e8f0",
    mutedText: "#94a3b8",
    barTrack: "#24293d",
  };
}

function themeColor(hex: string, isLight: boolean): string {
  return isLight ? hex : readableOnDark(hex);
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): void {
  const sw = img.width || 1;
  const sh = img.height || 1;
  const srcRatio = sw / sh;
  const dstRatio = dw / dh;

  let sx = 0;
  let sy = 0;
  let sWidth = sw;
  let sHeight = sh;

  if (srcRatio > dstRatio) {
    sWidth = sh * dstRatio;
    sx = (sw - sWidth) / 2;
  } else if (srcRatio < dstRatio) {
    sHeight = sw / dstRatio;
    sy = (sh - sHeight) / 2;
  }

  ctx.drawImage(img, sx, sy, sWidth, sHeight, dx, dy, dw, dh);
}

function drawTruncatedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  align: CanvasTextAlign = "left"
): void {
  ctx.save();
  ctx.textAlign = align;
  let out = text;
  if (ctx.measureText(out).width > maxWidth) {
    const ellipsis = "…";
    let lo = 0;
    let hi = out.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      const cand = out.slice(0, mid) + ellipsis;
      if (ctx.measureText(cand).width <= maxWidth) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }
    out = lo > 0 ? out.slice(0, lo) + ellipsis : "";
  }
  ctx.fillText(out, x, y);
  ctx.restore();
}

function drawNorthArrow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  palette: Palette
): void {
  ctx.save();
  ctx.fillStyle = palette.overlayBg;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = palette.titleText;
  ctx.font = `700 10px ${FONT_SANS}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("N", cx, cy - 12);

  // Left half of arrow (filled)
  ctx.beginPath();
  ctx.moveTo(cx, cy - 5);
  ctx.lineTo(cx - 6, cy + 12);
  ctx.lineTo(cx, cy + 8);
  ctx.closePath();
  ctx.fillStyle = palette.titleText;
  ctx.fill();

  // Right half of arrow (outlined/muted)
  ctx.beginPath();
  ctx.moveTo(cx, cy - 5);
  ctx.lineTo(cx + 6, cy + 12);
  ctx.lineTo(cx, cy + 8);
  ctx.closePath();
  ctx.fillStyle = palette.mutedText;
  ctx.fill();
  ctx.restore();
}

function drawLegendCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  palette: Palette,
  arcs: ArcDatum[],
  directionColors: DirectionColors,
  lineWeightMode: LineWeightMode,
  legendTitle: string,
  fontScale: number
): void {
  const dirs: Array<{ dir: FlowDirection; label: string }> = [];
  if (arcs.some((a) => a.direction === "KELUAR")) dirs.push({ dir: "KELUAR", label: "KELUAR" });
  if (arcs.some((a) => a.direction === "MASUK")) dirs.push({ dir: "MASUK", label: "MASUK" });
  if (arcs.some((a) => !a.direction || a.direction === "NONE")) {
    dirs.push({ dir: "NONE", label: "Untagged" });
  }
  if (dirs.length === 0) {
    dirs.push({ dir: "KELUAR", label: "KELUAR" }, { dir: "MASUK", label: "MASUK" });
  }

  const titleClean = legendTitle.trim();
  const hasTitle = titleClean.length > 0;
  const showWeight = lineWeightMode === "weighted";
  const rowStep = Math.round(20 * fontScale);
  const titleOffset = hasTitle ? Math.round(24 * fontScale) : 8;
  const cardW = Math.round((showWeight ? 268 : 228) * Math.max(0.9, Math.min(1.25, fontScale)));
  const cardH = titleOffset + 6 + dirs.length * rowStep + (showWeight ? Math.round(32 * fontScale) : 6);
  const topY = y - cardH;

  ctx.save();
  ctx.fillStyle = palette.overlayBg;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, topY, cardW, cardH, 8);
  ctx.fill();
  ctx.stroke();

  if (hasTitle) {
    ctx.font = `700 ${Math.round(10 * fontScale)}px ${FONT_SANS}`;
    ctx.fillStyle = palette.mutedText;
    ctx.textBaseline = "middle";
    drawTruncatedText(ctx, titleClean, x + 12, topY + 14 * fontScale, cardW - 24, "left");
  }

  dirs.forEach((item, idx) => {
    const ry = topY + titleOffset + 10 + idx * rowStep;
    const hex = directionColors[item.dir];

    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.arc(x + 17, ry, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.isLight ? "rgba(0,0,0,0.18)" : "rgba(255,255,255,0.25)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = `600 ${Math.round(11 * fontScale)}px ${FONT_SANS}`;
    ctx.fillStyle = palette.bodyText;
    ctx.textBaseline = "middle";
    ctx.fillText(item.label, x + 28, ry);

    const count = arcs.filter((a) => (a.direction ?? "NONE") === item.dir).length;
    ctx.font = `500 ${Math.round(10 * fontScale)}px ${FONT_SANS}`;
    ctx.fillStyle = palette.mutedText;
    drawTruncatedText(ctx, `${count} rute`, x + cardW - 12, ry, 80, "right");
  });

  if (showWeight) {
    const wy = topY + titleOffset + 10 + dirs.length * rowStep + 4;
    ctx.strokeStyle = palette.hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 12, wy - 8);
    ctx.lineTo(x + cardW - 12, wy - 8);
    ctx.stroke();

    const accent = themeColor(directionColors.KELUAR, palette.isLight);
    const items = [
      { label: "terpadat", h: 5, ox: 12 },
      { label: "menengah", h: 3, ox: Math.round(cardW * 0.36) },
      { label: "lainnya", h: 1.5, ox: Math.round(cardW * 0.7) },
    ];
    for (const wItem of items) {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(x + wItem.ox, wy + 5 - wItem.h / 2, 16, wItem.h, 2);
      ctx.fill();
      ctx.font = `500 ${Math.round(10 * fontScale)}px ${FONT_SANS}`;
      ctx.fillStyle = palette.mutedText;
      ctx.textBaseline = "middle";
      ctx.fillText(wItem.label, x + wItem.ox + 20, wy + 5);
    }
  }
  ctx.restore();
}

function resolveSplitBarColors(
  c: CorridorSummary,
  directionColors: DirectionColors
): { leftColor: string; rightColor: string } {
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

function drawCorridorSidePanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  palette: Palette,
  corridors: CorridorSummary[],
  directionColors: DirectionColors,
  showPanelHeader: boolean,
  panelTitle: string,
  panelSubtitle: string,
  fontScale: number
): void {
  ctx.save();
  ctx.fillStyle = palette.cardBg;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();

  const pTitle = showPanelHeader ? panelTitle.trim() : "";
  const pSub = showPanelHeader ? panelSubtitle.trim() : "";
  const hasHeader = Boolean(pTitle || pSub);
  const headerH = hasHeader
    ? pTitle && pSub
      ? Math.round(56 * fontScale)
      : Math.round(38 * fontScale)
    : 6;

  if (hasHeader) {
    ctx.textBaseline = "middle";
    if (pTitle && pSub) {
      ctx.font = `700 ${Math.round(16 * fontScale)}px ${FONT_SANS}`;
      ctx.fillStyle = palette.titleText;
      drawTruncatedText(ctx, pTitle, x + 18, y + 21 * fontScale, w - 36, "left");

      ctx.font = `400 ${Math.round(11 * fontScale)}px ${FONT_SANS}`;
      ctx.fillStyle = palette.mutedText;
      drawTruncatedText(ctx, pSub, x + 18, y + 40 * fontScale, w - 36, "left");
    } else if (pTitle) {
      ctx.font = `700 ${Math.round(16 * fontScale)}px ${FONT_SANS}`;
      ctx.fillStyle = palette.titleText;
      drawTruncatedText(ctx, pTitle, x + 18, y + headerH / 2, w - 36, "left");
    } else {
      ctx.font = `500 ${Math.round(12 * fontScale)}px ${FONT_SANS}`;
      ctx.fillStyle = palette.mutedText;
      drawTruncatedText(ctx, pSub, x + 18, y + headerH / 2, w - 36, "left");
    }

    ctx.strokeStyle = palette.hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y + headerH);
    ctx.lineTo(x + w, y + headerH);
    ctx.stroke();
  }

  if (corridors.length === 0) {
    ctx.font = `500 ${Math.round(13 * fontScale)}px ${FONT_SANS}`;
    ctx.fillStyle = palette.mutedText;
    ctx.textAlign = "center";
    ctx.fillText("Tidak ada koridor untuk ditampilkan", x + w / 2, y + h / 2);
    ctx.restore();
    return;
  }

  const cols = w >= 720 && h < 720 ? 2 : 1;
  const bodyH = h - headerH - 12;
  const minRowH = Math.round(54 * fontScale);
  const rowsPerCol = Math.max(1, Math.min(Math.ceil(10 / cols), Math.floor(bodyH / minRowH)));
  const maxItems = Math.min(10, corridors.length, cols * rowsPerCol);
  const rowH = Math.min(Math.round(74 * fontScale), Math.floor(bodyH / rowsPerCol));
  const colW = cols === 2 ? Math.floor((w - 24) / 2) : w;

  for (let i = 0; i < maxItems; i++) {
    const c = corridors[i];
    const colIdx = cols === 2 ? Math.floor(i / rowsPerCol) : 0;
    const rowIdx = cols === 2 ? i % rowsPerCol : i;
    const cellX = x + colIdx * (colW + 24);
    const ry = y + headerH + 6 + rowIdx * rowH;

    if (cols === 2 && colIdx === 1 && rowIdx === 0) {
      ctx.strokeStyle = palette.hairline;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + colW + 12, y + headerH + 8);
      ctx.lineTo(x + colW + 12, y + h - 8);
      ctx.stroke();
    }

    if (rowIdx > 0) {
      ctx.strokeStyle = palette.hairline;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cellX + 16, ry);
      ctx.lineTo(cellX + colW - 16, ry);
      ctx.stroke();
    }

    const totalStr = c.totalPassengers.toLocaleString("id-ID");
    ctx.textBaseline = "middle";
    ctx.font = `600 ${Math.round(13 * fontScale)}px ${FONT_SANS}`;
    ctx.fillStyle = palette.titleText;
    drawTruncatedText(ctx, `${i + 1}. ${c.cityA} ↔ ${c.cityB}`, cellX + 18, ry + 15 * fontScale, colW - 115, "left");

    ctx.font = `700 ${Math.round(13 * fontScale)}px ${FONT_SANS}`;
    ctx.fillStyle = palette.titleText;
    drawTruncatedText(ctx, totalStr, cellX + colW - 18, ry + 15 * fontScale, 84, "right");

    const barX = cellX + 18;
    const barY = ry + Math.round(27 * fontScale);
    const barW = colW - 36;
    const barH = 8;
    const leftPct = c.totalPassengers > 0 ? c.aToB / c.totalPassengers : 0;
    const leftW = Math.round(barW * leftPct);
    const rightW = barW - leftW;
    const { leftColor, rightColor } = resolveSplitBarColors(c, directionColors);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 4);
    ctx.clip();
    ctx.fillStyle = palette.barTrack;
    ctx.fillRect(barX, barY, barW, barH);
    if (leftW > 0) {
      ctx.fillStyle = leftColor;
      ctx.fillRect(barX, barY, leftW, barH);
    }
    if (rightW > 0) {
      ctx.fillStyle = rightColor;
      ctx.fillRect(barX + leftW, barY, rightW, barH);
    }
    ctx.restore();

    ctx.font = `500 ${Math.round(11 * fontScale)}px ${FONT_SANS}`;
    ctx.fillStyle = palette.mutedText;
    ctx.textBaseline = "middle";
    drawTruncatedText(
      ctx,
      `→ ${c.cityB} ${c.aToB.toLocaleString("id-ID")}`,
      cellX + 18,
      ry + Math.round(45 * fontScale),
      (colW - 44) / 2,
      "left"
    );
    drawTruncatedText(
      ctx,
      `→ ${c.cityA} ${c.bToA.toLocaleString("id-ID")}`,
      cellX + colW - 18,
      ry + Math.round(45 * fontScale),
      (colW - 44) / 2,
      "right"
    );
  }

  ctx.restore();
}

function drawTableSidePanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  palette: Palette,
  arcs: ArcDatum[],
  directionColors: DirectionColors,
  fontScale: number
): void {
  const activeDirs = (["KELUAR", "MASUK", "NONE"] as FlowDirection[]).filter((dir) =>
    arcs.some((a) => (a.direction ?? "NONE") === dir)
  );

  if (activeDirs.length === 0) {
    ctx.save();
    ctx.fillStyle = palette.cardBg;
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
    ctx.font = `500 ${Math.round(13 * fontScale)}px ${FONT_SANS}`;
    ctx.fillStyle = palette.mutedText;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Tidak ada rute untuk ditampilkan", x + w / 2, y + h / 2);
    ctx.restore();
    return;
  }

  const isHorizontal = w >= 720 && activeDirs.length >= 2;
  const gap = 14;
  const totalGap = gap * (activeDirs.length - 1);
  const minRowPx = Math.round(22 * fontScale);

  if (isHorizontal) {
    const boxW = Math.floor((w - totalGap) / activeDirs.length);
    const maxRowsFit = Math.max(1, Math.min(12, Math.floor((h - 66) / minRowPx)));
    let curX = x;

    for (const dir of activeDirs) {
      const rows = [...arcs]
        .filter((a) => (a.direction ?? "NONE") === dir)
        .sort((a, b) => a.rank - b.rank)
        .slice(0, maxRowsFit);
      const dirTotal = arcs
        .filter((a) => (a.direction ?? "NONE") === dir)
        .reduce((s, a) => s + a.totalPassengers, 0);

      drawOneTableBox(ctx, curX, y, boxW, h, palette, dir, rows, dirTotal, directionColors, fontScale);
      curX += boxW + gap;
    }
    return;
  }

  const availH = h - totalGap;
  const maxTotalRows = Math.max(activeDirs.length, Math.floor((availH - activeDirs.length * 66) / minRowPx));
  const rowCap = Math.max(
    1,
    Math.min(
      activeDirs.length === 1 ? 15 : activeDirs.length === 2 ? 8 : 5,
      Math.floor(maxTotalRows / activeDirs.length)
    )
  );

  const groups = activeDirs.map((dir) => {
    const rows = [...arcs]
      .filter((a) => (a.direction ?? "NONE") === dir)
      .sort((a, b) => a.rank - b.rank)
      .slice(0, rowCap);
    const dirTotal = arcs
      .filter((a) => (a.direction ?? "NONE") === dir)
      .reduce((s, a) => s + a.totalPassengers, 0);
    return { dir, rows, dirTotal };
  });

  const totalRows = groups.reduce((s, g) => s + g.rows.length, 0) || 1;
  let curY = y;

  for (const g of groups) {
    const secH = Math.max(
      110,
      Math.round(availH * (g.rows.length / totalRows))
    );
    const boxH = Math.min(secH, y + h - curY);
    drawOneTableBox(ctx, x, curY, w, boxH, palette, g.dir, g.rows, g.dirTotal, directionColors, fontScale);
    curY += boxH + gap;
  }
}

function drawOneTableBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  boxH: number,
  palette: Palette,
  dir: FlowDirection,
  rows: ArcDatum[],
  dirTotal: number,
  directionColors: DirectionColors,
  fontScale: number
): void {
  const baseHex = directionColors[dir];
  const dirAccent = themeColor(baseHex, palette.isLight);

  ctx.save();
  ctx.fillStyle = palette.cardBg;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, boxH, 10);
  ctx.fill();
  ctx.stroke();

  const titleBarH = 34;
  ctx.fillStyle = hexToRgba(baseHex, palette.isLight ? 0.12 : 0.22);
  ctx.beginPath();
  ctx.roundRect(x, y, w, titleBarH, [10, 10, 0, 0]);
  ctx.fill();

  ctx.fillStyle = baseHex;
  ctx.beginPath();
  ctx.arc(x + 16, y + titleBarH / 2, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = `700 12px ${FONT_SANS}`;
  ctx.fillStyle = dirAccent;
  ctx.textBaseline = "middle";
  ctx.fillText(dir === "NONE" ? "UNTAGGED" : dir, x + 28, y + titleBarH / 2);

  ctx.font = `700 12px ${FONT_SANS}`;
  ctx.fillStyle = palette.titleText;
  drawTruncatedText(
    ctx,
    `${dirTotal.toLocaleString("id-ID")} pax`,
    x + w - 16,
    y + titleBarH / 2,
    140,
    "right"
  );

  const colHdrH = 26;
  const hdrY = y + titleBarH;
  ctx.fillStyle = palette.cardAltBg;
  ctx.fillRect(x + 1, hdrY, w - 2, colHdrH);
  ctx.strokeStyle = palette.hairline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, hdrY + colHdrH);
  ctx.lineTo(x + w, hdrY + colHdrH);
  ctx.stroke();

  const colRankX = x + 16;
  const colAsalX = x + 46;
  const colTujX = x + Math.round(w * 0.48);
  const colTotalX = x + w - 16;
  const colW = Math.max(60, Math.round(w * 0.3));

  ctx.font = `700 10px ${FONT_SANS}`;
  ctx.fillStyle = palette.mutedText;
  ctx.fillText("#", colRankX, hdrY + colHdrH / 2);
  ctx.fillText("ASAL", colAsalX, hdrY + colHdrH / 2);
  ctx.fillText("TUJUAN", colTujX, hdrY + colHdrH / 2);
  drawTruncatedText(ctx, "PENUMPANG", colTotalX, hdrY + colHdrH / 2, 90, "right");

  const rowsStartY = hdrY + colHdrH;
  const rowsAvailH = boxH - titleBarH - colHdrH - 6;
  const rowH = Math.max(22, Math.min(34, Math.floor(rowsAvailH / Math.max(1, rows.length))));

  rows.forEach((arc, rIdx) => {
    const ry = rowsStartY + rIdx * rowH;
    if (ry + rowH > y + boxH) return;

    if (rIdx % 2 === 1) {
      ctx.fillStyle = palette.cardAltBg;
      ctx.fillRect(x + 1, ry, w - 2, rowH);
    }

    ctx.font = `700 ${Math.round(11 * fontScale)}px ${FONT_SANS}`;
    ctx.fillStyle = palette.mutedText;
    ctx.fillText(String(arc.rank), colRankX, ry + rowH / 2);

    ctx.font = `500 ${Math.round(11 * fontScale)}px ${FONT_SANS}`;
    ctx.fillStyle = palette.bodyText;
    drawTruncatedText(ctx, arc.from.name, colAsalX, ry + rowH / 2, colW, "left");
    drawTruncatedText(ctx, arc.to.name, colTujX, ry + rowH / 2, colW, "left");

    ctx.font = `700 ${Math.round(11 * fontScale)}px ${FONT_SANS}`;
    ctx.fillStyle = dirAccent;
    drawTruncatedText(
      ctx,
      arc.totalPassengers.toLocaleString("id-ID"),
      colTotalX,
      ry + rowH / 2,
      90,
      "right"
    );
  });

  ctx.restore();
}

export function renderExportCanvas(
  target: HTMLCanvasElement,
  input: ExportRenderInput,
  scale = 1
): void {
  const { mapCanvas, arcs, corridors, directionColors, lineWeightMode, basemapIsLight, attribution, config } =
    input;
  const { width, height } = getExportLogicalSize(config);

  target.width = Math.round(width * scale);
  target.height = Math.round(height * scale);

  const ctx = target.getContext("2d");
  if (!ctx) return;

  ctx.save();
  ctx.scale(scale, scale);

  const palette = resolvePalette(config.themeMode, basemapIsLight);
  const fs = Number.isFinite(config.fontScale)
    ? Math.max(0.75, Math.min(1.4, config.fontScale))
    : 1;
  const titleText = config.showTitle ? config.title.trim() : "";
  const subtitleText = config.showSubtitle ? config.subtitle.trim() : "";

  const totalPax = arcs.reduce((s, a) => s + a.totalPassengers, 0);
  const keluarPax = arcs
    .filter((a) => a.direction === "KELUAR")
    .reduce((s, a) => s + a.totalPassengers, 0);
  const masukPax = arcs
    .filter((a) => a.direction === "MASUK")
    .reduce((s, a) => s + a.totalPassengers, 0);

  // Always fill full solid background (important for JPG export)
  ctx.fillStyle = palette.pageBg;
  ctx.fillRect(0, 0, width, height);

  if (config.template === "map-overlay") {
    drawImageCover(ctx, mapCanvas, 0, 0, width, height);

    if (titleText || subtitleText || config.showKpis) {
      const cardW = Math.min(480, width - 110);
      const lineTitleH = titleText ? Math.round(30 * fs) : 0;
      const lineSubH = subtitleText ? Math.round(20 * fs) : 0;
      const kpiH = config.showKpis ? Math.round(38 * fs) : 0;
      const cardH = Math.max(48, 20 + lineTitleH + lineSubH + kpiH + (titleText && subtitleText ? 4 : 0));

      ctx.save();
      ctx.fillStyle = palette.overlayBg;
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(24, 24, cardW, cardH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.textBaseline = "middle";
      let curY = 36;
      if (titleText) {
        ctx.font = `700 ${Math.round(20 * fs)}px ${FONT_SANS}`;
        ctx.fillStyle = palette.titleText;
        drawTruncatedText(ctx, titleText, 40, curY + lineTitleH / 2 - 2, cardW - 32, "left");
        curY += lineTitleH;
      }
      if (subtitleText) {
        ctx.font = `500 ${Math.round(12 * fs)}px ${FONT_SANS}`;
        ctx.fillStyle = palette.mutedText;
        drawTruncatedText(ctx, subtitleText, 40, curY + lineSubH / 2 - 2, cardW - 32, "left");
        curY += lineSubH;
      }

      if (config.showKpis) {
        if (titleText || subtitleText) {
          ctx.strokeStyle = palette.hairline;
          ctx.beginPath();
          ctx.moveTo(40, curY + 4);
          ctx.lineTo(24 + cardW - 16, curY + 4);
          ctx.stroke();
        }
        const kpiY = curY + Math.round(22 * fs);
        const kpiStep = Math.floor((cardW - 32) / 3);
        ctx.font = `700 ${Math.round(12 * fs)}px ${FONT_SANS}`;
        ctx.fillStyle = palette.titleText;
        drawTruncatedText(ctx, `Total: ${totalPax.toLocaleString("id-ID")}`, 40, kpiY, kpiStep - 6, "left");

        if (keluarPax > 0) {
          ctx.fillStyle = themeColor(directionColors.KELUAR, palette.isLight);
          drawTruncatedText(ctx, `KELUAR: ${keluarPax.toLocaleString("id-ID")}`, 40 + kpiStep, kpiY, kpiStep - 6, "left");
        }
        if (masukPax > 0) {
          ctx.fillStyle = themeColor(directionColors.MASUK, palette.isLight);
          drawTruncatedText(ctx, `MASUK: ${masukPax.toLocaleString("id-ID")}`, 40 + kpiStep * 2, kpiY, kpiStep - 6, "left");
        }
      }
      ctx.restore();
    }

    if (config.showNorthArrow) {
      drawNorthArrow(ctx, width - 48, 48, palette);
    }

    if (config.showLegend) {
      drawLegendCard(
        ctx,
        24,
        height - 24,
        palette,
        arcs,
        directionColors,
        lineWeightMode,
        config.legendTitle,
        fs
      );
    }

    const overlayFooter = [config.sourceNote.trim(), attribution, config.footerRight.trim()]
      .filter(Boolean)
      .join(" · ");
    if (config.showFooter && overlayFooter) {
      ctx.save();
      ctx.font = `500 ${Math.round(11 * fs)}px ${FONT_SANS}`;
      const maxPillW = Math.max(180, width - (config.showLegend ? 320 : 48));
      const pillW = Math.min(maxPillW, ctx.measureText(overlayFooter).width + 24);
      ctx.fillStyle = palette.overlayBg;
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(width - 24 - pillW, height - 50, pillW, 26, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = palette.mutedText;
      ctx.textBaseline = "middle";
      drawTruncatedText(ctx, overlayFooter, width - 36, height - 37, pillW - 20, "right");
      ctx.restore();
    }

    ctx.restore();
    return;
  }

  // Framed report layouts ("report-corridor" or "report-table")
  const hasHeaderText = Boolean(titleText || subtitleText);
  const hasHeader = hasHeaderText || config.showKpis;

  const kpis: Array<{ label: string; value: string; dotColor?: string; textColor?: string }> = [
    { label: "TOTAL PENUMPANG", value: totalPax.toLocaleString("id-ID") },
  ];
  if (keluarPax > 0) {
    kpis.push({
      label: "KELUAR",
      value: keluarPax.toLocaleString("id-ID"),
      dotColor: directionColors.KELUAR,
      textColor: themeColor(directionColors.KELUAR, palette.isLight),
    });
  }
  if (masukPax > 0) {
    kpis.push({
      label: "MASUK",
      value: masukPax.toLocaleString("id-ID"),
      dotColor: directionColors.MASUK,
      textColor: themeColor(directionColors.MASUK, palette.isLight),
    });
  }
  kpis.push({ label: "KORIDOR", value: String(corridors.length) });

  const wrapKpis = hasHeaderText && config.showKpis && width < 1220;
  let headerH = 0;

  if (hasHeader) {
    if (wrapKpis) {
      headerH = Math.round(148 * Math.max(0.95, fs));
    } else if (!hasHeaderText && config.showKpis) {
      headerH = Math.round(78 * Math.max(0.95, fs));
    } else {
      headerH = Math.round(104 * Math.max(0.95, fs));
    }

    const accentBarColor = themeColor(directionColors.KELUAR, palette.isLight);
    ctx.fillStyle = accentBarColor;
    ctx.fillRect(0, 0, width, 4);

    ctx.fillStyle = palette.cardBg;
    ctx.fillRect(0, 4, width, headerH);
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, headerH + 4);
    ctx.lineTo(width, headerH + 4);
    ctx.stroke();

    const kpiBlockW = Math.min(165, Math.max(125, Math.floor(width * 0.11)));
    const titleMaxW =
      config.showKpis && !wrapKpis
        ? Math.max(240, width - 56 - kpis.length * kpiBlockW - 20)
        : width - 56;

    if (hasHeaderText) {
      ctx.save();
      ctx.textBaseline = "middle";
      const textAreaH = wrapKpis ? Math.round(86 * Math.max(0.95, fs)) : headerH;
      if (titleText && subtitleText) {
        ctx.font = `700 ${Math.round(25 * fs)}px ${FONT_SANS}`;
        ctx.fillStyle = palette.titleText;
        drawTruncatedText(ctx, titleText, 28, 4 + Math.round(textAreaH * 0.36), titleMaxW, "left");

        ctx.font = `500 ${Math.round(13 * fs)}px ${FONT_SANS}`;
        ctx.fillStyle = palette.mutedText;
        drawTruncatedText(ctx, subtitleText, 28, 4 + Math.round(textAreaH * 0.68), titleMaxW, "left");
      } else if (titleText) {
        ctx.font = `700 ${Math.round(25 * fs)}px ${FONT_SANS}`;
        ctx.fillStyle = palette.titleText;
        drawTruncatedText(ctx, titleText, 28, 4 + Math.round(textAreaH * 0.5), titleMaxW, "left");
      } else if (subtitleText) {
        ctx.font = `500 ${Math.round(14 * fs)}px ${FONT_SANS}`;
        ctx.fillStyle = palette.mutedText;
        drawTruncatedText(ctx, subtitleText, 28, 4 + Math.round(textAreaH * 0.5), titleMaxW, "left");
      }
      ctx.restore();
    }

    if (config.showKpis) {
      if (wrapKpis) {
        const splitY = 4 + Math.round(86 * Math.max(0.95, fs));
        ctx.strokeStyle = palette.hairline;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(28, splitY);
        ctx.lineTo(width - 28, splitY);
        ctx.stroke();

        const blockW = Math.floor((width - 56) / kpis.length);
        let kx = 28;
        kpis.forEach((kpi, idx) => {
          if (idx > 0) {
            ctx.strokeStyle = palette.hairline;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(kx, splitY + 8);
            ctx.lineTo(kx, headerH - 4);
            ctx.stroke();
          }
          ctx.save();
          ctx.textBaseline = "middle";
          if (kpi.dotColor) {
            ctx.fillStyle = kpi.dotColor;
            ctx.beginPath();
            ctx.arc(kx + (idx === 0 ? 6 : 16), splitY + 18, 4, 0, Math.PI * 2);
            ctx.fill();
          }
          const labelX = kx + (idx === 0 ? 0 : 12) + (kpi.dotColor ? 14 : 0);
          ctx.font = `700 ${Math.round(10 * fs)}px ${FONT_SANS}`;
          ctx.fillStyle = palette.mutedText;
          ctx.fillText(kpi.label, labelX, splitY + 18);

          ctx.font = `700 ${Math.round(19 * fs)}px ${FONT_SANS}`;
          ctx.fillStyle = kpi.textColor ?? palette.titleText;
          drawTruncatedText(ctx, kpi.value, kx + (idx === 0 ? 0 : 12), splitY + 42, blockW - 18, "left");
          ctx.restore();
          kx += blockW;
        });
      } else {
        let kx = hasHeaderText
          ? width - 28 - kpis.length * kpiBlockW
          : 12;
        const stepW = hasHeaderText ? kpiBlockW : Math.floor((width - 24) / kpis.length);
        kpis.forEach((kpi, idx) => {
          if (idx > 0) {
            ctx.strokeStyle = palette.hairline;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(kx, 20);
            ctx.lineTo(kx, headerH - 12);
            ctx.stroke();
          }
          ctx.save();
          ctx.textBaseline = "middle";
          const labelY = 4 + Math.round(headerH * 0.34);
          const valY = 4 + Math.round(headerH * 0.65);
          if (kpi.dotColor) {
            ctx.fillStyle = kpi.dotColor;
            ctx.beginPath();
            ctx.arc(kx + 22, labelY, 4.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.font = `700 ${Math.round(10 * fs)}px ${FONT_SANS}`;
          ctx.fillStyle = palette.mutedText;
          ctx.fillText(kpi.label, kx + (kpi.dotColor ? 32 : 18), labelY);

          ctx.font = `700 ${Math.round(20 * fs)}px ${FONT_SANS}`;
          ctx.fillStyle = kpi.textColor ?? palette.titleText;
          drawTruncatedText(ctx, kpi.value, kx + 18, valY, stepW - 24, "left");
          ctx.restore();
          kx += stepW;
        });
      }
    }
  }

  const leftFooter = [config.sourceNote.trim(), attribution].filter(Boolean).join(" · ");
  const rightFooter = config.footerRight.trim();
  const showFooterBar = config.showFooter && Boolean(leftFooter || rightFooter);

  // Main 2-column or stacked content area
  const padX = 20;
  const topY = hasHeader ? headerH + 24 : 20;
  const footerH = showFooterBar ? 44 : 0;
  const bottomPad = showFooterBar ? 12 : 20;
  const contentH = height - topY - footerH - bottomPad;
  const gap = 20;
  const isStacked = height > width * 1.02 || width < 1020;

  let mapX = padX;
  let mapY = topY;
  let mapW: number;
  let mapH: number;
  let sideX: number;
  let sideY: number;
  let sideW: number;
  let sideH: number;

  if (isStacked) {
    mapW = width - padX * 2;
    mapH = Math.round((contentH - gap) * 0.54);
    sideX = padX;
    sideY = topY + mapH + gap;
    sideW = mapW;
    sideH = contentH - gap - mapH;
  } else {
    sideW = Math.max(330, Math.min(540, Math.round(width * 0.31)));
    mapW = width - padX * 2 - gap - sideW;
    mapH = contentH;
    sideX = padX + mapW + gap;
    sideY = topY;
    sideH = contentH;
  }

  // Map Frame
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(mapX, mapY, mapW, mapH, 10);
  ctx.clip();
  drawImageCover(ctx, mapCanvas, mapX, mapY, mapW, mapH);
  ctx.restore();

  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(mapX, mapY, mapW, mapH, 10);
  ctx.stroke();

  if (config.showNorthArrow) {
    drawNorthArrow(ctx, mapX + mapW - 36, mapY + 36, palette);
  }
  if (config.showLegend) {
    drawLegendCard(
      ctx,
      mapX + 16,
      mapY + mapH - 16,
      palette,
      arcs,
      directionColors,
      lineWeightMode,
      config.legendTitle,
      fs
    );
  }

  // Right / Bottom recap/table card
  if (config.template === "report-corridor") {
    drawCorridorSidePanel(
      ctx,
      sideX,
      sideY,
      sideW,
      sideH,
      palette,
      corridors,
      directionColors,
      config.showPanelHeader,
      config.panelTitle,
      config.panelSubtitle,
      fs
    );
  } else {
    drawTableSidePanel(
      ctx,
      sideX,
      sideY,
      sideW,
      sideH,
      palette,
      arcs,
      directionColors,
      fs
    );
  }

  // Footer strip
  if (showFooterBar) {
    const footerY = height - footerH;
    ctx.strokeStyle = palette.hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, footerY);
    ctx.lineTo(width - padX, footerY);
    ctx.stroke();

    ctx.save();
    ctx.textBaseline = "middle";
    ctx.font = `500 ${Math.round(11 * fs)}px ${FONT_SANS}`;
    ctx.fillStyle = palette.mutedText;
    if (leftFooter) {
      drawTruncatedText(ctx, leftFooter, padX, footerY + footerH / 2, width * 0.62, "left");
    }
    if (rightFooter) {
      drawTruncatedText(ctx, rightFooter, width - padX, footerY + footerH / 2, width * 0.33, "right");
    }
    ctx.restore();
  }

  ctx.restore();
}
