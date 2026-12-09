import Papa from "papaparse";
import type { DesireLineRecord, FlowDirection } from "@/types";
import { generateId } from "@/utils/arcBuilder";

interface RawCsvRow {
  [key: string]: string;
}

interface DirectionMarker {
  col: number;
  direction: "KELUAR" | "MASUK";
}

interface ColumnBlock {
  startCol: number;
  endCol: number;
  rankIdx: number;
  originIdx: number;
  destIdx: number;
  totalIdx: number;
}

interface AssignedBlock extends ColumnBlock {
  direction: FlowDirection;
}

type ColumnRole = "empty" | "rank" | "origin" | "dest" | "total" | "other";

export function extractDirectionTag(cell: string): "KELUAR" | "MASUK" | null {
  const cleaned = cell
    .trim()
    .replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, "")
    .replace(/\s+/g, " ")
    .toUpperCase();

  if (/^(?:(?:ARUS|PENUMPANG|DATA|FLOW)\s+)?KELUAR$/.test(cleaned)) {
    return "KELUAR";
  }
  if (/^(?:(?:ARUS|PENUMPANG|DATA|FLOW)\s+)?MASUK$/.test(cleaned)) {
    return "MASUK";
  }
  return null;
}

function normalizeRow(
  row: RawCsvRow,
  index: number
): DesireLineRecord | null {
  const keys = Object.keys(row).map((k) => k.trim().toUpperCase());
  const values = Object.values(row).map((v) => String(v ?? "").trim());

  function get(candidates: string[]): string {
    for (const candidate of candidates) {
      const idx = keys.findIndex((k) => k.includes(candidate));
      if (idx !== -1) return values[idx] ?? "";
    }
    return "";
  }

  const origin = get(["ASAL", "ORIGIN", "FROM", "DARI"]);
  const destination = get([
    "TUJUAN",
    "DESTINATION",
    "TO",
    "DEST",
    "MENUJU",
  ]);
  const totalRaw = get([
    "TOTAL",
    "PENUMPANG",
    "PASSENGER",
    "JUMLAH",
    "COUNT",
    "VALUE",
  ]);
  const rankRaw = get(["PERINGKAT", "RANK", "NO", "NOMOR"]);
  const dirRaw = get(["ARAH", "DIRECTION", "KATEGORI", "TIPE", "FLOW"]);

  if (!origin || !destination) return null;

  const totalPassengers = parseInt(totalRaw.replace(/[^0-9]/g, ""), 10);
  const rank = rankRaw ? parseInt(rankRaw, 10) : index + 1;

  if (isNaN(totalPassengers) || totalPassengers <= 0) return null;

  const direction: FlowDirection = extractDirectionTag(dirRaw) ?? "NONE";

  return {
    id: generateId(),
    rank: isNaN(rank) ? index + 1 : rank,
    origin: origin.toUpperCase(),
    destination: destination.toUpperCase(),
    totalPassengers,
    direction,
  };
}

function splitLineToCells(line: string): string[] {
  if (line.includes("\t")) {
    return line.split("\t").map((c) => c.trim());
  }
  if (line.includes(";")) {
    return line.split(";").map((c) => c.trim());
  }
  return line.trim().split(/\s{2,}/).map((c) => c.trim());
}

function parseDirectionRow(cells: string[]): DirectionMarker[] | null {
  const markers: DirectionMarker[] = [];
  for (let col = 0; col < cells.length; col++) {
    const text = cells[col]?.trim() ?? "";
    if (!text) continue;
    const tag = extractDirectionTag(text);
    if (!tag) return null;
    markers.push({ col, direction: tag });
  }
  return markers.length > 0 ? markers : null;
}

function classifyHeaderCell(cell: string): ColumnRole {
  const upper = cell.trim().toUpperCase();
  if (!upper) return "empty";
  if (["ASAL", "ORIGIN", "FROM", "DARI"].includes(upper)) return "origin";
  if (["TUJUAN", "DESTINATION", "TO", "DEST", "MENUJU"].includes(upper)) return "dest";
  if (
    upper.includes("TOTAL") ||
    upper.includes("PENUMPANG") ||
    upper.includes("PASSENGER") ||
    upper.includes("JUMLAH")
  ) {
    return "total";
  }
  if (["PERINGKAT", "RANK", "NO", "NOMOR"].includes(upper)) return "rank";
  return "other";
}

function isBlockComplete(block: ColumnBlock): boolean {
  return block.originIdx !== -1 && block.destIdx !== -1 && block.totalIdx !== -1;
}

function createEmptyBlock(startCol: number): ColumnBlock {
  return {
    startCol,
    endCol: startCol,
    rankIdx: -1,
    originIdx: -1,
    destIdx: -1,
    totalIdx: -1,
  };
}

function hasRole(block: ColumnBlock, role: ColumnRole): boolean {
  if (role === "rank") return block.rankIdx !== -1;
  if (role === "origin") return block.originIdx !== -1;
  if (role === "dest") return block.destIdx !== -1;
  if (role === "total") return block.totalIdx !== -1;
  return false;
}

function assignRole(block: ColumnBlock, role: ColumnRole, col: number): void {
  block.endCol = col;
  if (role === "rank") block.rankIdx = col;
  else if (role === "origin") block.originIdx = col;
  else if (role === "dest") block.destIdx = col;
  else if (role === "total") block.totalIdx = col;
}

function parseHeaderBlocks(cells: string[]): ColumnBlock[] | null {
  const blocks: ColumnBlock[] = [];
  let current: ColumnBlock | null = null;

  for (let col = 0; col < cells.length; col++) {
    const role = classifyHeaderCell(cells[col] ?? "");

    if (role === "empty") {
      if (current && isBlockComplete(current)) {
        blocks.push(current);
        current = null;
      }
      continue;
    }

    if (role === "other") {
      if (current) current.endCol = col;
      continue;
    }

    if (!current) {
      current = createEmptyBlock(col);
      assignRole(current, role, col);
      continue;
    }

    if (hasRole(current, role)) {
      if (isBlockComplete(current)) {
        blocks.push(current);
      }
      current = createEmptyBlock(col);
      assignRole(current, role, col);
      continue;
    }

    assignRole(current, role, col);
  }

  if (current && isBlockComplete(current)) {
    blocks.push(current);
  }

  return blocks.length > 0 ? blocks : null;
}

function assignDirections(
  blocks: ColumnBlock[],
  markers: DirectionMarker[]
): AssignedBlock[] {
  if (markers.length === 0) {
    return blocks.map((b) => ({ ...b, direction: "NONE" }));
  }

  if (markers.length === 1 && blocks.length === 1) {
    return [{ ...blocks[0], direction: markers[0].direction }];
  }

  const spanMatched = blocks.map((b) => {
    const inside = markers.find((m) => m.col >= b.startCol && m.col <= b.endCol);
    return inside?.direction ?? null;
  });

  if (spanMatched.every((d): d is "KELUAR" | "MASUK" => d !== null)) {
    return blocks.map((b, i) => ({ ...b, direction: spanMatched[i]! }));
  }

  if (markers.length === blocks.length) {
    return blocks.map((b, i) => ({ ...b, direction: markers[i].direction }));
  }

  return blocks.map((b) => {
    let chosen: "KELUAR" | "MASUK" = markers[0].direction;
    for (const m of markers) {
      if (m.col <= b.startCol) {
        chosen = m.direction;
      }
    }
    return { ...b, direction: chosen };
  });
}

function inferDefaultBlocks(
  cells: string[],
  markers: DirectionMarker[]
): AssignedBlock[] {
  const count = markers.length;

  if (count >= 2 && cells.length >= count * 3) {
    const blocks: AssignedBlock[] = [];
    const perBlock = Math.floor(cells.length / count);

    if (perBlock >= 4) {
      for (let i = 0; i < count; i++) {
        const start = i * perBlock;
        blocks.push({
          startCol: start,
          endCol: start + 3,
          rankIdx: start,
          originIdx: start + 1,
          destIdx: start + 2,
          totalIdx: start + 3,
          direction: markers[i].direction,
        });
      }
      return blocks;
    }

    if (perBlock === 3) {
      for (let i = 0; i < count; i++) {
        const start = i * 3;
        blocks.push({
          startCol: start,
          endCol: start + 2,
          rankIdx: -1,
          originIdx: start,
          destIdx: start + 1,
          totalIdx: start + 2,
          direction: markers[i].direction,
        });
      }
      return blocks;
    }
  }

  const direction: FlowDirection = markers[0]?.direction ?? "NONE";
  if (cells.length >= 4) {
    return [
      {
        startCol: 0,
        endCol: 3,
        rankIdx: 0,
        originIdx: 1,
        destIdx: 2,
        totalIdx: 3,
        direction,
      },
    ];
  }
  if (cells.length === 3) {
    return [
      {
        startCol: 0,
        endCol: 2,
        rankIdx: -1,
        originIdx: 0,
        destIdx: 1,
        totalIdx: 2,
        direction,
      },
    ];
  }
  return [];
}

function parseRowGrid(rows: string[][]): {
  records: DesireLineRecord[];
  errors: string[];
} {
  const records: DesireLineRecord[] = [];
  const errors: string[] = [];

  let pendingDirections: DirectionMarker[] = [];
  let activeBlocks: AssignedBlock[] = [];
  let sectionBuckets: DesireLineRecord[][] = [];

  function flushBuckets(): void {
    for (const bucket of sectionBuckets) {
      for (const rec of bucket) {
        records.push(rec);
      }
    }
    sectionBuckets = [];
  }

  for (let rowIdx = 0; rowIdx < rows.length; rowIdx++) {
    const cells = rows[rowIdx].map((c) => String(c ?? "").trim());
    if (cells.every((c) => c === "")) continue;

    const dirMarkers = parseDirectionRow(cells);
    if (dirMarkers) {
      flushBuckets();
      pendingDirections = dirMarkers;
      activeBlocks = [];
      continue;
    }

    const headerBlocks = parseHeaderBlocks(cells);
    if (headerBlocks) {
      flushBuckets();
      activeBlocks = assignDirections(headerBlocks, pendingDirections);
      sectionBuckets = activeBlocks.map(() => []);
      pendingDirections = [];
      continue;
    }

    if (activeBlocks.length === 0) {
      activeBlocks = inferDefaultBlocks(cells, pendingDirections);
      if (activeBlocks.length === 0) {
        errors.push(`Row ${rowIdx + 1} skipped: could not detect columns.`);
        continue;
      }
      sectionBuckets = activeBlocks.map(() => []);
      pendingDirections = [];
    }

    for (let bIdx = 0; bIdx < activeBlocks.length; bIdx++) {
      const block = activeBlocks[bIdx];
      const origin = (cells[block.originIdx] ?? "").trim().toUpperCase();
      const destination = (cells[block.destIdx] ?? "").trim().toUpperCase();
      const totalCell = (cells[block.totalIdx] ?? "").trim();
      const rankRaw = block.rankIdx >= 0 ? (cells[block.rankIdx] ?? "").trim() : "";

      if (!origin && !destination && !totalCell && !rankRaw) {
        continue;
      }

      if (!origin || !destination) {
        errors.push(`Row ${rowIdx + 1} skipped: missing origin or destination.`);
        continue;
      }

      const totalRaw = totalCell.replace(/[^0-9]/g, "");
      const totalPassengers = parseInt(totalRaw, 10);
      if (isNaN(totalPassengers) || totalPassengers <= 0) {
        errors.push(`Row ${rowIdx + 1} skipped: invalid passenger count.`);
        continue;
      }

      const bucket = sectionBuckets[bIdx];
      const parsedRank = rankRaw ? parseInt(rankRaw.replace(/[^0-9]/g, ""), 10) : NaN;
      const rank = !isNaN(parsedRank) && parsedRank > 0 ? parsedRank : bucket.length + 1;

      bucket.push({
        id: generateId(),
        rank,
        origin,
        destination,
        totalPassengers,
        direction: block.direction,
      });
    }
  }

  flushBuckets();
  return { records, errors };
}

export function parseMultiSectionPaste(raw: string): {
  records: DesireLineRecord[];
  errors: string[];
} {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) {
    return { records: [], errors: [] };
  }

  const rows = lines.map(splitLineToCells);
  return parseRowGrid(rows);
}

export function parsePastedText(raw: string): {
  records: DesireLineRecord[];
  errors: string[];
} {
  return parseMultiSectionPaste(raw);
}

export function parseCsvToRecords(file: File): Promise<{
  records: DesireLineRecord[];
  errors: string[];
}> {
  return new Promise((resolve) => {
    Papa.parse<RawCsvRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete(results) {
        const errors: string[] = [];
        const records: DesireLineRecord[] = [];

        results.data.forEach((row, i) => {
          const record = normalizeRow(row, i);
          if (record) {
            records.push(record);
          } else {
            errors.push(`Row ${i + 1} skipped: missing required fields.`);
          }
        });

        if (records.length > 0) {
          resolve({ records, errors });
          return;
        }

        Papa.parse<string[]>(file, {
          header: false,
          skipEmptyLines: true,
          complete(gridResults) {
            resolve(parseRowGrid(gridResults.data));
          },
          error(err) {
            resolve({ records: [], errors: [err.message] });
          },
        });
      },
      error(err) {
        resolve({ records: [], errors: [err.message] });
      },
    });
  });
}
