<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- Everything below this point is project-owned. The two comment markers
     above delimit the Next.js-managed section; per Next's own guide
     (node_modules/next/dist/docs/01-app/02-guides/ai-agents.md) content
     outside them is not overwritten when that block is updated, so this
     reference is safe to keep in the same file. Do not move the markers. -->

# Severnwatch – Agent Reference

## Project Overview

Severnwatch is a Progressive Web App showing River Severn water quality
conditions at Worcester, UK: combined sewer overflow (CSO) spill status,
upstream rainfall with a short forecast, river flow, and citizen science water quality
sampling. There is no database. Spill and rainfall readings are fetched live
from public APIs through Next.js routes. The Grandstand Road sample results
are the exception: SAS has no API for them, so each week's CSV export is
uploaded by a tester through `/upload` and kept in a private Vercel Blob
store (see `data/water-quality/README.md`). None are committed: the exports
name the volunteers.

Sibling project to [Paddlecheck](https://github.com/Triafon-Labs/Paddlecheck) (the
Worcester Canoe Club kayaking conditions app). The two share a tech stack, a
design system, and a release pipeline, but are separate apps with separate
scopes. **One location per deployment,** chosen by the `LOCATION` environment
variable from `locations/*.yaml` (see Location settings below). The live site
is `LOCATION=worcester`: Worcester, UK (lat 52.2, lon -2.2).

---

## Tech Stack

| Layer         | Technology                                                                     |
| ------------- | ------------------------------------------------------------------------------ |
| Framework     | Next.js 16 (App Router, Turbopack)                                             |
| Library       | React 19                                                                       |
| Language      | TypeScript 6 (strict mode)                                                     |
| UI Library    | Material UI (MUI) 9 + Emotion, themed to Material Design 3                     |
| Charts        | Recharts 3                                                                     |
| Date handling | date-fns 4                                                                     |
| Analytics     | Vercel Analytics + Speed Insights (inert until enabled in the dashboard)       |
| PWA           | Web manifest (`app/manifest.ts`) + hand-rolled service worker (`public/sw.js`) |
| Linting       | ESLint 10, Prettier 3                                                          |
| Git hooks     | Husky 9 + commitlint (Conventional Commits)                                    |
| CI            | GitHub Actions (lint + build on PR, opt-in uptime + health ping)               |
| Releases      | commit-and-tag-version (auto version bump + changelog + tag on merge to main)  |

`npm run dev` needs no environment variables (it falls back to
`locations/example.yaml`); `npm run build` needs `LOCATION`. In production,
`/upload` needs a connected Vercel Blob store (`BLOB_READ_WRITE_TOKEN`, set by
Vercel) and `UPLOAD_PASSCODE`; without them uploads are refused and the sample
cards are empty. The risk history (below) needs only the Blob store.

---

## Location settings (`locations/*.yaml`)

Everything about the place the app covers – app name, place and river names,
the water company's spill feed, the branches and waypoints that decide which
outfalls count, exclusions, site names, rain gauges, the level and flow
gauges, the SAS sampling site and the useful links – lives in one file in
`locations/`, the same arrangement as Paddlecheck's settings files. The `LOCATION`
environment variable picks it (`LOCATION=worcester` → `locations/worcester.yaml`),
read by `next.config.ts` when `next dev` or `next build` starts – from the
shell, `.env.local`, or the host's settings. Unset, `next dev` uses
`locations/example.yaml` and prints a notice once, but `next build` throws: a
site built from the example would show a real-looking spill list for a
corridor nobody chose. Don't add a build-time fallback. A `LOCATION` with no
matching file throws in both. `next start` ignores it. Forks add their own
`locations/<place>.yaml` rather than editing `worcester.yaml` or
`example.yaml`, so syncing never conflicts on settings.

`next.config.ts` aliases `@location-config` to the chosen file
(`turbopack.resolveAlias`) and `yaml-loader` imports it as a module;
`lib/locationConfig.ts` checks it and throws one error listing every problem,
labelled with the file's path (`NEXT_PUBLIC_LOCATION_FILE`); `lib/config.ts`
re-exports it under the constant names the code uses (`LOCATION_NAME`,
`RIVER_NAME`, `CATCHMENT_WAYPOINTS`, `RIVER_FLOW_PLACE`, `SAMPLES_ENABLED`, …).
**Never hard-code a place-specific value in code or UI copy** – no "Worcester",
"Bewdley", "Severn Trent" or station ID in a component. Add a setting to the
location files, `lib/locationConfig.ts` and `location.schema.json` (editor
hints) together, with defaults for optional settings in `DEFAULTS`. CI builds
every file in `locations/`.

Things the file decides that the code relies on:

- **Waypoint order is river order.** `downstreamOrder` is a waypoint's index
  among its branch's waypoints in the file, so the file must list each branch
  upstream first.
- **One trunk.** Exactly one branch has no `joinsAt`; a tributary's `joinsAt`
  names a trunk waypoint. Tributaries of tributaries aren't supported
  (`lib/riverSchematic.ts` has two lanes).
- **The reach** is the trunk waypoints with `reach: true`; At a Glance's "in
  <place>" counts and the schematic's "Your reach" band come from them.
- **Branch affinity** comes from each branch's `watercourses`
  (`lib/catchment.ts`), not from names in code.
- **One to three rain gauges** – `SERIES_COLORS` has three.
- **`samples` is optional.** Without it `SAMPLES_ENABLED` is false: the
  Latest Sample, Sample History and Rain vs Water Quality cards, the Glance
  tile, the For Testers link, the samples row in Data Sources and the deep
  dive's grading section aren't rendered, `/upload` is a 404 and its route
  refuses files. `/api/water-quality` still answers, with no samples.

The spill feed can be any English company's National Storm Overflow Hub feed:
they share field names (`lib/sewage.ts` reads them case-insensitively, since
South West Water's are camelCase) and are all CC BY 4.0. README.md lists them.

`scripts/typical-peak-flow.mjs <stationId>` works out `river → flow →
typicalPeakM3s` from the EA Hydrology service's daily mean flows.

---

## Design System

The whole visual language is Material Design 3, implemented as one MUI theme.
Three files carry it, and they are the first thing to read before changing
anything that has a colour in it:

| File                  | What it holds                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `lib/statusColors.ts` | The five status hues (red/amber/yellow/green/grey) and their on-colours. Scheme-independent by design.             |
| `lib/m3-palette.ts`   | M3 tonal tokens for both schemes, seeded from the brand teal `#006C7F`, plus the motion springs/easings/durations. |
| `lib/themes.ts`       | One MUI theme carrying both schemes as CSS variables: type scale, transitions, and every component override.       |

Rules that the code depends on:

- **Reach for palette roles, not hex.** Tonal surfaces are on the palette as
  `surfaces.*` (`bgcolor: "surfaces.containerHigh"`), and every accent role has
  an M3 container pair (`bgcolor: "error.container"`, `color: "error.onContainer"`).
- **Never use `action.hover` as a resting background.** It is a state layer —
  an overlay M3 reserves for expressing interaction — so a panel painted with
  it reads as permanently hovered. Use a `surfaces.*` step instead.
- **Cards are elevation 0** (set as a default prop). Anything that lands on
  MUI elevation 1–4 gets `surfaceContainerHigh` from the `MuiPaper` override,
  which is the same tone the panels _inside_ a card use, so the nesting
  flattens.
- **Dark-scheme overrides out-specify `sx`.** `theme.applyStyles("dark", …)`
  compiles to a selector with a `.dark` ancestor, which beats the single class
  an `sx` colour compiles to. A colour set in `sx` can therefore apply in light
  mode and be silently dropped in dark. Where a call site genuinely needs its
  own exact colour (status chips), it goes through the `--chip-bg`/`--chip-fg`
  custom properties the `MuiChip` override reads.
- **Colours handed to Recharts** are read off `theme.palette` in JS, since SVG
  attributes can't take CSS variables. That read is only correct in dark mode
  because the provider sets `forceThemeRerender` (see `lib/ThemeContext.tsx`).
- **Motion** comes from `spring()` / `m3Spring` / `collapseMotion` in
  `lib/m3-palette.ts`, not from hand-written durations. `prefers-reduced-motion`
  is honoured globally in the `MuiCssBaseline` override.

---

## Directory Structure

```
locations/              One settings file per place, picked by LOCATION (see Location settings)
  example.yaml          Minimal starter, used when LOCATION is unset in dev (CHANGE markers, no samples)
  worcester.yaml        The River Severn at Worcester – nearly every setting, with the reasoning (LOCATION=worcester)
location.schema.json    JSON Schema for the location files – editor autocomplete and checks only
scripts/
  typical-peak-flow.mjs Works out a flow gauge's typicalPeakM3s from EA Hydrology

app/
  api/
    sewage/             The water company's storm overflow feed, filtered to the catchment (lib/sewage.ts)
      live/             Same response with no cache – called when the cached one has expired
    rainfall/           EA rainfall gauges + Open-Meteo forecast + the river's level and flow (lib/rainfall.ts)
      live/             Same, no cache
    water-quality/      Uploaded SAS CSVs + the rain and flow before each, static; rebuilt on each upload
      upload/           POST: passcode-checked upload of one export (validates, stores, revalidates)
    risk-history/       Recorded spills by day, cached 3 h
      record/           Records a snapshot, the day records and each overflow's spills once per clock hour to the Blob store; called by keep-alive
    spill-history/      Each overflow's recorded spills, cached 3 h; rebuilt by the recorder when a spill starts or stops
  upload/               The tester's upload page (from Settings → Info → For Testers; noindex)
  layout.tsx            Root layout – ThemeRegistry, data provider, safe-area frame
  page.tsx              Home page – the cards
  globals.css           Global resets only; type and colour come from the theme
  manifest.ts           PWA web manifest

components/
  TopNavBar.tsx              App bar – share (text from lib/shareText.ts), settings, refresh, stale/offline banners
  SettingsModal.tsx          Bottom sheet – theme, links, conditions key, deep dive, version
  ConditionsKey.tsx          Legend for the status colours, map markers and chart bands
  GlanceCard.tsx             "At a Glance" – spilling now, last 48h, river level and upstream flow with trends, rain, latest sample, 7-day spill strip
  DataSources.tsx            How live each source is: SourceAlerts (home, problems only) + DataSourcesList (Settings → Info)
  CsoListCard.tsx            "Sewage Overflows" – state counts above the network as a river diagram
  SpillWeekStrip.tsx         A bar a day of spill hours across the catchment (from /api/risk-history)
  RiverSchematic.tsx         Transit-map view of the catchment, stops in downstream order
  CsoOutfallRow.tsx          One outfall as a row under its stop – where its spill is, times, map link, its recorded spills
  SpillHistoryDialog.tsx     One overflow's recorded spills – a calendar of spill days and every spill listed
  RainfallCard.tsx           Gauge stats, chart, change tiles
  RainfallChart.tsx          Recharts intensity/daily/forecast views
  LatestSampleCard.tsx       Newest Grandstand Road sample – counts, tier, tester's note, conditions
  SampleHistoryCard.tsx      Every sample – indicator toggle, picked sample with ‹ › stepping, tier counts, how the limits work
  SampleHistoryChart.tsx     Recharts history of one indicator in tier bands; tap/drag picks a sample (no tooltip)
  RiskHistoryCard.tsx        "Rain vs Water Quality" – scatter of each sample's bacteria against the rain, spills or river flow before it
  SampleDetails.tsx          One sample's counts, note and conditions – Latest Sample and the picked sample
  SampleBandChip.tsx         A sample's Excellent/Good/Poor band as a status chip
  UploadForm.tsx             The /upload page's form – passcode, file, the check's result
  WaterQualityInfoContent.tsx  Threshold tables + deep dive copy (shared)
  InfoPanel.tsx              Shared tonal panel, optionally a button
  StatTile.tsx               Labelled-figure tile (icon + label, value, detail) – gauges, periods, risk factors
  HeightMotion.tsx           EasedHeight (eases to its content's height) + ReservedHeight (keeps the bottom card's tallest height)
  SlidingToggleButtonGroup.tsx  Segmented control with a sliding pill
  SevernwatchLogo.tsx        Wave glyph, matching the installed app icons
  ThemeRegistry.tsx          Emotion cache + AppThemeProvider for SSR
  ServiceWorkerRegistration.tsx  Registers public/sw.js in production

lib/
  locationConfig.ts     Reads and checks locations/<LOCATION>.yaml (plain-English errors naming the setting)
  config.ts             The app's constants: the location's from its file (re-exported), plus endpoints, limits, links
  hooks.ts              useSevernData – all fetching, caching, offline state
  SevernDataContext.tsx React Context wrapping the hook
  csoStatus.ts          CSO state → label/colour/severity, in one place
  glance.ts             Pure: the facts At a Glance and the share text report (no verdict)
  riskHistory.ts        Pure: each day's rain and spills, as recorded hourly
  riskHistoryStore.ts   Server-only: one JSON file a month in Vercel Blob (or a local folder off Vercel)
  useRiskHistory.ts     Client hook: fetches /api/risk-history once, shared by Rain vs Water Quality and the At a Glance strip
  spillHistory.ts       Pure: each overflow's spills from the feed, merged across sightings; counts and per-day minutes
  useSpillHistory.ts    Client hook: fetches /api/spill-history once, shared by every outfall row
  sampleConditions.ts   Server-only: EA gauge rain and Bewdley flow in the 72 h before each sample (Hydrology API)
  river.ts              Server-only: the reach's level (with the EA's Low/Normal/High range) and the upstream flow, each with a trend; fetched with the rainfall
  shareText.ts          What the share button sends – the At a Glance facts as sentences
  waterQuality.ts       Sample bands against the bathing water limits, formatting, stats
  waterQualityCsv.ts    Server-only: reads + validates the SAS CSV export(s), merges by Survey ID
  waterQualityStore.ts  Server-only: uploaded exports in Vercel Blob (or a local folder off Vercel)
  fetchCache.ts         The shared 15-minute cache window and live/no-store switch
  sewage.ts             Builds the /api/sewage response – feed, catchment filter, geocoding
  rainfall.ts           EA rainfall fetching and shaping; builds the /api/rainfall response
  rainfallAnalysis.ts   Intensity/daily buckets, trailing sums, forecast total
  catchment.ts          Nearest-waypoint filtering (which waypoint, and how far)
  riverSchematic.ts     Outfalls -> the river diagram's rows, lanes and confluences
  statusColors.ts       The status colour vocabulary
  chartColors.ts        Chart series colours (kept out of the recharts chunk)
  chartMotion.ts        Chart entrances in CSS (lines wipe in) instead of recharts' JS animation
  m3-palette.ts         M3 tonal tokens + motion tokens
  themes.ts             The MUI theme
  ThemeContext.tsx      Colour-scheme provider/hooks (light/dark/system)
  storageKeys.ts        Canonical localStorage key names
  time.ts               Europe/London time and calendar-day helpers (no React, so servers can import it)
  useNowTicking.ts      Client hook: the current time, ticking each minute (kept out of time.ts)
  useFreshness.ts       "10:33 · just now" and whether data is stale – the stale/offline banners
  format.ts             Duration and "data as of" formatting
  useTooltipDismiss.ts  Closes a recharts tooltip on an outside press

types/
  index.ts              All shared TypeScript types
  yaml.d.ts             Lets the location file be imported as @location-config (untyped until locationConfig.ts checks it)

data/
  water-quality/        README on adding samples; local uploads (gitignored)

public/                 Static assets – icons, favicon, sw.js (offline shell)
```

---

## Key Files to Understand First

| File               | Why                                                                                |
| ------------------ | ---------------------------------------------------------------------------------- |
| `locations/*.yaml` | Every place-specific setting – waypoints, branches, gauge IDs, feed, sampling site |
| `lib/config.ts`    | The constants the code uses, the location's re-exported from its file              |
| `lib/hooks.ts`     | Entry point for all data – fetch, cache, offline fallback, staleness, state shape  |
| `lib/themes.ts`    | Why every component looks the way it does                                          |
| `types/index.ts`   | The full type vocabulary – read this before touching any data flow                 |
| `app/page.tsx`     | The single page – which cards exist and in what order                              |

---

## Data Sources

As configured for Worcester; the feed, stations and site are all set in the
location file.

| Data                          | Source                                                                                     | Notes                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| CSO spill status              | Severn Trent Water Storm Overflow Activity feed (public ArcGIS FeatureServer)              | No key; filtered to the catchment corridor                          |
| Outfall place names           | Nominatim reverse geocoding                                                                | Ongoing/Recent only, capped; cached 30 days                         |
| Rainfall                      | Environment Agency real-time rainfall network (`environment.data.gov.uk/flood-monitoring`) | 15-min readings, three gauges                                       |
| Rainfall forecast             | Open-Meteo `api.open-meteo.com/v1/forecast`                                                | Single point for Worcester, not per-gauge                           |
| River level and flow          | EA flood-monitoring: Worcester (Barbourne) level, station 2642; Bewdley flow, station 2001 | Latest + 8 h change and trend, with the rainfall; no Worcester flow |
| Rain and flow before samples  | EA Hydrology API (`environment.data.gov.uk/hydrology`), three gauges + Bewdley flow        | 15-min history; fetched at build, for the history chart             |
| Citizen science water quality | SAS CSV export, uploaded via `/upload` (Vercel Blob)                                       | No API; uploaded by hand. Static, rebuilt per upload                |

---

## State Management

`lib/hooks.ts` contains `useSevernData()`, the single source of truth, wrapped
in Context by `lib/SevernDataContext.tsx` so the cards and the nav bar all read
one fetch rather than three.

```ts
{
  cso: CsoResponse | null
  rainfall: RainfallResponse | null
  waterQuality: WaterQualityResponse | null
  csoError: boolean          // that source failed AND had no cache to fall back on
  rainfallError: boolean
  waterQualityError: boolean
  loading: boolean           // true only when there is genuinely nothing to render
  sources: Record<"cso" | "rainfall" | "waterQuality",
    { pending: boolean; fromSavedCopy: boolean }>  // per source - skeletons + data source status
  isRefreshing: boolean      // any fetch in flight
  isOffline: boolean
  lastFetchFailed: boolean   // a source couldn't be got from inside the cache window
  lastUpdated: string | null // oldest asOf across the live sources on screen (not water quality)
  error: string | null       // set only when offline with no cache at all
  refetch: () => void
}
```

The sources are fetched independently, so one feed blipping doesn't
discard data that arrived fine from the others. Spills and rainfall each try
their cached route (`/api/sewage`, `/api/rainfall`, both cached for 15 minutes –
`DATA_REVALIDATE_SECONDS` in `lib/fetchCache.ts`). If that fails, or hands back
an entry whose `asOf` is already past the window, they try the same route's
`/live` twin, which runs the same code (`lib/sewage.ts`, `lib/rainfall.ts`) with
no cache. Only then do they fall back to their own `localStorage` copy. The
`/live` step matters after a quiet spell: past the window the route cache gives
the first visitor its expired entry and rebuilds behind them, so without it
that visitor would see hours-old data.

The water quality samples skip the `/live` step and the age check
(`loadStaticSource`): `/api/water-quality` is static, rebuilt at deploy and
after each upload, so its `asOf` is always "old" and there is no live twin. It
goes straight from its route to its saved copy, and it stays out of
`lastUpdated` and the refetch-on-return check.

There is **no background poll**, matching Paddlecheck. Data is fetched on load,
on a manual refresh, and when the reader comes back to the app — tab shown,
window focused, signal regained, or page restored from the back/forward cache —
with data older than the 15-minute cache window. Every fetch
puts the cards into their skeletons, so the skeletons clearing means what's
on screen just came from the network; a poll would blank the page under
whoever was reading it. Each card waits only on the sources it draws
(`showSkeletonFor(data, …)` in `lib/hooks.ts`, reading `sources[key].pending`),
and each source is put on screen the moment it lands, so a slow rainfall feed
doesn't hold back the spills. At a Glance waits on all three, so it lands
in one piece rather than tile by tile; Rain vs Water Quality waits on the
samples and its own `/api/risk-history` fetch. Cards keep their fixed places
with skeletons rather than popping in as data arrives, so nothing moves under
the reader.

Each source's state - green live, amber behind, red failed, grey pulsing while
it loads - is listed under Data Sources in Settings → Info
(`components/DataSources.tsx`), with the time the spills and rain were
fetched. Spills go by when they were fetched; rain by its newest gauge reading
(amber past 3 hours), since `asOf` is fresh even when the gauges are not;
samples by the newest sample (amber past `WATER_QUALITY_STALE_DAYS`). The home
page shows a source under the At a Glance title only when it has a problem
nothing else there reports (rain gauges behind or missing, rain or samples
failing to load), and nothing at all otherwise. Offline, a failed update and
aged data are the banners'; a quiet sample is the Latest Sample card's; spills
failing is the At a Glance card's own error panel. A gauge row on the
Rainfall card shows its own reading's age only when it trails the freshest
gauge by an hour. The banner above the app bar says "Live update failed" only when the
last fetch couldn't get a source from inside the cache window (it fell back to
the saved copy, or the live fallback failed too); data that is merely past
`DATA_STALE_THRESHOLD_MS` (two windows, 30 minutes) because nobody has
refreshed gets "Showing data from … – refresh for the latest" instead. Both go
by the _oldest_ source, so fresh sewage data can't hide stale rainfall. Keep
the banner threshold well above the window: a successful fetch can return data
up to one window old, so a banner set just above it comes back a few minutes
after a refresh that worked. The nav bar works staleness out during render from
a ticking clock rather than holding it in state, so the render where a refresh
lands never pairs the new data with the old "stale" flag (`lib/useFreshness.ts`).

### Risk history

The app keeps its own history of rain and spills, which Severn Trent's feed
doesn't. (The route names say "risk" from when it also recorded a
High/Raised/Low verdict; that is gone, see `lib/glance.ts`.) The keep-alive
workflow calls `/api/risk-history/record` on every ping; the route records
once per clock hour (the other calls find the hour taken) by fetching the
app's own `/api/sewage` and `/api/rainfall`, so a recording is what a visitor
was shown. It writes to one private Blob file per month, `risk-history/2026-11.json`
(`lib/riskHistoryStore.ts`, a `RiskHistoryMonth`) - a read-modify-write that
is safe only because this route is the one writer:

- **`snapshots`** - one `RiskSnapshot` per hour, now just its time `at`: it
  marks the hour as recorded. `spillsSince` dates the spill history, which
  begins later than the snapshots and days.
  Months recorded before also carry the old verdict fields, unread.
- **`days`** - a `DayRecord` per London day: mean gauge rain, hours of
  spilling summed across the catchment, and how many overflows spilled. Each
  recording rewrites the last three days and keeps the most seen
  (`mergeDayRecords`), because gauge readings arrive hours late and a spill's
  length is only known once it ends.

- **`spills`** - each overflow's own spills by outfall id, start and end
  (`lib/spillHistory.ts`). The feed only gives an overflow's latest spill,
  but a finished one stays Recent for 48 h, so hourly sightings
  miss none; sightings of the same spill are merged by overlap. A spill
  still running carries `seenAt`, and stops counting there if recording
  stops. Served by `/api/spill-history` for each outfall row's "5 spills in
  the last 30 days" line and its calendar popup.

`/api/risk-history` returns the recorded spills as one `RiskHistoryDay` per
London day, reading the months back by name (never a list - that is a
metered Blob operation). Empty until a store is connected.

The chart's rain and river flow don't come from the record:
`/api/water-quality` attaches `rainBeforeMm` - the mean of the three EA
gauges over the 72 hours before each sample - and `flowBeforeM3s` - the
highest flow at Bewdley in the same 72 hours (`lib/sampleConditions.ts`).
Both come from the EA's Hydrology service, which keeps 15-minute readings
for years; rain is current to within hours, flow runs a few days behind.
(Its daily totals run 09:00 to 09:00 for rain and lag weeks, so aren't
used.) Flow at Bewdley stands for everything upstream - rain in Shropshire
and Wales, the overflows above Bewdley the app leaves out - with the travel
time built in. It is fetched at build and after each upload, with past
windows cached for a week - which also makes that route rebuild weekly. A
station missing over 10% of its readings is left out, and a sample with
none usable gets null.

`RiskHistoryCard` asks one question of them - is there a link between rain
or spills and poor water quality? - as a scatter: a dot per sample, rain (or,
by a toggle, hours of spilling or the river's peak flow) over its own day and the three before along
the bottom, its bacteria as a multiple of the Good limit up the side (log
scale, the worse of the two indicators). Rain and flow are the 72 hours
before each sample; spills are its own day and the three before. Tapping a dot shows its sample.
Two tiles give the same answer as counts of Poor samples after a wet spell
(or any spilling, or a river above a typical 3-day peak, 40 m³/s) and after less - or, below `MIN_POOR_TO_COMPARE` Poor
samples, a line saying there are too few to judge. The Rain view has
every sample from the start; the Spills view places a sample once all four
of its days were recorded. Off Vercel
the record uses the gitignored `data/risk-history/` folder.

---

## Local Storage Keys

Canonical names live in `lib/storageKeys.ts`.

| Key                            | Value                                                     |
| ------------------------------ | --------------------------------------------------------- |
| `themeMode`                    | `"light"` \| `"dark"` \| `"system"` (read/written by MUI) |
| `rainfallRange`                | `"forecast"` \| `"1h"` \| `"8h"` \| `"24h"` \| `"7d"`     |
| `severnwatch_csoData`          | Last successful `/api/sewage` response                    |
| `severnwatch_rainfallData`     | Last successful `/api/rainfall` response                  |
| `severnwatch_waterQualityData` | Last successful `/api/water-quality` response             |
| `sampleHistoryIndicator`       | `"eColi"` \| `"enterococci"`                              |

---

## Timezone & Localization

- All time-based logic and comparisons with external API data use the
  **`Europe/London`** timezone, to stay consistent with the Worcester location.
  Helpers are in `lib/time.ts`; don't reach for the runtime's local zone.
- The project adheres to **UK English** spelling (e.g. 'Licence', 'Customise',
  'Colour').

---

## Development Commands

```bash
npm install       # Install dependencies
npm run dev       # Start dev server at http://localhost:3000
npm run build     # Production build (needs LOCATION, e.g. LOCATION=worcester npm run build)
npm run lint      # ESLint check
```

Pre-commit lint runs via Husky. A `commit-msg` hook also runs commitlint,
rejecting commits whose first line isn't a valid Conventional Commit
(`type: subject`, type one of `feat`/`fix`/`perf`/`refactor`/`docs`/`chore`/
`style`/`test`/`build`/`ci`/`revert`). Merge commits are exempt.

---

## Merging Pull Requests

Squash merge every pull request into `main` – never a merge commit or a rebase merge,
so each PR lands as one commit. That commit is what `auto-tag.yml` reads for the version
bump and changelog, so its title must be a Conventional Commit (use the PR title, e.g.
`fix: …`), and a `BREAKING CHANGE:` footer has to go in the squash commit's body for a
major bump.

---

## CI Pipeline

- **ci.yml** – a `locations` job lists `locations/*.yaml`; `build` runs once per
  file (matrix, `LOCATION` set from it) and lints in the first of them, on
  every push/PR to `main` (Node 22). Never hard-code the list – forks rely on
  their own file being picked up without editing this workflow
- **auto-tag.yml** – on every push to `main` (i.e. right after a PR merges),
  runs `commit-and-tag-version` to bump `package.json`'s version, update
  `CHANGELOG.md`, commit both directly to `main`, and push a
  `severnwatch-vX.Y.Z` tag. No release PR, no approval step. `feat:` commits
  get a minor bump, `fix:`/`perf:`/etc. get a patch bump with a changelog
  entry, and a `BREAKING CHANGE:` footer bumps major (below 1.0 the tool makes
  that a minor bump instead). A `Release-As: x.y.z` footer on any commit since
  the last release sets the version outright - the only way to reach a new
  major from 0.x, and how 1.0.0 was cut. The job skips itself when the
  triggering commit is its own `chore(release): ...` commit, to avoid a
  loop, and everywhere except `Triafon-Labs/Severnwatch` – a fork's own
  release commits would rewrite `CHANGELOG.md` and `package.json` and
  conflict on every sync.
- **keep-alive.yml** – every 15 minutes, pings the deployed site
  (`https://severnwatch.vercel.app`, hard-coded in the workflow) and asserts
  that both API routes still return usable data (the gauge count against the
  `EXPECTED_GAUGES` repository variable – 3 here; a fork without it only
  checks for at least one). A fork skips it until it sets
  a `SITE_URL` repository variable pointing at its own deployment, which also
  overrides the default here. The 15-minute cadence matches both routes'
  `revalidate` window, so each ping rebuilds the caches as they expire, sparing
  a visitor the wait. Outfall place names are cached for 30 days
  (`unstable_cache` in `lib/sewage.ts`), so a rebuild only calls Nominatim -
  a second apart - for an outfall it hasn't named before; before that cache a
  cold rebuild took ~15s. GitHub runs schedules late and skips
  them under load, so it only narrows the gap; the client's `/live` fallback
  is what stops a visitor getting an expired entry. Its last step calls
  `/api/risk-history/record` (see Risk history), which only warns on failure.
  It deliberately does **not** assert on `asOf`:
  both routes stamp that with the time they built the response, not the time
  the readings were collected, so it is fresh by construction.

`ci.yml` and `auto-tag.yml` install through `.github/actions/npm-install`
rather than calling `npm ci` directly. See below for why. (`keep-alive.yml`
only curls the public site and checks out nothing.)

The Node version is pinned to 22 in both workflows and declared as
`engines.node` in `package.json`, which is also what Vercel reads when picking
a build image. Node 20 reached end of life in April 2026, and parts of the
release toolchain already require `node >=22`. Keep the two workflows, the
`engines` field, and the README in step with each other.

`ci.yml` cancels superseded runs on the same ref. `auto-tag.yml` deliberately
does **not** cancel: releases are queued one at a time so two quick merges
cannot bump from the same base and race each other's tag push.

### Dependabot and the lockfile

Dependabot regenerates `package-lock.json` with its own resolver, and that
resolver does not write **nested optional peer dependencies** that npm itself
installs ([dependabot-core#6317](https://github.com/dependabot/dependabot-core/issues/6317)).
`npm ci` then rejects the lockfile as out of sync and the PR fails on a build
error that has nothing to do with the package being bumped.

Two things keep this from recurring:

1. **`conventional-commits-filter` and `conventional-commits-parser` are direct
   `devDependencies`.** Nothing in this repo imports them. They are declared so
   that npm resolves them at the top level instead of nesting them under
   `@commitlint/read` to satisfy the optional peer dependencies of
   `@conventional-changelog/git-client`. A nested optional peer is the exact
   shape Dependabot drops; a direct dependency is one it must keep. Removing
   these two entries as "unused" reintroduces the failure —
   `commit-and-tag-version` pulls in the older v3/v4 line of the same packages,
   which is what forces the nesting.
2. **`.github/actions/npm-install` heals an out-of-sync lockfile** rather than
   failing, but only for Dependabot's own runs (and always in `auto-tag.yml`).
   For anyone else a lockfile that does not match the manifest is still a hard
   error, because there it means the lockfile was not committed.

Related: the `postcss` entry under `overrides` is bounded to `^8.5.10` rather
than `>=8.5.10`. An override replaces the range **every** package in the tree
asked for, so an open-ended `>=` would pull in a future postcss 9 the day it
ships and hand it to Next's build with nothing to catch it. Keep overrides
bounded to a major.

---

## Troubleshooting Husky Hooks

If Git hooks are not firing:

1. Run `npm install`.
2. Check if `.husky/_` exists and contains the hook wrappers.
3. Verify `git config core.hooksPath` is set to `.husky/_`.

---

## What This Project Does Not Have

- No database — everything is live-fetched, apart from the uploaded sample
  CSVs and the app's own hourly risk history (both Vercel Blob)
- No authentication
- No automated tests (Jest/Vitest/Playwright)
- No environment variables required locally (uploads need two in production)
- No multi-location support within one deployment (one `LOCATION` per build)
