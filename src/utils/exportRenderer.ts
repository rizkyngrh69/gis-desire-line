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

export interface ExportConfig {
  template: ExportTemplate;
  themeMode: ExportThemeMode;
  title: string;
  subtitle: string;
  sourceNote: string;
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

export function getExportLogicalSize(
  template: ExportTemplate,
  mapCanvas: HTMLCanvasElement
): { width: number; height: number } {
  if (template === "map-overlay") {
    const ratio =
      mapCanvas.width > 0 && mapCanvas.height > 0
        ? mapCanvas.height / mapCanvas.width
        : 0.6;
    const width = 1600;
    const height = Math.max(760, Math.min(1120, Math.round(width * ratio)));
    return { width, height };
  }
  return { width: 1600, height: 960 };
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
  lineWeightMode: LineWeightMode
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

  const showWeight = lineWeightMode === "weighted";
  const cardW = showWeight ? 268 : 228;
  const cardH = 30 + dirs.length * 20 + (showWeight ? 34 : 8);
  const topY = y - cardH;

  ctx.save();
  ctx.fillStyle = palette.overlayBg;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, topY, cardW, cardH, 8);
  ctx.fill();
  ctx.stroke();

  ctx.font = `700 10px ${FONT_SANS}`;
  ctx.fillStyle = palette.mutedText;
  ctx.textBaseline = "middle";
  ctx.fillText("LEGENDA", x + 12, topY + 15);

  dirs.forEach((item, idx) => {
    const ry = topY + 34 + idx * 20;
    const hex = directionColors[item.dir];

    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.arc(x + 17, ry, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.isLight ? "rgba(0,0,0,0.18)" : "rgba(255,255,255,0.25)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = `600 11px ${FONT_SANS}`;
    ctx.fillStyle = palette.bodyText;
    ctx.fillText(item.label, x + 28, ry);

    const count = arcs.filter((a) => (a.direction ?? "NONE") === item.dir).length;
    ctx.font = `500 10px ${FONT_SANS}`;
    ctx.fillStyle = palette.mutedText;
    drawTruncatedText(ctx, `${count} rute`, x + cardW - 12, ry, 80, "right");
  });

  if (showWeight) {
    const wy = topY + 34 + dirs.length * 20 + 6;
    ctx.strokeStyle = palette.hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 12, wy - 8);
    ctx.lineTo(x + cardW - 12, wy - 8);
    ctx.stroke();

    const accent = themeColor(directionColors.KELUAR, palette.isLight);
    const items = [
      { label: "terpadat", h: 5, ox: 12 },
      { label: "menengah", h: 3, ox: 96 },
      { label: "lainnya", h: 1.5, ox: 186 },
    ];
    for (const wItem of items) {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(x + wItem.ox, wy + 5 - wItem.h / 2, 16, wItem.h, 2);
      ctx.fill();
      ctx.font = `500 10px ${FONT_SANS}`;
      ctx.fillStyle = palette.mutedText;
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
  directionColors: DirectionColors
): void {
  ctx.save();
  ctx.fillStyle = palette.cardBg;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();

  const headerH = 56;
  ctx.font = `700 16px ${FONT_SANS}`;
  ctx.fillStyle = palette.titleText;
  ctx.textBaseline = "middle";
  ctx.fillText("Koridor Terpadat", x + 18, y + 22);

  ctx.font = `400 11px ${FONT_SANS}`;
  ctx.fillStyle = palette.mutedText;
  ctx.fillText("Porsi volume penumpang tiap arah", x + 18, y + 40);

  ctx.strokeStyle = palette.hairline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + headerH);
  ctx.lineTo(x + w, y + headerH);
  ctx.stroke();

  if (corridors.length === 0) {
    ctx.font = `500 13px ${FONT_SANS}`;
    ctx.fillStyle = palette.mutedText;
    ctx.textAlign = "center";
    ctx.fillText("Tidak ada koridor untuk ditampilkan", x + w / 2, y + h / 2);
    ctx.restore();
    return;
  }

  const maxItems = Math.min(10, corridors.length);
  const bodyH = h - headerH - 8;
  const rowH = Math.min(68, Math.floor(bodyH / maxItems));

  for (let i = 0; i < maxItems; i++) {
    const c = corridors[i];
    const ry = y + headerH + 4 + i * rowH;

    if (i > 0) {
      ctx.strokeStyle = palette.hairline;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 16, ry);
      ctx.lineTo(x + w - 16, ry);
      ctx.stroke();
    }

    const totalStr = c.totalPassengers.toLocaleString("id-ID");
    ctx.font = `600 13px ${FONT_SANS}`;
    ctx.fillStyle = palette.titleText;
    drawTruncatedText(ctx, `${i + 1}. ${c.cityA} ↔ ${c.cityB}`, x + 18, ry + 16, w - 115, "left");

    ctx.font = `700 13px ${FONT_SANS}`;
    ctx.fillStyle = palette.titleText;
    drawTruncatedText(ctx, totalStr, x + w - 18, ry + 16, 84, "right");

    const barX = x + 18;
    const barY = ry + 29;
    const barW = w - 36;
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

    ctx.font = `500 11px ${FONT_SANS}`;
    ctx.fillStyle = palette.mutedText;
    drawTruncatedText(
      ctx,
      `→ ${c.cityB} ${c.aToB.toLocaleString("id-ID")}`,
      x + 18,
      ry + 50,
      (w - 44) / 2,
      "left"
    );
    drawTruncatedText(
      ctx,
      `→ ${c.cityA} ${c.bToA.toLocaleString("id-ID")}`,
      x + w - 18,
      ry + 50,
      (w - 44) / 2,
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
  directionColors: DirectionColors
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
    ctx.font = `500 13px ${FONT_SANS}`;
    ctx.fillStyle = palette.mutedText;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Tidak ada rute untuk ditampilkan", x + w / 2, y + h / 2);
    ctx.restore();
    return;
  }

  const gap = 14;
  const totalGap = gap * (activeDirs.length - 1);
  const availH = h - totalGap;
  const rowCap = activeDirs.length === 1 ? 15 : activeDirs.length === 2 ? 8 : 5;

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
      140,
      Math.round(availH * (g.rows.length / totalRows))
    );
    const boxH = Math.min(secH, y + h - curY);
    const baseHex = directionColors[g.dir];
    const dirAccent = themeColor(baseHex, palette.isLight);

    ctx.save();
    ctx.fillStyle = palette.cardBg;
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, curY, w, boxH, 10);
    ctx.fill();
    ctx.stroke();

    // Section title bar
    const titleBarH = 34;
    ctx.fillStyle = hexToRgba(baseHex, palette.isLight ? 0.12 : 0.22);
    ctx.beginPath();
    ctx.roundRect(x, curY, w, titleBarH, [10, 10, 0, 0]);
    ctx.fill();

    ctx.fillStyle = baseHex;
    ctx.beginPath();
    ctx.arc(x + 16, curY + titleBarH / 2, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = `700 12px ${FONT_SANS}`;
    ctx.fillStyle = dirAccent;
    ctx.textBaseline = "middle";
    ctx.fillText(g.dir === "NONE" ? "UNTAGGED" : g.dir, x + 28, curY + titleBarH / 2);

    ctx.font = `700 12px ${FONT_SANS}`;
    ctx.fillStyle = palette.titleText;
    drawTruncatedText(
      ctx,
      `${g.dirTotal.toLocaleString("id-ID")} pax`,
      x + w - 16,
      curY + titleBarH / 2,
      140,
      "right"
    );

    // Column header
    const colHdrH = 26;
    const hdrY = curY + titleBarH;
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
    const colW = Math.round(w * 0.31);

    ctx.font = `700 10px ${FONT_SANS}`;
    ctx.fillStyle = palette.mutedText;
    ctx.fillText("#", colRankX, hdrY + colHdrH / 2);
    ctx.fillText("ASAL", colAsalX, hdrY + colHdrH / 2);
    ctx.fillText("TUJUAN", colTujX, hdrY + colHdrH / 2);
    drawTruncatedText(ctx, "PENUMPANG", colTotalX, hdrY + colHdrH / 2, 90, "right");

    const rowsStartY = hdrY + colHdrH;
    const rowsAvailH = boxH - titleBarH - colHdrH - 6;
    const rowH = Math.max(22, Math.min(34, Math.floor(rowsAvailH / Math.max(1, g.rows.length))));

    g.rows.forEach((arc, rIdx) => {
      const ry = rowsStartY + rIdx * rowH;
      if (ry + rowH > curY + boxH) return;

      if (rIdx % 2 === 1) {
        ctx.fillStyle = palette.cardAltBg;
        ctx.fillRect(x + 1, ry, w - 2, rowH);
      }

      ctx.font = `700 11px ${FONT_SANS}`;
      ctx.fillStyle = palette.mutedText;
      ctx.fillText(String(arc.rank), colRankX, ry + rowH / 2);

      ctx.font = `500 11px ${FONT_SANS}`;
      ctx.fillStyle = palette.bodyText;
      drawTruncatedText(ctx, arc.from.name, colAsalX, ry + rowH / 2, colW, "left");
      drawTruncatedText(ctx, arc.to.name, colTujX, ry + rowH / 2, colW, "left");

      ctx.font = `700 11px ${FONT_SANS}`;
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
    curY += boxH + gap;
  }
}

export function renderExportCanvas(
  target: HTMLCanvasElement,
  input: ExportRenderInput,
  scale = 1
): void {
  const { mapCanvas, arcs, corridors, directionColors, lineWeightMode, basemapIsLight, attribution, config } =
    input;
  const { width, height } = getExportLogicalSize(config.template, mapCanvas);

  target.width = Math.round(width * scale);
  target.height = Math.round(height * scale);

  const ctx = target.getContext("2d");
  if (!ctx) return;

  ctx.save();
  ctx.scale(scale, scale);

  const palette = resolvePalette(config.themeMode, basemapIsLight);
  const totalPax = arcs.reduce((s, a) => s + a.totalPassengers, 0);
  const keluarPax = arcs
    .filter((a) => a.direction === "KELUAR")
    .reduce((s, a) => s + a.totalPassengers, 0);
  const masukPax = arcs
    .filter((a) => a.direction === "MASUK")
    .reduce((s, a) => s + a.totalPassengers, 0);
  const dateStr = new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date());

  // Always fill full solid background (important for JPG export)
  ctx.fillStyle = palette.pageBg;
  ctx.fillRect(0, 0, width, height);

  if (config.template === "map-overlay") {
    drawImageCover(ctx, mapCanvas, 0, 0, width, height);

    if (config.title.trim() || config.subtitle.trim() || config.showKpis) {
      const cardW = 460;
      const cardH = config.showKpis ? 112 : 70;
      ctx.save();
      ctx.fillStyle = palette.overlayBg;
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(24, 24, cardW, cardH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.textBaseline = "middle";
      ctx.font = `700 20px ${FONT_SANS}`;
      ctx.fillStyle = palette.titleText;
      drawTruncatedText(
        ctx,
        config.title.trim() || "Peta Desire Lines",
        40,
        48,
        cardW - 32,
        "left"
      );

      ctx.font = `500 12px ${FONT_SANS}`;
      ctx.fillStyle = palette.mutedText;
      drawTruncatedText(
        ctx,
        config.subtitle.trim() || `${arcs.length} rute · ${corridors.length} koridor`,
        40,
        70,
        cardW - 32,
        "left"
      );

      if (config.showKpis) {
        ctx.strokeStyle = palette.hairline;
        ctx.beginPath();
        ctx.moveTo(40, 86);
        ctx.lineTo(24 + cardW - 16, 86);
        ctx.stroke();

        ctx.font = `700 12px ${FONT_SANS}`;
        ctx.fillStyle = palette.titleText;
        ctx.fillText(`Total: ${totalPax.toLocaleString("id-ID")} pax`, 40, 108);

        if (keluarPax > 0) {
          ctx.fillStyle = themeColor(directionColors.KELUAR, palette.isLight);
          ctx.fillText(`KELUAR: ${keluarPax.toLocaleString("id-ID")}`, 195, 108);
        }
        if (masukPax > 0) {
          ctx.fillStyle = themeColor(directionColors.MASUK, palette.isLight);
          ctx.fillText(`MASUK: ${masukPax.toLocaleString("id-ID")}`, 335, 108);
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
        lineWeightMode
      );
    }

    const footerText = [config.sourceNote.trim(), attribution, dateStr]
      .filter(Boolean)
      .join(" · ");
    ctx.save();
    ctx.font = `500 11px ${FONT_SANS}`;
    const pillW = Math.min(width - 340, ctx.measureText(footerText).width + 24);
    ctx.fillStyle = palette.overlayBg;
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(width - 24 - pillW, height - 50, pillW, 26, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = palette.mutedText;
    ctx.textBaseline = "middle";
    drawTruncatedText(ctx, footerText, width - 36, height - 37, pillW - 20, "right");
    ctx.restore();

    ctx.restore();
    return;
  }

  // Framed report layouts ("report-corridor" or "report-table")
  const accentBarColor = themeColor(directionColors.KELUAR, palette.isLight);
  ctx.fillStyle = accentBarColor;
  ctx.fillRect(0, 0, width, 4);

  const headerH = 104;
  ctx.fillStyle = palette.cardBg;
  ctx.fillRect(0, 4, width, headerH);
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, headerH + 4);
  ctx.lineTo(width, headerH + 4);
  ctx.stroke();

  // Title & subtitle
  ctx.save();
  ctx.textBaseline = "middle";
  ctx.font = `700 26px ${FONT_SANS}`;
  ctx.fillStyle = palette.titleText;
  drawTruncatedText(
    ctx,
    config.title.trim() || "Peta Pergerakan Penumpang (Desire Lines)",
    28,
    42,
    config.showKpis ? 760 : width - 56,
    "left"
  );

  ctx.font = `500 13px ${FONT_SANS}`;
  ctx.fillStyle = palette.mutedText;
  drawTruncatedText(
    ctx,
    config.subtitle.trim() || `${arcs.length} rute aktif · ${corridors.length} koridor`,
    28,
    74,
    config.showKpis ? 760 : width - 56,
    "left"
  );
  ctx.restore();

  // Header KPI strip
  if (config.showKpis) {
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

    const blockW = 165;
    let kx = width - 28 - kpis.length * blockW;

    kpis.forEach((kpi, idx) => {
      if (idx > 0) {
        ctx.strokeStyle = palette.hairline;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(kx, 26);
        ctx.lineTo(kx, 86);
        ctx.stroke();
      }
      ctx.save();
      ctx.textBaseline = "middle";
      if (kpi.dotColor) {
        ctx.fillStyle = kpi.dotColor;
        ctx.beginPath();
        ctx.arc(kx + 22, 38, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.font = `700 10px ${FONT_SANS}`;
      ctx.fillStyle = palette.mutedText;
      ctx.fillText(kpi.label, kx + (kpi.dotColor ? 32 : 18), 38);

      ctx.font = `700 21px ${FONT_SANS}`;
      ctx.fillStyle = kpi.textColor ?? palette.titleText;
      drawTruncatedText(ctx, kpi.value, kx + 18, 68, blockW - 24, "left");
      ctx.restore();
      kx += blockW;
    });
  }

  // Main 2-column content area
  const padX = 24;
  const topY = headerH + 24;
  const footerH = 44;
  const contentH = height - topY - footerH - 12;
  const gap = 20;
  const sideW = 496;
  const mapW = width - padX * 2 - gap - sideW;

  // Map Frame
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(padX, topY, mapW, contentH, 10);
  ctx.clip();
  drawImageCover(ctx, mapCanvas, padX, topY, mapW, contentH);
  ctx.restore();

  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(padX, topY, mapW, contentH, 10);
  ctx.stroke();

  if (config.showNorthArrow) {
    drawNorthArrow(ctx, padX + mapW - 36, topY + 36, palette);
  }
  if (config.showLegend) {
    drawLegendCard(
      ctx,
      padX + 16,
      topY + contentH - 16,
      palette,
      arcs,
      directionColors,
      lineWeightMode
    );
  }

  // Right recap/table card
  const sideX = padX + mapW + gap;
  if (config.template === "report-corridor") {
    drawCorridorSidePanel(
      ctx,
      sideX,
      topY,
      sideW,
      contentH,
      palette,
      corridors,
      directionColors
    );
  } else {
    drawTableSidePanel(
      ctx,
      sideX,
      topY,
      sideW,
      contentH,
      palette,
      arcs,
      directionColors
    );
  }

  // Footer strip
  const footerY = height - footerH;
  ctx.strokeStyle = palette.hairline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, footerY);
  ctx.lineTo(width - padX, footerY);
  ctx.stroke();

  ctx.save();
  ctx.textBaseline = "middle";
  ctx.font = `500 11px ${FONT_SANS}`;
  ctx.fillStyle = palette.mutedText;
  const leftFooter = [config.sourceNote.trim(), attribution].filter(Boolean).join(" · ");
  drawTruncatedText(ctx, leftFooter, padX, footerY + footerH / 2, width * 0.65, "left");
  drawTruncatedText(
    ctx,
    `Diekspor ${dateStr} · Desire Lines Mapper`,
    width - padX,
    footerY + footerH / 2,
    width * 0.3,
    "right"
  );
  ctx.restore();

  ctx.restore();
}
