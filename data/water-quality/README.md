# Citizen science water quality samples

Only where the location file has a `samples` section (`locations/*.yaml`,
`samples → siteName`). Without one, the sample cards and `/upload` aren't
part of the site at all.

The Latest Sample and Sample History cards, and the Latest Sample tile on
At a Glance, are built from Surfers Against Sewage's "Water Quality Surveys" CSV export.
SAS have no public API for it, so each week's export is added by hand.

## Adding new results

1. From SAS, download the Water Quality Surveys CSV export for the River
   Severn team (`SAS_Water_Quality_Surveys.csv`). Don't edit the file. The
   public map's "SAS Coliforms Map Data" download is **not** the right file:
   it's refused, with a message saying so.
2. In the app, open **Settings → Info → For Testers → Upload Sample
   Results** (or go straight to `/upload`), enter the passcode, choose the
   file and press Upload.

The page checks the file before anything is stored, then says what it found:
"25 samples, 1 new", or exactly what's wrong with the file. The cards
pick the new samples up within a minute, with no redeploy.

The page asks search engines not to list it.

## Where the samples come from

Every export uploaded through `/upload` is kept in a private Vercel Blob
store (`lib/waterQualityStore.ts`), and the app merges them by Survey ID in
upload order. Nothing is committed to this repository: the exports name the
volunteers who took the samples.

A later copy of a sample replaces an earlier one, so a corrected result wins.
A partial export can't remove samples an earlier one had. Uploading a file
with nothing new in it stores nothing.

To undo a bad upload, delete that file from the Blob store in the Vercel
dashboard (Storage → the store → `water-quality/`), then redeploy or upload
again so the route rebuilds.

## Setting it up on Vercel

Two things, both in the Vercel dashboard for the project:

- **Connect a Blob store** (Storage → Create → Blob, and choose **Private**
  access). Connecting it sets `BLOB_READ_WRITE_TOKEN` for you.
- **Set `UPLOAD_PASSCODE`** (Settings → Environment Variables) to the
  passcode testers will use, then redeploy.

Until both are set, `/upload` explains that uploads aren't set up, and the
sample cards say no samples have been added.

Running locally (`npm run dev`) needs neither: set `UPLOAD_PASSCODE` in
`.env.local`, and uploads are saved to `data/water-quality/uploads/`
(gitignored) instead of Blob. A fresh clone has no samples until you upload
an export there.

## What's read

- Only rows whose Site is **Grandstand Road** (`WATER_QUALITY_SITE_NAME` in
  `lib/config.ts`). Any other sites in the export are ignored.
- Only rows with Status **Approved**. Drafts are skipped, even where they
  hold the day's weather and the approved row for the same day doesn't.
- E. coli and Intestinal Enterococci, with their limits of detection kept:
  `<10` and `>1000` are shown as such, never as plain numbers.
- Air temperature, weather (on the day and the day before), rainfall (last
  24 hours and last 3 days), water users and Notes when they're filled in.
- Dates are read as UK day/month/year in Worcester time.
- Total Thermotolerant Coliforms are parsed but not shown. They're a broader
  count that E. coli is the main part of, and they've had no bathing water
  limit since 2006, so there's nothing to judge them against.

## If a file is rejected, or the build fails

Every file's column headings are checked. If SAS rename or drop a column, or
a count has a qualifier the parser doesn't recognise, the upload is
refused with the file, row and column named. A stored export that fails
the same check (after a parser change, say) stops the build. That's deliberate: showing wrong numbers
would be worse than showing none. Fix the parser in `lib/waterQualityCsv.ts`,
not the CSV.
