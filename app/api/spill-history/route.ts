import { NextResponse } from "next/server";
import { SpillEvent, SpillHistoryResponse } from "@/types";
import { parseMonth } from "@/lib/riskHistory";
import { mergeSpillEvents } from "@/lib/spillHistory";
import {
  historyAvailable,
  monthKey,
  previousMonthKey,
  readMonth,
} from "@/lib/riskHistoryStore";

// Every overflow's recorded spills, for the spill history on each outfall's
// row and its popup. Severn Trent's feed keeps no history, so these begin
// when recording does (app/api/risk-history/record); until then the lists
// are empty and `since` is null.
//
// Cached for three hours, like /api/risk-history, but the recorder rebuilds
// it as soon as a spill is seen to start or stop - so the cache only spares
// storage reads, and the popup is never hours behind the row above it.
// Has to be a literal (see lib/fetchCache.ts).
export const revalidate = 10800;

// The same reach back as /api/risk-history, which bounds reads per rebuild.
const MAX_MONTHS = 13;

export async function GET() {
  let outfalls: Record<string, SpillEvent[]> = {};
  let since: string | null = null;
  try {
    if (historyAvailable()) {
      // Newest month backwards, stopping at the first month that recorded
      // no spills - the months before spill recording began, which can
      // still hold snapshots and days from before it existed.
      let key = monthKey(Date.now());
      for (let i = 0; i < MAX_MONTHS; i++) {
        const month = parseMonth(await readMonth(key));
        if (!month.spillsSince) break;
        outfalls = mergeSpillEvents(month.spills, outfalls);
        since = month.spillsSince;
        key = previousMonthKey(key);
      }
    }
  } catch (error) {
    console.error("Error reading spill history:", error);
  }

  const body: SpillHistoryResponse = {
    outfalls,
    since,
    asOf: new Date().toISOString(),
  };
  return NextResponse.json(body);
}
