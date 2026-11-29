import { RiverReading, RiverTrend } from "@/types";
import { FetchLiveness, fetchCacheOptions } from "@/lib/fetchCache";

// The river itself, for the At a Glance card: the level in Worcester and the
// flow upstream at Bewdley, each with which way it's heading. Fetched with
// the rainfall (lib/rainfall.ts), so they share that route's cache, live
// fallback and saved copy. Server-only, best-effort: null on any failure,
// since a missing reading must never cost the rainfall.
//
// - Level: Worcester (Barbourne), EA station 2642, in the reach itself. Its
//   station record carries the EA's typical range, which is what GOV.UK's
//   "Check river levels" calls Low / Normal / High against - so the band is
//   the EA's, not ours.
// - Flow: Bewdley, EA station 2001, ~25 km upstream. There is no flow gauge
//   in Worcester (Barbourne and Diglis measure level only), and Bewdley
//   carries everything coming down the Severn without the Teme, which joins
//   below the reach. The EA publishes no typical range for flow, so it gets
//   a trend but no band.

const FLOOD_MONITORING = "https://environment.data.gov.uk/flood-monitoring";
const WORCESTER_LEVEL_STATION = "2642";
const BEWDLEY_FLOW_STATION = "2001";

const HOUR_MS = 60 * 60 * 1000;
// The trend compares the latest reading with the one nearest this long
// before it - long enough to see past the gauge's own noise, short enough
// to say what the river is doing now.
const TREND_SPAN_MS = 2 * HOUR_MS;
// Read back a little further than the span, so a late or missing reading
// still leaves one to compare with.
const READ_BACK_MS = 4 * HOUR_MS;

interface Reading {
  ms: number;
  value: number;
}

const fetchReadings = async (
  station: string,
  parameter: "level" | "flow",
  liveness: FetchLiveness
): Promise<Reading[]> => {
  const since = new Date(Date.now() - READ_BACK_MS).toISOString();
  const response = await fetch(
    `${FLOOD_MONITORING}/id/stations/${station}/readings?parameter=${parameter}&since=${since}&_sorted`,
    fetchCacheOptions(liveness)
  );
  if (!response.ok) throw new Error(`EA ${station}: ${response.status}`);
  const data = await response.json();
  const items: unknown[] = Array.isArray(data?.items) ? data.items : [];
  return items
    .map((item) => {
      const r = item as { dateTime?: unknown; value?: unknown };
      return {
        ms: typeof r.dateTime === "string" ? Date.parse(r.dateTime) : NaN,
        value: typeof r.value === "number" ? r.value : NaN,
      };
    })
    .filter((r) => Number.isFinite(r.ms) && Number.isFinite(r.value))
    .sort((a, b) => b.ms - a.ms); // newest first
};

// Rising, falling or steady over TREND_SPAN_MS: the latest reading against
// the one nearest the span before it. Null when there's nothing old enough
// to compare with. `steadyWithin` is the change that still counts as steady.
const trendOf = (
  readings: Reading[],
  steadyWithin: (latest: number) => number
): RiverTrend | null => {
  const [latest] = readings;
  if (!latest) return null;
  const target = latest.ms - TREND_SPAN_MS;
  const earlier = readings
    .filter((r) => r.ms <= latest.ms - TREND_SPAN_MS / 2)
    .sort((a, b) => Math.abs(a.ms - target) - Math.abs(b.ms - target))[0];
  if (!earlier) return null;
  const change = latest.value - earlier.value;
  if (Math.abs(change) <= steadyWithin(latest.value)) return "steady";
  return change > 0 ? "rising" : "falling";
};

const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;

// Worcester's level, with the EA's typical range for it.
export const fetchWorcesterLevel = async (
  liveness: FetchLiveness = {}
): Promise<RiverReading | null> => {
  try {
    const [readings, station] = await Promise.all([
      fetchReadings(WORCESTER_LEVEL_STATION, "level", liveness),
      fetch(
        `${FLOOD_MONITORING}/id/stations/${WORCESTER_LEVEL_STATION}`,
        fetchCacheOptions(liveness)
      ).then((r) => (r.ok ? r.json() : null)),
    ]);
    const [latest] = readings;
    if (!latest) return null;
    const scale = station?.items?.stageScale;
    const low: unknown = scale?.typicalRangeLow;
    const high: unknown = scale?.typicalRangeHigh;
    return {
      value: round(latest.value, 2),
      dateTime: new Date(latest.ms).toISOString(),
      // 2 cm: the gauge wanders by a centimetre between readings.
      trend: trendOf(readings, () => 0.02),
      typicalRange:
        typeof low === "number" && typeof high === "number"
          ? { low, high }
          : null,
    };
  } catch {
    return null;
  }
};

// Bewdley's flow. No typical range: the EA doesn't publish one for flow.
export const fetchBewdleyFlow = async (
  liveness: FetchLiveness = {}
): Promise<RiverReading | null> => {
  try {
    const readings = await fetchReadings(
      BEWDLEY_FLOW_STATION,
      "flow",
      liveness
    );
    const [latest] = readings;
    if (!latest || latest.value <= 0) return null;
    return {
      value: round(latest.value, 1),
      dateTime: new Date(latest.ms).toISOString(),
      // 5%: flow is a rating-curve estimate, and small changes in level
      // swing it by a few percent.
      trend: trendOf(readings, (v) => v * 0.05),
      typicalRange: null,
    };
  } catch {
    return null;
  }
};

export const BAND_LABEL = {
  low: "Low",
  normal: "Normal",
  high: "High",
} as const;

// Low / Normal / High against the EA's typical range, as GOV.UK's "Check
// river levels" service labels it. Null without a range.
export const levelBand = (
  reading: RiverReading
): "low" | "normal" | "high" | null => {
  if (!reading.typicalRange) return null;
  if (reading.value < reading.typicalRange.low) return "low";
  if (reading.value > reading.typicalRange.high) return "high";
  return "normal";
};
