import { CsoResponse, SpillEvent } from "@/types";
import { londonDayKey } from "@/lib/time";

// Each overflow's own spills, as recorded hour by hour from the feed. Pure,
// so the recorder, the route and the card share it; the store is the
// risk history's (lib/riskHistoryStore.ts), a `spills` field in each month file.
//
// Severn Trent's feed only ever gives an outfall's latest spill, with its
// start and (once over) its end. A finished spill stays in the feed as
// Recent for 48 hours (lib/sewage.ts), so an hourly recording that
// misses a few hours still sees every spill - only two separate spills
// inside one hour can lose the first.

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// An ongoing spill is recorded with when it was last seen running. If
// recording stops, that is the latest the history can vouch for, so a spill
// not seen for this long is treated as ending there instead of running on
// for ever.
const ONGOING_TRUST_MS = 3 * HOUR_MS;

// The spills the feed shows right now, by outfall id.
export const eventsFromCso = (
  cso: CsoResponse,
  now: number
): Record<string, SpillEvent[]> => {
  const events: Record<string, SpillEvent[]> = {};
  for (const outfall of cso.outfalls) {
    if (!outfall.startISO) continue;
    if (outfall.state === "Ongoing") {
      events[outfall.id] = [
        {
          start: outfall.startISO,
          end: null,
          seenAt: new Date(now).toISOString(),
        },
      ];
    } else if (outfall.state === "Recent" && outfall.endISO) {
      events[outfall.id] = [{ start: outfall.startISO, end: outfall.endISO }];
    }
  }
  return events;
};

// When a spill can be said to have run to: its end, or for one still
// running, now - unless it hasn't been seen for a while (ONGOING_TRUST_MS).
export const spillEndMs = (event: SpillEvent, now: number): number => {
  if (event.end) return Date.parse(event.end);
  const seen = event.seenAt ? Date.parse(event.seenAt) : now;
  return now - seen > ONGOING_TRUST_MS ? seen : now;
};

export const isStillSpilling = (event: SpillEvent, now: number): boolean =>
  event.end === null && spillEndMs(event, now) === now;

// The interval a record vouches for, for overlap: an ongoing one up to when
// it was last seen.
const lastKnownMs = (event: SpillEvent): number =>
  Date.parse(event.end ?? event.seenAt ?? event.start);

// One outfall's spills, oldest first, with records of the same spill
// combined. The same spill is seen many times - first as Ongoing (start
// from the feed's StatusStart), later as Recent (start from
// LatestEventStart, which can differ by minutes) - so two records are one
// spill when their intervals overlap.
const mergeOutfall = (events: SpillEvent[]): SpillEvent[] => {
  const sorted = [...events].sort(
    (a, b) => Date.parse(a.start) - Date.parse(b.start)
  );
  const merged: SpillEvent[] = [];
  for (const event of sorted) {
    const prev = merged[merged.length - 1];
    if (prev && Date.parse(event.start) <= lastKnownMs(prev)) {
      const start =
        Date.parse(event.start) < Date.parse(prev.start)
          ? event.start
          : prev.start;
      // A known end wins over "still running": the later record saw it stop.
      const ends = [prev.end, event.end].filter((e): e is string => !!e);
      const end = ends.length
        ? ends.reduce((a, b) => (Date.parse(a) > Date.parse(b) ? a : b))
        : null;
      const seens = [prev.seenAt, event.seenAt].filter((s): s is string => !!s);
      merged[merged.length - 1] = {
        start,
        end,
        ...(end === null &&
          seens.length > 0 && {
            seenAt: seens.reduce((a, b) =>
              Date.parse(a) > Date.parse(b) ? a : b
            ),
          }),
      };
    } else {
      merged.push(event);
    }
  }
  return merged;
};

export const mergeSpillEvents = (
  existing: Record<string, SpillEvent[]>,
  incoming: Record<string, SpillEvent[]>
): Record<string, SpillEvent[]> => {
  const merged: Record<string, SpillEvent[]> = { ...existing };
  for (const [id, events] of Object.entries(incoming)) {
    merged[id] = mergeOutfall([...(merged[id] ?? []), ...events]);
  }
  return merged;
};

// Whether a merge changed anything a reader would see - not just an ongoing
// spill's seenAt moving on - so the route is rebuilt only when it did.
export const spillsDiffer = (
  a: Record<string, SpillEvent[]>,
  b: Record<string, SpillEvent[]>
): boolean => {
  const strip = (r: Record<string, SpillEvent[]>) =>
    JSON.stringify(
      Object.keys(r)
        .sort()
        .map((id) => [id, r[id].map((e) => [e.start, e.end])])
    );
  return strip(a) !== strip(b);
};

// The spills that ran at some point after recording began. The first
// recording also sees spills that had already finished (a spill stays in the
// feed as Recent for 48 hours), but before `since` the history has only each
// overflow's latest spill, not all of them - so counting those would mean a
// popup saying "1 spill recorded since" a date it ended before.
export const spillsSinceRecording = (
  events: SpillEvent[],
  sinceMs: number,
  now: number
): SpillEvent[] => events.filter((event) => spillEndMs(event, now) >= sinceMs);

// Spills that ran at some point in [fromMs, now], and their minutes inside it.
export const spillsInWindow = (
  events: SpillEvent[],
  fromMs: number,
  now: number
): { count: number; minutes: number } => {
  let count = 0;
  let minutes = 0;
  for (const event of events) {
    const start = Math.max(Date.parse(event.start), fromMs);
    const end = Math.min(spillEndMs(event, now), now);
    if (end < start) continue;
    count++;
    minutes += (end - start) / 60000;
  }
  return { count, minutes: Math.round(minutes) };
};

// Minutes spilling on each London day, "2026-11-16" -> 135. 15-minute steps,
// the monitors' own resolution, as lib/riskHistory.ts splits its day records.
export const spillMinutesByDay = (
  events: SpillEvent[],
  now: number
): Record<string, number> => {
  const STEP_MS = 15 * 60 * 1000;
  const byDay: Record<string, number> = {};
  for (const event of events) {
    const start = Date.parse(event.start);
    const end = spillEndMs(event, now);
    for (let t = start; t < end; t += STEP_MS) {
      const day = londonDayKey(t);
      byDay[day] = (byDay[day] ?? 0) + Math.min(STEP_MS, end - t) / 60000;
    }
  }
  return byDay;
};

// "41h", "35 min" - spill totals, where a minute-exact "41h 12 min" is
// false precision for a figure summed from 15-minute monitor readings.
export const formatSpillTotal = (minutes: number): string =>
  minutes < 60
    ? `${Math.max(1, Math.round(minutes))} min`
    : `${Math.round(minutes / 60)}h`;

export const SPILL_SUMMARY_DAYS = 30;
export const SPILL_SUMMARY_MS = SPILL_SUMMARY_DAYS * DAY_MS;
