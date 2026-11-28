import { RiverFlowReading } from "@/types";
import { FetchLiveness, fetchCacheOptions } from "@/lib/fetchCache";

// River Severn flow at Bewdley (EA station 2001, m3/s), for the At a
// Glance card. There is no flow gauge in Worcester - Barbourne and Diglis
// measure level only - and Bewdley, ~25 km up, carries everything coming
// down the Severn without the Teme, which joins below the reach. Fetched
// with the rainfall (lib/rainfall.ts), so it shares that route's cache,
// live fallback and saved copy. Server-only, best-effort: null on any
// failure, since a missing flow must never cost the rainfall.
const BEWDLEY_MEASURES_URL =
  "https://environment.data.gov.uk/flood-monitoring/id/stations/2001/measures?parameter=flow";

export const fetchBewdleyFlow = async (
  liveness: FetchLiveness = {}
): Promise<RiverFlowReading | null> => {
  try {
    const response = await fetch(
      BEWDLEY_MEASURES_URL,
      fetchCacheOptions(liveness)
    );
    if (!response.ok) return null;
    const data = await response.json();
    const reading = data?.items?.[0]?.latestReading;
    const value: unknown = reading?.value;
    const dateTime: unknown = reading?.dateTime;
    return typeof value === "number" &&
      Number.isFinite(value) &&
      value > 0 &&
      typeof dateTime === "string"
      ? { valueM3s: Math.round(value * 10) / 10, dateTime }
      : null;
  } catch {
    return null;
  }
};
