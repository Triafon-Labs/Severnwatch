// ============================================================================
// CONFIGURATION
// ============================================================================
// The app's constants. Everything about the place it covers - the river, the
// overflow corridor, the gauges, the sampling site, the links - comes from
// locations/<LOCATION>.yaml (chosen in next.config.ts, checked in
// lib/locationConfig.ts) and is re-exported here under the names the code
// uses. What's left below is the same wherever the app runs. Never hard-code
// a place-specific value in code: add a setting to the location files,
// lib/locationConfig.ts and location.schema.json together.
// ============================================================================

import { LOCATION } from "@/lib/locationConfig";
export type { CatchmentWaypoint, RiverBranch } from "@/lib/locationConfig";

// A branch's `id` from the location file ("severn", "stour", ...).
export type RiverBranchId = string;

// --- App identity ---
// The name and one-line description, in one place - the page title, the
// installed app's name, the app bar, the share text, the settings sheet and
// the User-Agent sent to Nominatim all read these, as Paddlecheck reads its
// APP_NAME. The service worker's cache names (public/sw.js) are a static
// file and can't import this, so they spell it out.
export const APP_NAME = LOCATION.app.name;
export const APP_DESCRIPTION = LOCATION.app.description;

// At the foot of Settings -> Info -> About. The app gives facts rather than
// advice, so there's no first-run pop-up for it.
export const DISCLAIMER = LOCATION.app.disclaimer;

// "Worcester" - over the app's name in the top bar, and wherever the page
// says "in Worcester". RIVER_NAME is "River Severn".
export const LOCATION_NAME = LOCATION.place.name;
export const RIVER_NAME = LOCATION.place.river;
export const LATITUDE = LOCATION.place.latitude;
export const LONGITUDE = LOCATION.place.longitude;

// --- CSO (Combined Sewer Overflow) Spill Data ---
// A water company's near-real-time storm overflow status feed (part of the
// Water UK National Storm Overflow Hub), queried directly as a public,
// unauthenticated ArcGIS FeatureServer. Every company on the hub publishes
// the same fields (lib/sewage.ts).
export const SEWAGE_API_URL = LOCATION.overflows.feed;
// "Severn Trent Water" - the credit its CC BY 4.0 licence asks for, and the
// Data Sources row.
export const SEWAGE_COMPANY = LOCATION.overflows.company;

// How long a spill stays Recent after it stops (the Worcester file says why
// 48 hours).
export const SEWAGE_RECENT_SPILL_HOURS = LOCATION.overflows.recentHours;

// The river network the schematic draws, and the waypoints that decide which
// outfalls are in scope: within `radiusKm` of any of them. Grouped by branch
// and ordered upstream-first in the file, which is the order the schematic
// renders them in. Catchment filtering itself is order-independent (it takes
// the nearest waypoint within radius).
export const RIVER_BRANCHES = LOCATION.overflows.branches;
export const CATCHMENT_WAYPOINTS = LOCATION.overflows.waypoints;

// Left out even inside a circle: by looked-up place name (lower case), by
// receiving watercourse (upper case), and by the feed's outfall ID.
export const CATCHMENT_EXCLUDED_LOCALITIES =
  LOCATION.overflows.exclude.localities;
export const CATCHMENT_EXCLUDED_WATERCOURSES =
  LOCATION.overflows.exclude.watercourses;
export const CATCHMENT_EXCLUDED_OUTFALL_IDS =
  LOCATION.overflows.exclude.outfallIds;

// Site names for outfalls where reverse geocoding gives a street name that
// differs from the water company's own.
export const CSO_SITE_OVERRIDES: Record<string, string> =
  LOCATION.overflows.siteNames;

// Every in-scope CSO is reverse-geocoded, but a name Nominatim hasn't given
// before costs a second (see lib/sewage.ts), so new lookups are capped per
// rebuild. The actionable ones (Ongoing/Recent) go first, up to this many...
export const SEWAGE_MAX_RESULTS = 15;
// ...then the quiet and offline ones, this many new names per rebuild. Names
// are cached for 30 days, so the corridor fills in over a few rebuilds
// rather than one cold build waiting ~40 s on Nominatim. Until then an
// outfall still appears, under its watercourse.
export const SEWAGE_MAX_NEW_QUIET_NAMES = 10;

// --- Rainfall Data (Environment Agency real-time network) ---
// One to three tipping-bucket gauges by station reference, labelled by the
// location file (the EA publishes rainfall stations without place names).
export interface RainfallGauge {
  id: string;
  label: string;
}

export const RAINFALL_GAUGES: RainfallGauge[] = LOCATION.rain.gauges;

export const RAINFALL_HISTORY_DAYS = 7;

export const API_ENDPOINTS = {
  RAINFALL_READINGS: (measureId: string) =>
    `https://environment.data.gov.uk/flood-monitoring/id/measures/${measureId}/readings`,
};

// --- Rainfall forecast (Open-Meteo) ---
// Open-Meteo has no per-gauge granularity like the EA network above - it's
// one free-tier forecast for the place's point (LATITUDE/LONGITUDE), used
// only to extend the rainfall chart a little way into the future.
export const OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
export const RAINFALL_FORECAST_HOURS = 48;

// --- The river itself (EA flood-monitoring, lib/river.ts) ---
// A level gauge in the reach, with the EA's typical range for Low / Normal /
// High, and a flow gauge upstream, which stands for everything coming down
// the river. RIVER_LEVEL_PLACE and RIVER_FLOW_PLACE are how the page names
// where each is read ("Worcester", "Bewdley").
export const RIVER_LEVEL_STATION = LOCATION.river.level.stationId;
export const RIVER_LEVEL_PLACE = LOCATION.river.level.place;
// The change in 8 hours, in metres, that still counts as steady.
export const RIVER_LEVEL_STEADY_M = LOCATION.river.level.steadyWithinM;
export const RIVER_FLOW_STATION = LOCATION.river.flow.stationId;
export const RIVER_FLOW_PLACE = LOCATION.river.flow.place;

// The highest flow at the flow gauge in a typical 3 days, m3/s. The Rain vs
// Water Quality chart's River view splits samples on it, since it plots
// each sample's 72-hour peak.
export const FLOW_TYPICAL_PEAK_M3S = LOCATION.river.flow.typicalPeakM3s;

// --- SAS citizen science samples (manual export) ---
// SAS have no public API, so their "Water Quality Surveys" CSV export is
// added by hand (see the README in data/water-quality/). Every CSV is read
// and merged by Survey ID, so a new export can sit alongside the old
// ones and a partial export can't wipe out earlier samples. The folder path
// itself is written out in lib/waterQualityCsv.ts, where the bundler needs
// it as a literal.

// Whether this place has samples at all. Without a samples section in the
// location file, the sample cards, the Latest Sample tile and the upload
// link aren't rendered, and /upload refuses files.
export const SAMPLES_ENABLED = LOCATION.samples !== null;

// The one site the cards follow, exactly as SAS's export names it. An export
// that also covers other sites is filtered down to this name.
export const WATER_QUALITY_SITE_NAME = LOCATION.samples?.siteName ?? "";

// Past this, the sample card says plainly that testing has gone quiet.
export const WATER_QUALITY_STALE_DAYS = LOCATION.samples?.staleDays ?? 14;

// --- Bathing water classification explainer (linked from "How Limits Work") ---
// The app grades one week at a time and never shows an official
// classification, so the season-long method is linked to rather than
// re-explained. SAS's glossary entry: a short plain-English paragraph, not a
// PDF or a long post. The text fragment (#:~:text=) scrolls to the entry in
// browsers that support it; others land at the top of the glossary, where
// the entry is second.
export const CLASSIFICATIONS_EXPLAINER_URL =
  "https://datahq.sas.org.uk/toolkit/glossary/#:~:text=Bathing%20Water%20Classifications";

// Every outbound link the Info tab offers, from the location file, so adding
// a source means adding it there rather than hand-writing another row in the
// settings sheet. Order is the order they render in.
export interface UsefulLink {
  name: string;
  url: string;
}

export const USEFUL_LINKS: UsefulLink[] = LOCATION.usefulLinks;
