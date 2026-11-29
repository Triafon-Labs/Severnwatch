"use client";

import { useMemo } from "react";
import {
  Box,
  Card,
  CardContent,
  Grow,
  Skeleton,
  Stack,
  Typography,
} from "@mui/material";
import CloudOffIcon from "@mui/icons-material/CloudOff";
import EventBusyIcon from "@mui/icons-material/EventBusy";
import { useSevernContext } from "@/lib/SevernDataContext";
import { showSkeletonFor } from "@/lib/hooks";
import { COUNT_UNIT, bandForSample, sampleTimeMs } from "@/lib/waterQuality";
import { formatDaysAgo, formatLondonDate, londonDaysAgo } from "@/lib/time";
import { useNowTicking } from "@/lib/useNowTicking";
import {
  WATER_QUALITY_SITE_NAME,
  WATER_QUALITY_STALE_DAYS,
} from "@/lib/config";
import { springTransition } from "@/lib/m3-palette";
import InfoPanel from "@/components/InfoPanel";
import { tileGridSx } from "@/components/StatTile";
import SampleDetails from "@/components/SampleDetails";
import SampleBandChip from "@/components/SampleBandChip";

// Mirrors the date line and the count tiles at their rendered heights.
const LatestSampleSkeleton: React.FC = () => (
  <Stack spacing={2} aria-hidden>
    <Skeleton variant="rounded" height={24} width="60%" animation="wave" />
    <Box sx={tileGridSx}>
      {[0, 1].map((i) => (
        <Skeleton key={i} variant="rounded" height={96} animation="wave" />
      ))}
    </Box>
  </Stack>
);

const LatestSampleCard: React.FC = () => {
  const data = useSevernContext();
  const { waterQuality, waterQualityError } = data;
  const showSkeleton = showSkeletonFor(data, {
    key: "waterQuality",
    hasData: !!waterQuality,
  });
  const now = useNowTicking();

  const samples = useMemo(() => waterQuality?.samples ?? [], [waterQuality]);
  const latest = samples[samples.length - 1];

  const band = latest ? bandForSample(latest) : null;
  const days = latest ? londonDaysAgo(sampleTimeMs(latest), now) : 0;

  return (
    <Card>
      <CardContent>
        <Typography variant="h5" component="h2">
          Latest Sample
        </Typography>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ mt: 0.5, mb: 2 }}
        >
          {waterQuality?.site.name ?? WATER_QUALITY_SITE_NAME} · counts{" "}
          {COUNT_UNIT}
        </Typography>

        {showSkeleton && <LatestSampleSkeleton />}

        {!showSkeleton && waterQualityError && !waterQuality && (
          <InfoPanel align="flex-start">
            <CloudOffIcon color="warning" sx={{ flexShrink: 0 }} />
            <Typography variant="body2" color="text.secondary">
              Couldn&apos;t load the water quality samples. Try refreshing.
            </Typography>
          </InfoPanel>
        )}

        {!showSkeleton && waterQuality && !latest && (
          <Typography variant="body2" color="text.secondary">
            No samples have been added yet.
          </Typography>
        )}

        {!showSkeleton && latest && (
          <Grow in appear {...springTransition()}>
            <Stack spacing={2}>
              {/* When, and its band as a chip - the same line Sample
                  History shows for a picked sample. The band is the At a
                  Glance tile's headline, so it isn't repeated here as a
                  panel of its own; this card is the detail behind it. */}
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 1,
                  flexWrap: "wrap",
                }}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                  {formatLondonDate(sampleTimeMs(latest), { withTime: true })} ·{" "}
                  {formatDaysAgo(days)}
                </Typography>
                {band && <SampleBandChip band={band} />}
              </Box>

              {days > WATER_QUALITY_STALE_DAYS && (
                <InfoPanel align="flex-start">
                  <EventBusyIcon color="warning" sx={{ flexShrink: 0 }} />
                  <Typography variant="body2" color="text.secondary">
                    No new sample for {days} days.
                  </Typography>
                </InfoPanel>
              )}

              <SampleDetails samples={samples} index={samples.length - 1} />
            </Stack>
          </Grow>
        )}
      </CardContent>
    </Card>
  );
};

export default LatestSampleCard;
