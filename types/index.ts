// Shared TypeScript types for Severnwatch.
// Feature-specific types are added here as each data source is built out.

// CSO (Combined Sewer Overflow) spill status, from a water company's
// near-real-time Event Duration Monitoring (EDM) feed.
export type CsoState = "Ongoing" | "Recent" | "Not discharging" | "Offline";

export interface CsoOutfall {
  id: string;
  state: CsoState;
  watercourse: string;
  // Reverse-geocoded place name (e.g. "Hallow, Worcester") - the feed
  // itself has no human-readable site name, only an opaque id. Null until
  // lib/sewage.ts has looked it up: spilling outfalls first, the rest a
  // few per rebuild.
  locationName: string | null;
  latitude: number;
  longitude: number;
  // Distance to the nearest in-scope catchment waypoint (see
  // CATCHMENT_WAYPOINTS), not to Worcester itself - the corridor follows
  // the river rather than a simple radius.
  distanceKm: number;
  // `name` of that nearest waypoint. The river schematic groups outfalls by
  // it to place them as stops along the right branch; the waypoint's own
  // branch is used rather than `watercourse` above, so an outfall always
  // draws where the catchment filter actually put it.
  waypointName: string;
  startISO: string | null; // when the current status began
  endISO: string | null; // end of the most recent spill, if state is Recent
  durationMinutes: number | null; // time spent in the current status so far
}

export interface CsoResponse {
  outfalls: CsoOutfall[];
  asOf: string; // ISO timestamp - when this data was fetched from source
}

// Rainfall, from the Environment Agency's real-time rainfall network.
export interface RainfallReading {
  dateTime: string; // ISO
  valueMm: number; // rainfall total for this 15-min period
}

export interface RainfallGaugeData {
  id: string;
  label: string; // ours - EA publishes these stations without place names
  // Raw 15-min series for the requested history window, kept ungrouped
  // (not summed to daily totals) so trailing windows and peak intensity
  // can both be derived from it.
  readings: RainfallReading[];
  latestMm: number | null; // most recent 15-min reading, if any
  last24hTotalMm: number; // trailing 24h sum, not a calendar-day total
}

// Rainfall forecast, from Open-Meteo - a single point forecast for
// Worcester (see lib/config's LATITUDE/LONGITUDE), not per-gauge like the
// EA readings above.
export interface RainfallForecastPoint {
  dateTime: string; // ISO
  valueMm: number; // forecast rainfall for this hour (mm/hr)
}

// Which way a river reading has moved over the last couple of hours
// (lib/river.ts).
export type RiverTrend = "rising" | "falling" | "steady";

// The latest reading at an EA river gauge: a level in metres or a flow in
// m3/s, depending on the gauge.
export interface RiverReading {
  value: number;
  dateTime: string; // ISO, when the gauge took it
  trend: RiverTrend | null; // null with nothing old enough to compare
  // The change behind `trend`, over the same hours (lib/river.ts), in the
  // reading's own unit. Absent from responses saved before it existed.
  change?: number | null;
  // The EA's typical range for the gauge, which GOV.UK's river levels
  // service calls Low / Normal / High against. Published for levels only.
  typicalRange: { low: number; high: number } | null;
}

export interface RainfallResponse {
  gauges: RainfallGaugeData[];
  forecast: RainfallForecastPoint[];
  // The river's flow at the upstream gauge, m3/s, and level in the reach, m
  // (lib/river.ts). Null when the gauge couldn't be read; absent from
  // responses saved by older versions. Those saved by 2.4.0 and earlier have them
  // as `flowBewdley` and `levelWorcester`, and the flow from 2.0.0 has
  // `valueM3s` rather than `value` - all read through riverFlowOf and
  // riverLevelOf in lib/glance.ts.
  riverFlow?: RiverReading | null;
  riverLevel?: RiverReading | null;
  asOf: string; // ISO timestamp - when this data was fetched from source
}

// Citizen science water quality samples, from Surfers Against Sewage's
// Cartographer export. There is no public API: the export is downloaded by
// hand and dropped into data/water-quality/ (see the README there), and
// /api/water-quality parses whatever is in that folder.

// A lab count can sit outside what the test can measure. "below" is the
// detection limit ("<10": none found in the volume tested), "above" is the
// top of the dilution range (">1000": at least that many, possibly far more).
// Neither is the number itself, so neither should be averaged or shown as
// if it were.
export type CountQualifier = "below" | "exact" | "above";

export interface BacteriaCount {
  value: number; // colony-forming units per 100 ml
  qualifier: CountQualifier;
}

export interface WaterQualitySample {
  id: string; // the export's Survey ID - stable across exports
  sampledAt: string; // ISO, converted from the export's London wall-clock time
  eColi: BacteriaCount | null;
  enterococci: BacteriaCount | null;
  // Total thermotolerant coliforms - a broader count than E. coli, which is
  // one of them. Not part of the bathing water classification.
  coliforms: BacteriaCount | null;
  airTemperatureC: number | null;
  weather: string | null; // human-readable, e.g. "Light rain"
  weatherDayBefore: string | null;
  rainfall24hMm: number | null; // tester's figure for the last 24 hours
  rainfall3DaysMm: number | null; // ...and for the last 3 days
  swimmers: number | null;
  otherWaterUsers: number | null;
  notes: string | null; // free text written by the tester
}

export interface WaterQualitySite {
  name: string;
  river: string;
  gridRef: string;
}

export interface WaterQualityResponse {
  site: WaterQualitySite;
  samples: WaterQualitySample[]; // oldest first
  // Rain in the 72 hours before each sample, mm, the mean of the EA gauges
  // (lib/sampleConditions.ts), by sample ID. Null where the gauges couldn't say;
  // absent from responses saved by older versions.
  rainBeforeMm?: Record<string, number | null>;
  // The highest flow at the flow gauge in the same 72 hours, m3/s. Same
  // rules.
  flowBeforeM3s?: Record<string, number | null>;
  // When the response was built. For the file-based source this is the
  // build, not the sampling, so it deliberately doesn't feed the app bar's
  // "Updated" line - the cards date each sample themselves.
  asOf: string;
}

// /api/water-quality/upload's reply, which the /upload page shows.
export type UploadResponse =
  | {
      ok: true;
      samples: number; // the site's samples in the file
      added: number; // not in the data before
      updated: number; // already there, with a different result
      latestSampledAt: string | null;
    }
  | { ok: false; error: string }; // written for the tester, shown as-is

// --- Risk history (lib/riskHistory.ts) ---

// When the recorder ran, one per clock hour. It used to hold the High/Raised/
// Low risk the app showed, and the readings behind it; that verdict is gone
// (lib/glance.ts), so only the time is kept, which marks the hour as
// recorded. Months recorded before still carry the old fields, which
// nothing reads.
export interface RiskSnapshot {
  at: string; // ISO
}

// One London calendar day of rain and spills, as measured. Kept beside the
// snapshots and rewritten as the day fills in: the EA's gauges report in
// batches hours late, and a spill's length is only known once it ends, so
// each recording can only add to a day (see mergeDayRecords).
export interface DayRecord {
  // Mean of the gauges' totals for the day, mm. Null before any reading.
  rainMm: number | null;
  // Hours of spilling that day, summed across the catchment's overflows.
  spillHours: number;
  // How many overflows spilled at some point in the day.
  spillOutfalls: number;
}

// One spill at one overflow, as recorded from the feed (lib/spillHistory.ts).
export interface SpillEvent {
  start: string; // ISO
  end: string | null; // ISO; null while it was still running when last seen
  // When a still-running spill was last seen running. Absent once it ends.
  seenAt?: string;
}

// A month's file in the store.
export interface RiskHistoryMonth {
  snapshots: RiskSnapshot[]; // oldest first, one per clock hour
  days: Record<string, DayRecord>; // by London date, "2026-11-16"
  // Each overflow's spills seen this month, by outfall id, oldest first.
  // Absent from months recorded before it existed.
  spills: Record<string, SpillEvent[]>;
  // When this month's file first recorded spills. Snapshots and days go
  // back further than spill recording does, so the spill history dates
  // itself by this rather than by the first snapshot - otherwise every
  // overflow would read "0 spills" for months nothing was recorded.
  spillsSince?: string;
}

// /api/spill-history: every overflow's recorded spills.
export interface SpillHistoryResponse {
  outfalls: Record<string, SpillEvent[]>; // by outfall id, oldest first
  // The first recording kept, so a reader can tell "no spills" from "not
  // recorded yet". Null with nothing recorded.
  since: string | null;
  asOf: string;
}

// One recorded London calendar day, as the history chart reads it.
export interface RiskHistoryDay {
  date: string; // "2026-11-16"
  spillHours: number;
  spillOutfalls: number;
}

export interface RiskHistoryResponse {
  days: RiskHistoryDay[]; // oldest first; empty until recording has begun
  asOf: string;
}
