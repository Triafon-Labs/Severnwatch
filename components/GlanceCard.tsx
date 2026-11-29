"use client";

import { useMemo } from "react";
import {
  Box,
  Card,
  CardContent,
  Chip,
  Grow,
  Skeleton,
  Stack,
  Typography,
} from "@mui/material";
import WavesIcon from "@mui/icons-material/Waves";
import HistoryIcon from "@mui/icons-material/History";
import WaterDropIcon from "@mui/icons-material/WaterDrop";
import ScienceOutlinedIcon from "@mui/icons-material/ScienceOutlined";
import HeightIcon from "@mui/icons-material/Height";
import SpeedIcon from "@mui/icons-material/Speed";
import CloudOffIcon from "@mui/icons-material/CloudOff";
import { useSevernContext } from "@/lib/SevernDataContext";
import { showSkeletonFor } from "@/lib/hooks";
import { useNowTicking } from "@/lib/useNowTicking";
import { BAND_LABEL, formatChange, levelBand } from "@/lib/river";
import { glanceFacts } from "@/lib/glance";
import { statusChipSx } from "@/lib/csoStatus";
import { formatDaysAgo, getLondonHHMM, londonDaysAgo } from "@/lib/time";
import { springTransition } from "@/lib/m3-palette";
import { SourceAlerts } from "@/components/DataSources";
import InfoPanel from "@/components/InfoPanel";
import { LOCATION_NAME, RIVER_FLOW_PLACE, SAMPLES_ENABLED } from "@/lib/config";
import StatTile, { tileGridSx } from "@/components/StatTile";
import SampleBandChip from "@/components/SampleBandChip";
import SpillWeekStrip, {
  SpillWeekStripSkeleton,
} from "@/components/SpillWeekStrip";

// The top of the page: what is happening on the river, as measured, with no
// verdict drawn from it (lib/glance.ts says why). Colour appears only where
// something was observed - an overflow discharging in Worcester - or graded
// against an official limit - the sample's band.

const HOUR_MS = 60 * 60 * 1000;
// A river reading older than this says when it was taken. The gauges report
// every 15 minutes, but the EA publishes in batches.
const READING_STALE_MS = 3 * HOUR_MS;
const readingTime = (iso: string, now: number): string | null => {
  const ms = Date.parse(iso);
  return now - ms > READING_STALE_MS
    ? `at ${getLondonHHMM(new Date(ms))}`
    : null;
};

// A tile's detail as short lines of whatever parts apply, one fact each -
// a "·"-joined line wrapped mid-way on a phone and left the dot dangling.
const joinDetail = (parts: (string | false | null | undefined)[]) => {
  const present = parts.filter((p): p is string => !!p);
  return present.length ? (
    <>
      {present.map((part) => (
        <Box component="span" key={part} sx={{ display: "block" }}>
          {part}
        </Box>
      ))}
    </>
  ) : undefined;
};

const GlanceCard: React.FC = () => {
  const data = useSevernContext();
  const { cso, rainfall, waterQuality, csoError } = data;
  // Each tile is drawn from its own source, but the card waits for all
  // three so it lands in one piece rather than tile by tile.
  const showSkeleton = showSkeletonFor(
    data,
    { key: "cso", hasData: !!cso },
    { key: "rainfall", hasData: !!rainfall },
    { key: "waterQuality", hasData: !!waterQuality }
  );
  const now = useNowTicking().getTime();
  const facts = useMemo(
    () => glanceFacts(cso, rainfall, waterQuality),
    [cso, rainfall, waterQuality]
  );
  const flow = facts.riverFlow;
  const level = facts.riverLevel;

  return (
    <Card>
      <CardContent>
        <Typography variant="h5" component="h2" sx={{ mb: 2 }}>
          At a Glance
        </Typography>
        {/* A source with a problem nothing else on the page reports - rain
            gauges gone quiet, a feed that failed. Nothing when all is well;
            every source's state is in Settings → Info
            (components/DataSources.tsx). */}
        <SourceAlerts />

        {showSkeleton && (
          <Stack spacing={2} aria-hidden>
            <Box sx={tileGridSx}>
              {Array.from({ length: SAMPLES_ENABLED ? 6 : 5 }, (_, i) => (
                <Skeleton
                  key={i}
                  variant="rounded"
                  height={88}
                  animation="wave"
                />
              ))}
            </Box>
            <SpillWeekStripSkeleton />
          </Stack>
        )}

        {!showSkeleton && (
          <Grow in appear {...springTransition()}>
            <Stack spacing={2}>
              <Box sx={tileGridSx}>
                <StatTile
                  icon={<WavesIcon />}
                  label="Spilling Now"
                  value={
                    !cso ? (
                      "Unavailable"
                    ) : facts.spillingInReach + facts.spillingUpstream === 0 ? (
                      "None"
                    ) : (
                      <Box
                        sx={{
                          display: "flex",
                          flexWrap: "wrap",
                          gap: 0.75,
                          alignItems: "center",
                        }}
                      >
                        {facts.spillingInReach > 0 && (
                          <Chip
                            size="small"
                            label={`${facts.spillingInReach} in ${LOCATION_NAME}`}
                            sx={statusChipSx("Ongoing")}
                          />
                        )}
                        {facts.spillingUpstream > 0 && (
                          <span>{facts.spillingUpstream} upstream</span>
                        )}
                      </Box>
                    )
                  }
                  detail={
                    !cso
                      ? "Couldn't load"
                      : facts.offlineInReach > 0
                        ? `${facts.offlineInReach} offline in ${LOCATION_NAME}`
                        : undefined
                  }
                />
                <StatTile
                  icon={<HistoryIcon />}
                  label="Last 48h"
                  value={cso ? `${facts.spilled48h} spilled` : "Unavailable"}
                />
                <StatTile
                  icon={<HeightIcon />}
                  label="River Level"
                  value={
                    level
                      ? `${level.value.toFixed(2)} m${level.trend ? `, ${level.trend}` : ""}`
                      : "No reading"
                  }
                  detail={joinDetail([
                    level &&
                      typeof level.change === "number" &&
                      formatChange(level.change, "", 2),
                    level && levelBand(level) && BAND_LABEL[levelBand(level)!],
                    level && readingTime(level.dateTime, now),
                  ])}
                />
                <StatTile
                  icon={<SpeedIcon />}
                  label="Upstream Flow"
                  value={
                    flow
                      ? `${Math.round(flow.value)} m³/s${flow.trend ? `, ${flow.trend}` : ""}`
                      : "No reading"
                  }
                  detail={joinDetail([
                    flow &&
                      typeof flow.change === "number" &&
                      formatChange(flow.change, "", 0),
                    RIVER_FLOW_PLACE,
                    flow && readingTime(flow.dateTime, now),
                  ])}
                />
                <StatTile
                  icon={<WaterDropIcon />}
                  label="Rain, 24h"
                  value={
                    facts.rain24hMm === null
                      ? "No readings"
                      : `${facts.rain24hMm} mm`
                  }
                />
                {/* Only where the location file has a samples section. */}
                {SAMPLES_ENABLED && (
                  <StatTile
                    icon={<ScienceOutlinedIcon />}
                    label="Latest Sample"
                    value={
                      facts.sampleBand ? (
                        <SampleBandChip band={facts.sampleBand} />
                      ) : facts.sample ? (
                        "Not graded"
                      ) : (
                        "None yet"
                      )
                    }
                    detail={
                      facts.sampleMs !== null
                        ? formatDaysAgo(londonDaysAgo(facts.sampleMs, now))
                        : undefined
                    }
                  />
                )}
              </Box>

              {/* Spills failing outright, with no saved copy to fall back
                  on - the one source this card can't do without. */}
              {csoError && !cso && (
                <InfoPanel align="flex-start">
                  <CloudOffIcon color="warning" sx={{ flexShrink: 0 }} />
                  <Typography variant="body2" color="text.secondary">
                    Couldn&apos;t load spill data. Try refreshing.
                  </Typography>
                </InfoPanel>
              )}

              <SpillWeekStrip />
            </Stack>
          </Grow>
        )}
      </CardContent>
    </Card>
  );
};

export default GlanceCard;
