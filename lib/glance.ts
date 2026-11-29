import {
  CsoResponse,
  RainfallResponse,
  RiverReading,
  WaterQualityResponse,
  WaterQualitySample,
} from "@/types";
import { CATCHMENT_WAYPOINTS } from "@/lib/config";
import { SampleBand, bandForSample, sampleTimeMs } from "@/lib/waterQuality";

// What the At a Glance card and the share button report: things measured or
// observed, with no verdict drawn from them. Pure, so the two can't disagree.
//
// It replaced a High/Raised/Low "pollution risk" that was worked out from
// these same readings plus estimated travel times and rain thresholds. An
// estimate on a green slab read as "safe", which it couldn't promise; the
// facts below can be checked against their sources.

const REACH = new Set(
  CATCHMENT_WAYPOINTS.filter((w) => w.isReach).map((w) => w.name)
);

export interface GlanceFacts {
  monitored: number;
  // Overflows discharging now, in the reach (the location file's waypoints
  // marked reach: true - at Worcester, Bevere to Diglis) and above it.
  spillingInReach: number;
  spillingUpstream: number;
  // Overflows that spilled in the last 48 hours, including any spilling
  // now - the Recent and Discharging states (SEWAGE_RECENT_SPILL_HOURS).
  spilled48h: number;
  // Monitors in the reach not reporting: a spill there couldn't be seen.
  offlineInReach: number;
  // Mean of the EA gauges' trailing 24 h totals, mm. Null with no gauges.
  rain24hMm: number | null;
  gaugeCount: number;
  riverFlow: RiverReading | null; // the upstream flow gauge
  riverLevel: RiverReading | null; // the level gauge in the reach
  sample: WaterQualitySample | null;
  sampleBand: SampleBand | null;
  sampleMs: number | null;
}

export const glanceFacts = (
  cso: CsoResponse | null,
  rainfall: RainfallResponse | null,
  waterQuality: WaterQualityResponse | null
): GlanceFacts => {
  const outfalls = cso?.outfalls ?? [];
  const ongoing = outfalls.filter((o) => o.state === "Ongoing");
  const spillingInReach = ongoing.filter((o) =>
    REACH.has(o.waypointName)
  ).length;
  const gauges = rainfall?.gauges ?? [];
  const sample = waterQuality?.samples.at(-1) ?? null;
  return {
    monitored: outfalls.length,
    spillingInReach,
    spillingUpstream: ongoing.length - spillingInReach,
    spilled48h: outfalls.filter(
      (o) => o.state === "Ongoing" || o.state === "Recent"
    ).length,
    offlineInReach: outfalls.filter(
      (o) => o.state === "Offline" && REACH.has(o.waypointName)
    ).length,
    rain24hMm: gauges.length
      ? Math.round(
          (gauges.reduce((sum, g) => sum + g.last24hTotalMm, 0) /
            gauges.length) *
            10
        ) / 10
      : null,
    gaugeCount: gauges.length,
    riverFlow: riverFlowOf(rainfall),
    riverLevel: riverLevelOf(rainfall),
    sample,
    sampleBand: sample ? bandForSample(sample) : null,
    sampleMs: sample ? sampleTimeMs(sample) : null,
  };
};

// Responses saved by 2.4.0 and earlier name the readings after Worcester's
// gauges. Only a saved copy can be that old; the next fetch replaces it.
type SavedRainfall = RainfallResponse & {
  flowBewdley?: RiverReading | null;
  levelWorcester?: RiverReading | null;
};

const riverLevelOf = (rainfall: RainfallResponse | null): RiverReading | null =>
  rainfall?.riverLevel ??
  (rainfall as SavedRainfall | null)?.levelWorcester ??
  null;

// The upstream flow from a rainfall response, including one saved by 2.0.0,
// which stored `{ valueM3s, dateTime }` with no trend.
const riverFlowOf = (
  rainfall: RainfallResponse | null
): RiverReading | null => {
  const flow = (rainfall?.riverFlow ??
    (rainfall as SavedRainfall | null)?.flowBewdley) as
    (RiverReading & { valueM3s?: number }) | null | undefined;
  if (!flow) return null;
  if (typeof flow.value === "number") return flow;
  return typeof flow.valueM3s === "number"
    ? {
        value: flow.valueM3s,
        dateTime: flow.dateTime,
        trend: null,
        typicalRange: null,
      }
    : null;
};

export const plural = (n: number, word: string) =>
  `${n} ${word}${n === 1 ? "" : "s"}`;
