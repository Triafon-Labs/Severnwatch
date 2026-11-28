"use client";

import { Box, Skeleton, Stack, Typography } from "@mui/material";
import { RiskHistoryDay } from "@/types";
import { useRiskHistory } from "@/lib/useRiskHistory";
import { useNowTicking } from "@/lib/useNowTicking";
import { londonDayKey } from "@/lib/time";
import { STATUS_COLORS } from "@/lib/statusColors";

// The last week of spilling across the whole catchment, a bar a day - the
// context the live diagram can't give ("is this a bad week?"). From the
// app's own hourly record (app/api/risk-history): hours of spilling summed
// over every overflow, so two overflows running all day make 48h. That is
// the Environment Agency's own measure ("spill hours" in the EDM returns),
// so it's labelled in their words.
//
// Kept compact - short bars, small figures - because it sits above a
// diagram that is already long.

const DAYS = 7;
const BAR_AREA = 28;
// The scale never shrinks below a day of spilling, so a quiet week's one
// short spill doesn't fill the strip and read like a bad one.
const MIN_SCALE_HOURS = 24;
const STRIP_HEIGHT = 18 + 4 + 14 + BAR_AREA + 2 + 16;

const hoursText = (h: number) => (h < 1 ? "<1h" : `${Math.round(h)}h`);

const lastDays = (now: number): { key: string; label: string }[] => {
  // Noon UTC stays on the same London date all year, so stepping back a day
  // at a time never skips or repeats one across a clock change.
  const todayNoon = Date.parse(`${londonDayKey(now)}T12:00:00Z`);
  return Array.from({ length: DAYS }, (_, i) => {
    const ms = todayNoon - (DAYS - 1 - i) * 24 * 60 * 60 * 1000;
    return {
      key: londonDayKey(ms),
      label:
        i === DAYS - 1
          ? "Today"
          : new Date(ms).toLocaleDateString("en-GB", {
              weekday: "short",
              timeZone: "UTC",
            }),
    };
  });
};

export const SpillWeekStripSkeleton: React.FC = () => (
  <Skeleton
    variant="rounded"
    height={STRIP_HEIGHT}
    animation="wave"
    sx={{ borderRadius: "12px" }}
  />
);

const SpillWeekStrip: React.FC = () => {
  const { days, loading } = useRiskHistory();
  const now = useNowTicking().getTime();

  if (loading) return <SpillWeekStripSkeleton />;
  // Nothing recorded yet (no store connected): no strip rather than a week
  // of blanks.
  if (days.length === 0) return null;

  const byDate = new Map<string, RiskHistoryDay>(days.map((d) => [d.date, d]));
  const week = lastDays(now).map((d) => ({ ...d, day: byDate.get(d.key) }));
  const total = week.reduce((sum, d) => sum + (d.day?.spillHours ?? 0), 0);
  const scale = Math.max(
    MIN_SCALE_HOURS,
    ...week.map((d) => d.day?.spillHours ?? 0)
  );

  const description = week
    .map(({ label, day }) =>
      !day
        ? `${label}: not recorded`
        : day.spillHours === 0
          ? `${label}: no spills`
          : `${label}${label === "Today" ? " so far" : ""}: ${hoursText(day.spillHours)} from ${day.spillOutfalls} overflow${day.spillOutfalls === 1 ? "" : "s"}`
    )
    .join(", ");

  return (
    <Box>
      <Stack
        direction="row"
        sx={{ justifyContent: "space-between", alignItems: "baseline" }}
      >
        <Typography variant="caption" color="text.secondary">
          Spill hours, last 7 days
        </Typography>
        <Typography variant="caption" sx={{ fontWeight: 500 }}>
          {total === 0 ? "None" : hoursText(total)}
        </Typography>
      </Stack>
      <Box
        role="img"
        aria-label={`Spill hours across the catchment, last 7 days. ${description}.`}
        sx={{
          display: "grid",
          gridTemplateColumns: `repeat(${DAYS}, 1fr)`,
          gap: 0.75,
          mt: 0.5,
        }}
      >
        {week.map(({ key, label, day }) => {
          const hours = day?.spillHours ?? 0;
          const isToday = label === "Today";
          return (
            <Stack key={key} sx={{ alignItems: "center", minWidth: 0 }}>
              <Typography
                variant="caption"
                color="text.secondary"
                aria-hidden
                sx={{ height: 14, lineHeight: "14px", fontSize: "0.6875rem" }}
              >
                {day && hours > 0 ? hoursText(hours) : ""}
              </Typography>
              <Box
                aria-hidden
                sx={{
                  height: BAR_AREA,
                  width: "100%",
                  display: "flex",
                  alignItems: "flex-end",
                  borderBottom: "1px solid",
                  borderColor: "divider",
                }}
              >
                {day && hours > 0 && (
                  <Box
                    sx={{
                      width: "100%",
                      // A sliver at least, so a few minutes still shows.
                      height: `max(3px, ${(hours / scale) * 100}%)`,
                      borderRadius: "4px 4px 0 0",
                      bgcolor: STATUS_COLORS.red,
                      // Today is still filling in, so it's hatched: a
                      // partial day beside whole ones would otherwise read
                      // as a quiet one.
                      ...(isToday && {
                        backgroundImage: `repeating-linear-gradient(135deg, transparent 0 3px, color-mix(in srgb, ${STATUS_COLORS.red} 40%, white) 3px 5px)`,
                      }),
                    }}
                  />
                )}
              </Box>
              <Typography
                variant="caption"
                aria-hidden
                color={isToday ? "text.primary" : "text.secondary"}
                sx={{
                  height: 16,
                  lineHeight: "16px",
                  mt: 0.25,
                  fontSize: "0.6875rem",
                  fontWeight: isToday ? 600 : 400,
                  // A day before recording began: dimmed, so it isn't
                  // read as a dry one.
                  opacity: day ? 1 : 0.45,
                }}
              >
                {label}
              </Typography>
            </Stack>
          );
        })}
      </Box>
    </Box>
  );
};

export default SpillWeekStrip;
