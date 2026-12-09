import type { ArcDatum, CorridorLimit, CorridorSummary, FlowDirection } from "@/types";

export function getCorridorKey(city1: string, city2: string): string {
  const a = city1.trim().toUpperCase();
  const b = city2.trim().toUpperCase();
  return a <= b ? `${a}::${b}` : `${b}::${a}`;
}

interface DirectionalBucket {
  display: string;
  total: number;
  byDirection: Record<FlowDirection, number>;
}

interface MutableCorridor {
  key: string;
  firstUpper: string;
  firstToSecond: DirectionalBucket;
  secondToFirst: DirectionalBucket;
  arcCount: number;
}

function emptyBucket(display: string): DirectionalBucket {
  return {
    display,
    total: 0,
    byDirection: { KELUAR: 0, MASUK: 0, NONE: 0 },
  };
}

function dominantDirection(bucket: DirectionalBucket): FlowDirection {
  const { KELUAR, MASUK, NONE } = bucket.byDirection;
  if (KELUAR >= MASUK && KELUAR >= NONE && KELUAR > 0) return "KELUAR";
  if (MASUK >= KELUAR && MASUK >= NONE && MASUK > 0) return "MASUK";
  return "NONE";
}

export function buildCorridors(arcs: ArcDatum[]): CorridorSummary[] {
  const map = new Map<string, MutableCorridor>();

  for (const arc of arcs) {
    const fromName = arc.from.name.trim();
    const toName = arc.to.name.trim();
    const fromUpper = fromName.toUpperCase();
    const toUpper = toName.toUpperCase();
    const key = getCorridorKey(fromUpper, toUpper);

    let entry = map.get(key);
    if (!entry) {
      const firstUpper = fromUpper <= toUpper ? fromUpper : toUpper;
      const firstDisplay = fromUpper <= toUpper ? fromName : toName;
      const secondDisplay = fromUpper <= toUpper ? toName : fromName;
      entry = {
        key,
        firstUpper,
        firstToSecond: emptyBucket(firstDisplay),
        secondToFirst: emptyBucket(secondDisplay),
        arcCount: 0,
      };
      map.set(key, entry);
    }

    const dir: FlowDirection = arc.direction ?? "NONE";
    const bucket = fromUpper === entry.firstUpper ? entry.firstToSecond : entry.secondToFirst;
    bucket.total += arc.totalPassengers;
    bucket.byDirection[dir] += arc.totalPassengers;
    entry.arcCount += 1;
  }

  const summaries: CorridorSummary[] = [];
  for (const entry of map.values()) {
    const firstTotal = entry.firstToSecond.total;
    const secondTotal = entry.secondToFirst.total;
    const totalPassengers = firstTotal + secondTotal;

    const firstIsA = firstTotal >= secondTotal;
    const bucketA = firstIsA ? entry.firstToSecond : entry.secondToFirst;
    const bucketB = firstIsA ? entry.secondToFirst : entry.firstToSecond;

    summaries.push({
      key: entry.key,
      cityA: bucketA.display,
      cityB: bucketB.display,
      aToB: bucketA.total,
      bToA: bucketB.total,
      totalPassengers,
      aToBDirection: dominantDirection(bucketA),
      bToADirection: dominantDirection(bucketB),
      arcCount: entry.arcCount,
    });
  }

  summaries.sort((a, b) => {
    if (b.totalPassengers !== a.totalPassengers) {
      return b.totalPassengers - a.totalPassengers;
    }
    return a.key.localeCompare(b.key);
  });

  return summaries;
}

export function filterArcsByCorridorLimit(
  arcs: ArcDatum[],
  corridors: CorridorSummary[],
  limit: CorridorLimit
): ArcDatum[] {
  if (limit === "all") return arcs;
  const allowed = new Set(corridors.slice(0, limit).map((c) => c.key));
  return arcs.filter((a) => allowed.has(getCorridorKey(a.from.name, a.to.name)));
}
