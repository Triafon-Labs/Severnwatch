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
// before it. 8 hours, as Paddlecheck's river level trend, so the two apps
// mean the same thing by "rising". Replaying a week of readings, it was
// also steadier on Bewdley's flow than a 2-hour span, which flickered
// rising-steady-rising at the start of a rise.
export const TREND_HOURS = 8;
const TREND_SPAN_MS = TREND_HOURS * HOUR_MS;
// Read back a little further than the span, so a late or missing reading
// still leaves one to compare with.
const READ_BACK_MS = (TREND_HOURS + 2) * HOUR_MS;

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

// The change over TREND_SPAN_MS - the latest reading against the one nearest
// the span before it - and whether that's rising, falling or steady. Both
// null when there's nothing old enough to compare with. `steadyWithin` is
// the change that still counts as steady.
const trendOf = (
  readings: Reading[],
  steadyWithin: (latest: number) => number
): { trend: RiverTrend | null; change: number | null } => {
  const [latest] = readings;
  const none = { trend: null, change: null };
  if (!latest) return none;
  const target = latest.ms - TREND_SPAN_MS;
  const earlier = readings
    .filter((r) => r.ms <= latest.ms - TREND_SPAN_MS / 2)
    .sort((a, b) => Math.abs(a.ms - target) - Math.abs(b.ms - target))[0];
  if (!earlier) return none;
  const change = latest.value - earlier.value;
  return {
    change,
    trend:
      Math.abs(change) <= steadyWithin(latest.value)
        ? "steady"
        : change > 0
          ? "rising"
          : "falling",
  };
};

const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;

const trendWithChange = (
  t: { trend: RiverTrend | null; change: number | null },
  dp: number
) => ({
  trend: t.trend,
  change: t.change === null ? null : round(t.change, dp),
});

// "+0.21 m in 8h", "−4 m³/s in 8h" - the change behind a trend word.
export const formatChange = (change: number, unit: string, dp: number) =>
  `${change >= 0 ? "+" : "−"}${Math.abs(change).toFixed(dp)}${unit ? ` ${unit}` : ""} in ${TREND_HOURS}h`;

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
      // 5 cm in 8 hours. Paddlecheck uses 10 cm, but the Severn at
      // Worcester is held up by Diglis weir and moves slowly: a 24 cm rise
      // over a day only crossed 10 cm in 8 hours halfway through.
      ...trendWithChange(
        trendOf(readings, () => 0.05),
        2
      ),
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
      // 10%: flow is a rating-curve estimate, and small changes in level
      // swing it by a few percent.
      ...trendWithChange(
        trendOf(readings, (v) => v * 0.1),
        1
      ),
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
