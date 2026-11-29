"use client";

import { useMemo, useState } from "react";
import {
  Box,
  Button,
  Collapse,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { SpillEvent } from "@/types";
import {
  formatSpillTotal,
  isStillSpilling,
  spillEndMs,
  spillMinutesByDay,
  spillsInWindow,
} from "@/lib/spillHistory";
import { formatDuration } from "@/lib/format";
import { formatLondonDate, getLondonHHMM, londonDayKey } from "@/lib/time";
import { ON_STATUS_COLORS, STATUS_COLORS } from "@/lib/statusColors";
import { collapseMotion } from "@/lib/m3-palette";

// One overflow's recorded spills: a calendar of the days it spilled, shaded
// by how long, and every spill in a table underneath, collapsed until asked
// for. Opened from the history line on its row (CsoOutfallRow).

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

// How long a day spilled, in four steps. Steps rather than a continuous
// scale: the reader wants "a bit", "a lot" or "all day", and four shades of
// one red are about as many as can be told apart in a small square.
const SHADES = [
  { upTo: 0, label: "None" },
  { upTo: 2 * 60, label: "Up to 2h", mix: 30 },
  { upTo: 8 * 60, label: "2–8h", mix: 60 },
  { upTo: Infinity, label: "Over 8h", mix: 100 },
] as const;

const shadeOf = (minutes: number) =>
  SHADES.findIndex((shade) => minutes <= shade.upTo);

// Mixed with transparent rather than white, so the lighter steps sit on the
// dialog's own surface in either colour scheme.
const shadeSx = (index: number) => {
  const shade = SHADES[index];
  if (!("mix" in shade)) return { bgcolor: "surfaces.containerHigh" };
  return shade.mix === 100
    ? { bgcolor: STATUS_COLORS.red, color: ON_STATUS_COLORS.red }
    : {
        bgcolor: `color-mix(in srgb, ${STATUS_COLORS.red} ${shade.mix}%, transparent)`,
      };
};

const pad = (n: number) => String(n).padStart(2, "0");

const MONTH_NAME = (year: number, month: number) =>
  new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

// Calendar months from the first recorded to now, newest first - the one a
// reader most often wants is this month.
const monthsBetween = (fromKey: string, toKey: string) => {
  const [fy, fm] = fromKey.split("-").map(Number);
  let [y, m] = toKey.split("-").map(Number);
  const months: { year: number; month: number }[] = [];
  while (y > fy || (y === fy && m >= fm)) {
    months.push({ year: y, month: m });
    m--;
    if (m === 0) {
      m = 12;
      y--;
    }
  }
  return months;
};

const MonthGrid: React.FC<{
  year: number;
  month: number;
  minutesByDay: Record<string, number>;
  firstDay: string;
  today: string;
}> = ({ year, month, minutesByDay, firstDay, today }) => {
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  // Monday first, as UK calendars are.
  const lead = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;

  return (
    <Box>
      <Typography variant="subtitle2" sx={{ mb: 1 }}>
        {MONTH_NAME(year, month)}
      </Typography>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(7, 1fr)",
          gap: 0.5,
        }}
      >
        {WEEKDAYS.map((d, i) => (
          <Typography
            key={i}
            variant="caption"
            color="text.secondary"
            aria-hidden
            sx={{ textAlign: "center" }}
          >
            {d}
          </Typography>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <Box key={`lead-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const day = i + 1;
          const key = `${year}-${pad(month)}-${pad(day)}`;
          // Days before recording began, or still to come, weren't watched:
          // left unfilled, so they can't be read as days without a spill.
          const recorded = key >= firstDay && key <= today;
          const minutes = minutesByDay[key] ?? 0;
          const shade = shadeOf(minutes);
          const dateText = formatLondonDate(Date.parse(`${key}T12:00:00Z`), {
            withWeekday: false,
          });
          return (
            <Box
              key={key}
              role="img"
              aria-label={
                !recorded
                  ? `${dateText}: not recorded`
                  : minutes > 0
                    ? `${dateText}: spilled ${formatSpillTotal(minutes)}`
                    : `${dateText}: no spill`
              }
              sx={{
                aspectRatio: "1",
                borderRadius: "8px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                ...(recorded ? shadeSx(shade) : { color: "text.disabled" }),
                ...(key === today && {
                  outline: "2px solid",
                  outlineColor: "primary.main",
                  outlineOffset: -2,
                }),
              }}
            >
              <Typography variant="caption" sx={{ color: "inherit" }}>
                {day}
              </Typography>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
};

// A spill's row in the table: "Tue 18 Nov" and "02:15–09:40"; still
// running, "from 02:15"; across midnight, "22:00–03:00" with "to Wed 19
// Nov" under it.
const spanParts = (
  event: SpillEvent,
  now: number
): { date: string; time: string; endDate?: string } => {
  const start = Date.parse(event.start);
  const date = formatLondonDate(start);
  const startTime = getLondonHHMM(new Date(start));
  if (isStillSpilling(event, now)) return { date, time: `from ${startTime}` };
  const end = spillEndMs(event, now);
  const time = `${startTime}–${getLondonHHMM(new Date(end))}`;
  return londonDayKey(start) === londonDayKey(end)
    ? { date, time }
    : { date, time, endDate: formatLondonDate(end) };
};

const SpillHistoryDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  events: SpillEvent[];
  since: string;
  now: number;
}> = ({ open, onClose, title, subtitle, events, since, now }) => {
  // The list is long once an overflow has spilled a few times; the calendar
  // answers "how often" at a glance, so the list waits to be asked for.
  const [listOpen, setListOpen] = useState(false);
  const minutesByDay = useMemo(
    () => spillMinutesByDay(events, now),
    [events, now]
  );
  const firstDay = londonDayKey(Date.parse(since));
  const today = londonDayKey(now);
  const months = monthsBetween(firstDay.slice(0, 7), today.slice(0, 7));
  // Minutes from `since` on, as the row counts them, so a spill that began
  // before recording did gives both the same total.
  const totalMinutes = spillsInWindow(events, Date.parse(since), now).minutes;
  const newestFirst = [...events].reverse();
  const sinceText = formatLondonDate(Date.parse(since), {
    withWeekday: false,
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      scroll="paper"
      aria-labelledby="spill-history-title"
      slotProps={{ paper: { sx: { borderRadius: "28px" } } }}
    >
      <DialogTitle
        id="spill-history-title"
        sx={{ display: "flex", alignItems: "flex-start", gap: 1, pr: 1.5 }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h5" component="span" sx={{ display: "block" }}>
            {title}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {subtitle}
          </Typography>
        </Box>
        <IconButton onClick={onClose} aria-label="close" sx={{ mt: -0.5 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ borderBottom: "none" }}>
        <Stack spacing={3}>
          <Typography variant="body2">
            {events.length === 0
              ? `No spills recorded since ${sinceText}.`
              : `${events.length} spill${events.length === 1 ? "" : "s"} recorded since ${sinceText}, ${formatSpillTotal(totalMinutes)} in all.`}
          </Typography>

          {months.map(({ year, month }) => (
            <MonthGrid
              key={`${year}-${month}`}
              year={year}
              month={month}
              minutesByDay={minutesByDay}
              firstDay={firstDay}
              today={today}
            />
          ))}

          <Stack
            direction="row"
            useFlexGap
            spacing={1.5}
            sx={{ flexWrap: "wrap" }}
            aria-hidden
          >
            {SHADES.map((shade, i) => (
              <Stack
                key={shade.label}
                direction="row"
                spacing={0.75}
                sx={{ alignItems: "center" }}
              >
                <Box
                  sx={{
                    width: 14,
                    height: 14,
                    borderRadius: "4px",
                    ...shadeSx(i),
                  }}
                />
                <Typography variant="caption" color="text.secondary">
                  {shade.label}
                </Typography>
              </Stack>
            ))}
          </Stack>

          {newestFirst.length > 0 && (
            <Box sx={{ mt: -1.5 }}>
              <Button
                onClick={() => setListOpen((o) => !o)}
                endIcon={listOpen ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                aria-expanded={listOpen}
                aria-controls="spill-history-list"
                size="small"
                sx={{ ml: -1.5 }}
              >
                {listOpen
                  ? "Hide Every Spill"
                  : `Show Every Spill (${newestFirst.length})`}
              </Button>
              <Collapse in={listOpen} unmountOnExit {...collapseMotion}>
                <TableContainer id="spill-history-list" sx={{ mt: 1 }}>
                  <Table
                    size="small"
                    aria-label={`Every spill at ${title}`}
                    // Narrow cells: three columns in a phone-width dialog.
                    sx={{ "& td, & th": { px: 0.75 } }}
                  >
                    <TableHead>
                      <TableRow>
                        {["Date", "Time", "Length"].map((heading, i) => (
                          <TableCell
                            key={heading}
                            align={i === 2 ? "right" : "left"}
                            sx={{
                              typography: "caption",
                              color: "text.secondary",
                              fontWeight: 500,
                            }}
                          >
                            {heading}
                          </TableCell>
                        ))}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {newestFirst.map((event, idx) => {
                        const running = isStillSpilling(event, now);
                        const minutes = Math.round(
                          (spillEndMs(event, now) - Date.parse(event.start)) /
                            60000
                        );
                        const { date, time, endDate } = spanParts(event, now);
                        return (
                          <TableRow
                            key={event.start}
                            sx={{
                              // A tonal step, not `action.hover` (a state
                              // layer), as the threshold tables do.
                              bgcolor:
                                idx % 2 === 1
                                  ? "surfaces.containerHigh"
                                  : "transparent",
                            }}
                          >
                            <TableCell sx={{ whiteSpace: "nowrap" }}>
                              {date}
                            </TableCell>
                            <TableCell sx={{ whiteSpace: "nowrap" }}>
                              {time}
                              {endDate && (
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                  sx={{ display: "block" }}
                                >
                                  to {endDate}
                                </Typography>
                              )}
                            </TableCell>
                            <TableCell
                              align="right"
                              sx={{
                                whiteSpace: "nowrap",
                                ...(running && {
                                  color: "error.main",
                                  fontWeight: 500,
                                }),
                              }}
                            >
                              {running
                                ? `${formatDuration(minutes)} so far`
                                : formatDuration(minutes)}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Collapse>
            </Box>
          )}
        </Stack>
      </DialogContent>
    </Dialog>
  );
};

export default SpillHistoryDialog;
