// Works out river → flow → typicalPeakM3s for a location file: the highest
// flow in a typical 3 days at an EA flow gauge, in m³/s.
//
//   node scripts/typical-peak-flow.mjs <stationId> [years]
//
// It reads the gauge's daily mean flows from the EA Hydrology service (20
// years by default), takes the highest in each run of 3 days, and prints
// the median of those - the same way Worcester's 40 m³/s at Bewdley (2001)
// was worked out. The median, not the mean: floods drag the mean far above
// a typical day. Needs Node 22; no packages.

const HYDROLOGY = "https://environment.data.gov.uk/hydrology/id";
const [stationId, yearsArg] = process.argv.slice(2);
if (!stationId) {
  console.error(
    "Usage: node scripts/typical-peak-flow.mjs <stationId> [years]"
  );
  process.exit(1);
}
const years = Number(yearsArg ?? 20);

const getJson = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} from ${url}`);
  return response.json();
};

const measures = await getJson(
  `${HYDROLOGY}/measures?station.stationReference=${encodeURIComponent(stationId)}&observedProperty=waterFlow`
);
const daily = measures.items?.find(
  (m) => m.period === 86400 && /-flow-m-86400-/.test(m.notation)
);
if (!daily) {
  console.error(
    `Station ${stationId} has no daily mean flow on the EA Hydrology service. ` +
      "Check it's a flow gauge (not level only), and that you used the flood-monitoring station ID."
  );
  process.exit(1);
}

const since = new Date();
since.setFullYear(since.getFullYear() - years);
const readings = await getJson(
  `${HYDROLOGY}/measures/${daily.notation}/readings?mineq-date=${since.toISOString().slice(0, 10)}&_limit=100000`
);
const flows = (readings.items ?? [])
  .filter((r) => typeof r.value === "number" && Number.isFinite(r.value))
  .sort((a, b) => a.date.localeCompare(b.date))
  .map((r) => r.value);
if (flows.length < 365) {
  console.error(`Only ${flows.length} days of flow found - too few to judge.`);
  process.exit(1);
}

const peaks = [];
for (let i = 0; i + 3 <= flows.length; i++) {
  peaks.push(Math.max(flows[i], flows[i + 1], flows[i + 2]));
}
peaks.sort((a, b) => a - b);
const median = peaks[Math.floor(peaks.length / 2)];
const mean = flows.reduce((a, b) => a + b, 0) / flows.length;

console.log(`Station ${stationId}: ${flows.length} days of daily mean flow`);
console.log(`Long-term mean flow: ${mean.toFixed(1)} m³/s (not this one)`);
console.log(`Typical 3-day peak (median): ${median.toFixed(1)} m³/s`);
console.log(`\n    typicalPeakM3s: ${Math.round(median)}`);
