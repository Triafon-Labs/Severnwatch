# Severnwatch

A water quality dashboard for the River Severn at Worcester, UK. It shows live sewage overflow (CSO) spill reports, rainfall upstream, river flow and weekly citizen science water samples, as published, without turning them into a verdict.

Sibling project to [Paddlecheck](https://github.com/Triafon-Labs/Paddlecheck), the Worcester Canoe Club paddling conditions app. The two share a tech stack, design and release setup, but they're separate apps.

> **Note:** This is primarily a hobby project, vibe coded for fun. Expect rough edges. Everything about Worcester lives in one settings file, so you can run your own copy for another stretch of river in England – see [Using It Elsewhere](#using-it-elsewhere).

> **Safety:** Severnwatch is an unofficial guide. It shows spill reports, rainfall, river flow and volunteer samples as they are published, so it can't tell you the water is clean. Outfalls without a monitor never show up, and monitors can be offline or wrong. Use your own judgement before going in or on the river.

## Features

- **At a glance**: overflows spilling now (in Worcester and upstream), the last 24 hours' rain, the river level in Worcester (Low, Normal or High by the Environment Agency's typical range) and the flow upstream at Bewdley, each rising, falling or steady, the latest sample's grade, and spill hours for each of the last 7 days
- **Sewage overflows**: every monitored outfall on the Severn from Bewdley down to Worcester, and on the Stour and Salwarpe, drawn as a river diagram, with which are spilling now, which spilled recently and which monitors are offline
- **Rainfall**: three Environment Agency gauges upstream, the last 7 days, plus a 48-hour forecast
- **Latest sample and sample history**: E. coli and Enterococci from the Surfers Against Sewage (SAS) volunteers at Grandstand Road, graded against the inland bathing water limits
- **Rain vs Water Quality**: each sample plotted against the rain, spills or river flow in the days before it
- **Share** a text summary of the same facts
- **PWA**: installable on a phone's home screen, and opens offline with the last data it fetched
- **Light/dark/system theme**

## How It Works

The browser only talks to the app's own API routes. Each route fetches its source server-side and caches the result for 15 minutes, so the number of visitors doesn't change how often the upstream services are hit.

| Data                         | Source                                                                                                                       | Key needed |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------- |
| CSO spill status             | Severn Trent Water's public storm overflow feed (ArcGIS)                                                                     | No         |
| Outfall place names          | [Nominatim](https://nominatim.org/) (OpenStreetMap), cached for 30 days                                                      | No         |
| Rainfall                     | [Environment Agency flood-monitoring API](https://environment.data.gov.uk/flood-monitoring/doc/rainfall), 15-minute readings | No         |
| River level and flow         | Environment Agency flood-monitoring API: Worcester (Barbourne) level, Bewdley flow (there's no flow gauge in Worcester)      | No         |
| Rainfall forecast            | [Open-Meteo](https://open-meteo.com/), one point for Worcester                                                               | No         |
| Rain and flow before samples | [Environment Agency Hydrology API](https://environment.data.gov.uk/hydrology/doc/reference), rain gauges and Bewdley flow    | No         |
| Water samples                | SAS's Water Quality Surveys CSV export, uploaded by hand each week (SAS has no API)                                          | No         |

If one source fails, the others still load, and the browser falls back to its own last copy of the one that failed.

There's no database. The exceptions are the uploaded sample CSVs and the app's own hourly record of spills and rainfall (used by the spill strip, each overflow's spill history and the Rain vs Water Quality card), both kept in a private [Vercel Blob](https://vercel.com/docs/vercel-blob) store.

## Tech Stack

- [Next.js](https://nextjs.org/) 16 (App Router) and React 19
- [Material UI (MUI)](https://mui.com/), themed to Material Design 3
- [TypeScript](https://www.typescriptlang.org/)
- [Recharts](https://recharts.org/): charts
- [Vercel Blob](https://vercel.com/docs/vercel-blob): uploaded samples and the spill record
- A small hand-written service worker (`public/sw.js`) for offline support

There's no login and no automated test suite.

## Getting Started

### Prerequisites

- Node.js v22 or later (matches CI and `engines.node` in `package.json`)
- npm
- Git

### Installation

```bash
git clone https://github.com/Triafon-Labs/Severnwatch.git
cd Severnwatch
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). With no settings, `npm run dev` uses `locations/example.yaml`, a cut-down Worcester with no sample cards, and says so in the terminal. For the full Worcester site, put `LOCATION=worcester` in a file called `.env.local` in the project root and restart (see [Choosing which file the app uses](#choosing-which-file-the-app-uses-location)).

The sample cards are empty until you upload a sample: none are committed (the SAS exports name the volunteers). The spill record is kept in `data/risk-history/` (gitignored).

To try the upload page locally, put `UPLOAD_PASSCODE=anything` in `.env.local` and restart. Uploads then go to `data/water-quality/uploads/` (also gitignored).

### Commands

```bash
npm run dev     # Development server at http://localhost:3000
npm run build   # Production build (needs LOCATION, e.g. LOCATION=worcester npm run build)
npm start       # Serve the production build
npm run lint    # ESLint
```

The service worker only registers in a production build, so use `npm run build && npm start` to test offline behaviour or installing the app.

## Adding Water Samples

Each week a tester downloads the SAS export and uploads it at `/upload` (also linked from **Settings → Info → For Testers**). The page checks the file, says how many samples are new, and the site shows them within a minute with no redeploy. [`data/water-quality/README.md`](data/water-quality/README.md) covers which file to download, what's read from it, and how to undo a bad upload.

## Using It Elsewhere

Everything about Worcester – the river, which overflows count, the gauges, the sampling site, the links – is in one settings file, `locations/worcester.yaml`. To cover another stretch of river, you write a file of your own; no code needs to change. This works the same way as [Paddlecheck's club files](https://github.com/Triafon-Labs/Paddlecheck#adapting-for-your-club).

### Before you start: will it work for your river?

- **England only, as it stands.** River levels, flows and rainfall come from the Environment Agency, which covers England. Wales (Natural Resources Wales), Scotland (SEPA) and Northern Ireland have separate services with different APIs, so a copy there would need `lib/river.ts`, `lib/rainfall.ts` and `lib/sampleConditions.ts` rewritten.
- **Your water company has to publish a live spill feed.** All nine English sewerage companies do, in the same format (see [Spill feed](#spill-feed-overflowsfeed)). Welsh Water and Scottish Water don't publish one in that format.
- **You need three kinds of gauge:** a river level gauge in your stretch, a flow gauge upstream of it, and one to three rain gauges. Most rivers big enough to swim or paddle in have them, but check before you start ([River gauges](#river-gauges-river), [Rain gauges](#rain-gauges-rain)).
- **Water samples are optional.** They come from a [Surfers Against Sewage](https://www.sas.org.uk/) testing group. Without one, leave the `samples` section out and the sample cards, the Rain vs Water Quality chart and the upload page aren't shown at all.
- **UK time is assumed.** Times are handled in `Europe/London` throughout (`lib/time.ts`).
- **Choosing which overflows count takes judgement.** It's the part that most decides whether the app tells the truth (see [Waypoints and branches](#waypoints-and-branches-overflowsbranches-overflowswaypoints)). Worcester's corridor took several rounds of checking against the river's actual course. Expect to spend time on yours too.

### The quickest route

You don't need to be a developer. With three tools you can get your own copy running:

1. **GitHub** holds your copy. Fork this repository into your own account or organisation (see [Fork or clone?](#fork-or-clone)).
2. **An AI assistant in Visual Studio Code** writes your settings. [GitHub Copilot](https://code.visualstudio.com/docs/copilot/overview) is built into [VS Code](https://code.visualstudio.com/) and has a free tier. Open your copy, tell it your river, town and water company, and it can find the gauges, fill in your location file and check it runs (see [Using an AI assistant](#using-an-ai-assistant)). You'll need [Node.js](https://nodejs.org/) 22 or later and Git installed first.
3. **Vercel** hosts it. Import your fork, set `LOCATION` to your file's name and deploy (see [Vercel](#vercel-recommended)).

Whichever way you do it, check what's been written before anyone relies on it, the waypoints especially. The sections below cover each step.

### Fork or clone?

- **Fork on GitHub** if you want your own hosted copy. It's the simplest route, and it lets you pull in later improvements from this repository (GitHub's "Sync fork" button).
- **Clone and push to a new repository** if you'd rather your copy had no visible link back to this one. You can still pull updates by adding this repository as a second remote.

Either way, keep your settings in a file of your own in `locations/` rather than editing Worcester's. Updates from this repository change `locations/worcester.yaml` and `locations/example.yaml`, never yours, so taking them later doesn't give you merge conflicts.

### Your settings: `locations/<your-place>.yaml`

There are two files to start from:

| File                       | What it is                                                                                                                 |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `locations/example.yaml`   | A starting point: one river, three waypoints, one rain gauge, no samples. Every line you need to change is marked `CHANGE` |
| `locations/worcester.yaml` | Worcester's settings, using nearly every setting, with comments explaining why each value is what it is                    |

**Setting up your place:**

1. Copy `locations/example.yaml` to a new file named after your place, e.g. `locations/bath.yaml`. Use lower case letters, numbers and hyphens.
2. Create a file called `.env.local` in the project root containing `LOCATION=bath`. It isn't committed; it's for your computer only.
3. Run `npm run dev` and work through every line marked `CHANGE`. Borrow from Worcester's file as you need more (tributaries, exclusions, samples). Settings marked _(optional)_ can be left out; the comment says what happens then.
4. When you deploy, set `LOCATION=bath` on your host too (see [Hosting](#hosting)).

CI builds every file in `locations/` on each push, yours included, with nothing to set up beyond turning Actions on (see [GitHub Actions in a Fork](#github-actions-in-a-fork)). You can delete `locations/worcester.yaml` from your copy, but keeping it costs nothing, leaves a full example to hand, and avoids a conflict if it changes here later.

#### Choosing which file the app uses (`LOCATION`)

The `LOCATION` environment variable names the file in `locations/`, without `.yaml`. It's read when `npm run dev` or `npm run build` starts, so restart after changing it.

| Command                     | `LOCATION` set                          | `LOCATION` not set                                                         |
| --------------------------- | --------------------------------------- | -------------------------------------------------------------------------- |
| `npm run dev`               | Uses `locations/<LOCATION>.yaml`        | Uses `locations/example.yaml`, with a notice in the terminal               |
| `npm run build` / deploying | Builds with `locations/<LOCATION>.yaml` | **Stops with an error** – nothing is built, and a live site stays as it is |
| `npm start`                 | Ignored                                 | Ignored                                                                    |

`npm start` serves whatever was last built, so to switch places, rebuild. A build never falls back to the example, because a site built from it would show a real-looking list of spills for a stretch of river nobody chose. If `LOCATION` names a file that doesn't exist, both commands stop and list the files there are.

Set it in `.env.local` on your computer (`LOCATION=worcester npm run dev` overrides it for one run), and in your host's environment variables when you deploy (Vercel: Project Settings → Environment Variables). CI sets it itself.

**Checking your changes.** `npm run dev` and `npm run build` check the chosen file first and stop with a message naming every problem:

```text
locations/bath.yaml has 2 problems:
  • overflows → waypoints → "Bathampton" → branch: "avn" isn't a branch. Use one of: avon, frome
  • overflows → branches → "frome" → joinsAt: "Freshford" isn't the name of a waypoint on "avon"
```

An indentation slip gives the line and column instead. With `npm run dev` running, changes show in the browser when you save.

**YAML basics.** Indent with spaces, two per level, never tabs. Quote text that contains `: ` or ` #`, and quote IDs made only of digits (`"2642"`).

**Editor help (optional).** In [VS Code](https://code.visualstudio.com/) with the [YAML extension](https://marketplace.visualstudio.com/items?itemName=redhat.vscode-yaml), every file in `locations/` gets suggestions as you type and mistakes underlined, from `location.schema.json`.

#### Using an AI assistant

Filling in a location file is a good job for an AI coding assistant (Claude Code, GitHub Copilot, Cursor or similar) working in your copy of the project. [`AGENTS.md`](AGENTS.md) explains the project to it, the Environment Agency's APIs are public, and the checks above tell it exactly what to fix. Something like:

> We want this app for the _[river]_ at _[town]_. Our water company is _[company]_, and the stretch we care about runs from _[place]_ to _[place]_. Copy `locations/example.yaml` to `locations/ourplace.yaml` and fill it in, following the comments in `locations/worcester.yaml` and the "Using It Elsewhere" section of README.md. Find the level, flow and rain gauges from the Environment Agency's station lists and check each returns recent readings. Run `node scripts/typical-peak-flow.mjs` for the flow gauge. Set `LOCATION=ourplace` in `.env.local`, run `npm run dev` and fix anything it reports. Then open `/api/sewage` and list which outfalls are in and which waypoint each sits under, and tell me any choices we should check.

Then go through that list of outfalls yourself, with a map. An assistant can place circles on a map; it can't know which brook drains away from your swimming spot.

#### Spill feed (`overflows.feed`)

Every English sewerage company publishes its overflows' live status to Water UK's [National Storm Overflow Hub](https://www.water.org.uk/waste-water/storm-overflows), each as a public ArcGIS feed with the same fields. Use your company's URL, with `/0/query` on the end, and its name as `company`:

| Company            | `feed`                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Anglian Water      | `https://services3.arcgis.com/VCOY1atHWVcDlvlJ/arcgis/rest/services/stream_service_outfall_locations_view/FeatureServer/0/query`                  |
| Northumbrian Water | `https://services-eu1.arcgis.com/MSNNjkZ51iVh8yBj/arcgis/rest/services/Northumbrian_Water_Storm_Overflow_Activity_2_view/FeatureServer/0/query`   |
| Severn Trent Water | `https://services1.arcgis.com/NO7lTIlnxRMMG9Gw/arcgis/rest/services/Severn_Trent_Water_Storm_Overflow_Activity/FeatureServer/0/query`             |
| South West Water   | `https://services-eu1.arcgis.com/OMdMOtfhATJPcHe3/arcgis/rest/services/NEH_outlets_PROD/FeatureServer/0/query`                                    |
| Southern Water     | `https://services-eu1.arcgis.com/6qJmARkS2dt2IjVA/arcgis/rest/services/SouthernWater_StormOverflowActivity_PROD_view/FeatureServer/0/query`       |
| Thames Water       | `https://services2.arcgis.com/g6o32ZDQ33GpCIu3/arcgis/rest/services/Thames_Water_Storm_Overflow_Activity_(Production)_view/FeatureServer/0/query` |
| United Utilities   | `https://services5.arcgis.com/5eoLvR0f8HKb7HWP/arcgis/rest/services/United_Utilities_Storm_Overflow_Activity/FeatureServer/0/query`               |
| Wessex Water       | `https://services.arcgis.com/3SZ6e0uCvPROr4mS/arcgis/rest/services/Wessex_Water_Storm_Overflow_Activity/FeatureServer/0/query`                    |
| Yorkshire Water    | `https://services-eu1.arcgis.com/1WqkK5cDKUbF0CkH/arcgis/rest/services/Yorkshire_Water_Storm_Overflow_Activity/FeatureServer/0/query`             |

These were checked in November 2026. Companies do move them: if yours has gone, search [ArcGIS Online](https://www.arcgis.com/home/search.html?q=%22Storm%20Overflow%20Activity%22) for "Storm Overflow Activity" and your company's name. Only Severn Trent's and South West Water's have run in this app at the time of writing; the rest share the same fields and should work, but check your outfalls appear before relying on it. All are licensed CC BY 4.0, and the app credits the company you name.

Remember what the feed can't show: outfalls with no monitor, and monitors that are offline or wrong. The app says so in its disclaimer; keep it.

#### Waypoints and branches (`overflows.branches`, `overflows.waypoints`)

The feed covers a whole company area, thousands of outfalls. Waypoints decide which few count. Each is a point with a radius. An outfall within the radius of any waypoint is shown, grouped under the nearest one, and the river diagram draws the waypoints as stops in the order you list them.

- **Place circles on the river, not on towns.** Follow the river's course on a map and overlap neighbouring circles along it. Any stretch outside every circle is silently left out. That's how Worcester's file once lost the whole Shrawley reach.
- **Decide how far upstream matters.** Further up means more spills that probably didn't reach you, diluted and slowed by the time they would. Worcester stops at Bewdley, about a day's travel for the water. There's no right answer, but write your reasoning in a comment so whoever comes after you knows it.
- **Don't let the last circle reach downstream.** Water below your stretch flows away from it. Worcester's Diglis circle is deliberately small for that reason.
- **Mark your stretch with `reach: true`.** Spills at those waypoints count as "in _place_" on At a Glance; everything above counts as upstream. At least one main-river waypoint needs it.
- **Tributaries are extra branches** with `joinsAt` naming the main-river waypoint they flow into, and `watercourses` listing text from the feed's receiving watercourse names (`STOUR`) that puts an outfall on that branch even when a main-river waypoint is nearer. Tributaries of tributaries aren't supported. List each tributary's waypoints in your file in river order, as with the main river.
- **Exclude what drains elsewhere.** A circle near a confluence will catch brooks that join below you, or flow to another river altogether. List them under `exclude → watercourses`. `exclude → outfallIds` drops single outfalls, such as one just below a weir.
- **Check the result.** With `npm run dev` running, open [`/api/sewage`](http://localhost:3000/api/sewage). Each outfall lists its `watercourse`, `waypointName` and `distanceKm`. Go through them with a map, and look for any you expected but don't see. Place names come from OpenStreetMap a few at a time, so a fresh copy fills in names over its first few refreshes. Any the lookup gets wrong can be fixed under `siteNames`.

#### Rain gauges (`rain`)

One to three Environment Agency tipping-bucket gauges, upstream of you or across the catchment that drains into your stretch. List the ones near a point with [`…/flood-monitoring/id/stations?parameter=rainfall&lat=52.2&long=-2.2&dist=15`](https://environment.data.gov.uk/flood-monitoring/id/stations?parameter=rainfall&lat=52.2&long=-2.2&dist=15) (use your own coordinates), and use each one's `stationReference` as `id`. The app reads each gauge's 15-minute measure, `<id>-rainfall-tipping_bucket_raingauge-t-15_min-mm`, which should be in its `measures` list. The EA gives rain gauges no names, so `label` is yours: the nearest village works.

#### River gauges (`river`)

**Level (`river.level`)**: a gauge in your stretch that reports level. Find one with [`…/stations?parameter=level&lat=…&long=…&dist=10`](https://environment.data.gov.uk/flood-monitoring/id/stations?parameter=level&lat=52.2&long=-2.2&dist=10). Its typical range, which the app's Low / Normal / High comes from, is in the station's own record (`…/id/stations/<ID>`). A station without one shows a level and trend but no band. `steadyWithinM` (optional, 0.1 m) is how much it can move in 8 hours and still read as steady; a weir-held river like Worcester's wants less.

**Flow (`river.flow`)**: a gauge upstream that reports flow, found the same way with `parameter=flow`. Ideally it's above every overflow you track, so its flow carries everything coming down to you. The Rain vs Water Quality chart reads its history from the EA's [Hydrology service](https://environment.data.gov.uk/hydrology/doc/reference), so check it's there: `node scripts/typical-peak-flow.mjs <ID>` fails with a message if not. That script also gives you `typicalPeakM3s`, the flow in a typical 3 days, which the chart splits samples on.

**There are two ID schemes, and they're easy to mix up.** The flood-monitoring API (used here) and the public [Check for flooding](https://check-for-flooding.service.gov.uk/) website number stations differently. Worcester Barbourne is `2642` in the API but `2092` on the website; the website's number is the `RLOIid` field in the API's station record. `stationId` needs the API number; a link in `usefulLinks` uses the website's.

#### Water samples (`samples`)

If a [Surfers Against Sewage](https://www.sas.org.uk/water-quality/) testing group samples your stretch, add a `samples` section with the site's name exactly as their CSV export spells it. Someone in the group then uploads the export each week; [`data/water-quality/README.md`](data/water-quality/README.md) explains how, and [Hosting](#hosting) covers the passcode and storage. Without the section, the app leaves the sample cards, the Latest Sample tile, the Rain vs Water Quality chart and the upload page out entirely.

#### Name and icons (`app`)

`app → name` renames the app everywhere it's shown (default "Severnwatch"). The logo and installable icons are the files in `public/`, all rendered from `public/favicon.svg`: replace that and regenerate the PNGs at the same sizes ([RealFaviconGenerator](https://realfavicongenerator.net/) does the lot). The offline cache's name in `public/sw.js` can stay as it is.

### Before you go live

- Go through every outfall in `/api/sewage` with a map, and look for missing ones, as above.
- Open each gauge's readings URL (`…/flood-monitoring/id/stations/<ID>/readings?_sorted&_limit=5`) and check they're recent. A gauge that's been offline for months still appears in the station list.
- Read the disclaimer at the foot of Settings → Info, and keep it or write your own under `app → disclaimer`. The app shows facts, not a verdict on whether the water is safe; keep it that way.
- Keep the credits in Settings → Info (see [Data Sources and Licences](#data-sources-and-licences)).

### Going further

To change behaviour rather than settings, these are the places to start:

| File                      | What it does                                                    |
| ------------------------- | --------------------------------------------------------------- |
| `lib/locationConfig.ts`   | Reads and checks the chosen `locations/*.yaml`                  |
| `lib/config.ts`           | The app's own settings, plus the location's from its file       |
| `lib/sewage.ts`           | The spill feed, the corridor filter and place names             |
| `lib/catchment.ts`        | Which waypoint (and branch) an outfall belongs to               |
| `lib/riverSchematic.ts`   | Waypoints → the river diagram's rows and lanes                  |
| `lib/river.ts`            | River level and flow, with their trends                         |
| `lib/rainfall.ts`         | Rain gauges and the Open-Meteo forecast                         |
| `lib/sampleConditions.ts` | Rain and flow before each sample, from the EA Hydrology service |
| `lib/waterQualityCsv.ts`  | Reading SAS's CSV export                                        |
| `lib/hooks.ts`            | Fetching on the client, and the offline fallback                |
| `types/index.ts`          | Every shared data type                                          |

[`AGENTS.md`](AGENTS.md) is the full technical reference: how data flows, how the spill record works, and the design system rules. It's written for AI coding assistants, but reads fine for people too.

## Hosting

The app needs a server (the API routes fetch and cache the data), so a static host such as GitHub Pages won't work.

### Vercel (recommended)

1. Sign in to [Vercel](https://vercel.com) with GitHub, **Add New → Project**, and import the repository.
2. Before deploying, open **Environment Variables** on the import screen and add `LOCATION`, set to your file's name (`worcester` for this site). The build stops without it.
3. Deploy.
4. For the spill record (and uploads, if you have samples), connect a Blob store (**Storage → Create → Blob**, **Private** access). That sets `BLOB_READ_WRITE_TOKEN` for you.
5. For uploads, also set `UPLOAD_PASSCODE` under **Settings → Environment Variables**, then redeploy.

Until steps 4 and 5 are done, `/upload` says uploads aren't set up, and the sample cards are empty. A location file with no `samples` section has no sample cards or upload page, and needs no passcode.

The app includes [Vercel Web Analytics](https://vercel.com/docs/analytics) and [Speed Insights](https://vercel.com/docs/speed-insights). They do nothing until you enable them in the Vercel dashboard. To remove them, delete `<Analytics />` and `<SpeedInsights />` from `app/layout.tsx`. Vercel's free Hobby plan is for personal, non-commercial use; check [their terms](https://vercel.com/docs/limits/fair-use-guidelines).

### Elsewhere

Any host that runs Node 22 works for the live data. Set `LOCATION` in its environment before building. Uploads and the spill record are written for Vercel Blob, so off Vercel they fall back to local folders, which only make sense on a server with a persistent disk. Serve the site over HTTPS, or the service worker won't register.

## GitHub Actions in a Fork

GitHub turns Actions off in a new fork until you enable them on the **Actions** tab. Once on:

| Workflow         | What it does                                                                                                                                  | In your fork                                                                                                                                       |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`         | Lint, and build each file in `locations/`, on every push and PR                                                                               | Keep it                                                                                                                                            |
| `auto-tag.yml`   | On every push to `main`, bumps the version, updates `CHANGELOG.md` and pushes a tag                                                           | Skips itself – it only runs in this repository                                                                                                     |
| `keep-alive.yml` | Every 15 minutes, checks the site and its API routes return data (a failed run sends you a GitHub notification) and records the hour's spills | Add a repository variable `SITE_URL` with your site's address (Settings → Secrets and variables → Actions → Variables). Until then it skips itself |

The keep-alive check also compares the number of rain gauges reporting with a repository variable, `EXPECTED_GAUGES`. Set it to the number in your location file so a gauge going missing is caught; unset, it only checks there's at least one.

Dependabot is [off by default in forks](https://github.blog/changelog/2022-11-07-dependabot-pull-requests-off-by-default-for-forks/), and best left that way.

## Development Notes

- Commit messages must follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat: ...`, `fix: ...`); a Git hook rejects anything else. The version bump and changelog are generated from them. A `Release-As: x.y.z` footer sets the next version outright.
- UK English throughout ("colour", "licence").
- All times are handled in `Europe/London` (`lib/time.ts`).

## Data Sources and Licences

The About section of the Settings sheet carries the credits these licences ask for. Keep it if you change that screen. If you deploy your own copy, you're responsible for meeting each source's terms:

- **Environment Agency** data is under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/), which requires the statement: _"This uses Environment Agency flood and river level data from the real-time data API (Beta)."_
- **Water company** storm overflow data is under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): Severn Trent's for this site, and every other English company's on the hub. The credit in Settings names `overflows → company` from your location file.
- **Open-Meteo**'s free API is for [non-commercial use](https://open-meteo.com/en/terms), with data under CC BY 4.0. Credit Open-Meteo.
- **Nominatim** place names are OpenStreetMap data under the [ODbL](https://www.openstreetmap.org/copyright), credited as "© OpenStreetMap contributors". Its [usage policy](https://operations.osmfoundation.org/policies/nominatim/) limits requests to one a second, which the app keeps to.
- **Surfers Against Sewage** samples are volunteers' citizen science results, credited to SAS. The exports include the surveyors' names, so they're kept in the private Blob store, not in this repository. The app doesn't read or show those names.

## Licence

[MIT](LICENSE). You can use, change and redistribute this freely, as long as the licence notice stays with the code.
