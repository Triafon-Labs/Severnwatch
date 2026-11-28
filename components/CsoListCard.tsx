"use client";

import {
  Card,
  CardContent,
  Chip,
  Grow,
  Skeleton,
  Stack,
  Typography,
} from "@mui/material";
import CloudOffIcon from "@mui/icons-material/CloudOff";
import { useSevernContext } from "@/lib/SevernDataContext";
import { showSkeletonFor } from "@/lib/hooks";
import InfoPanel from "@/components/InfoPanel";
import RiverSchematic, {
  RiverSchematicSkeleton,
} from "@/components/RiverSchematic";
import { springTransition } from "@/lib/m3-palette";
import SpillWeekStrip from "@/components/SpillWeekStrip";
import { CSO_STATE_ORDER, CSO_STATE_UI, statusChipSx } from "@/lib/csoStatus";
import { CsoOutfall, CsoState } from "@/types";

// Chips are the same height as MUI's small chip, so the row holds its height
// while the skeleton stands in for it.
const SUMMARY_HEIGHT = 24;

// The network at a glance, counted in the stops' own chip words - a key to
// the diagram rather than a second reading of the risk, which the Pollution
// Risk card gives (and counts differently, by where a spill's water is).
// Clear monitors only get a chip when nothing else is happening: "45 Clear"
// beside a discharge is reassurance the reader didn't ask for.
const OutfallSummary: React.FC<{ outfalls: CsoOutfall[] }> = ({ outfalls }) => {
  const counts = new Map<CsoState, number>();
  for (const o of outfalls) counts.set(o.state, (counts.get(o.state) ?? 0) + 1);
  const total = outfalls.length;
  const notClear = CSO_STATE_ORDER.filter(
    (s) => s !== "Not discharging" && counts.has(s)
  );

  return (
    <Stack
      direction="row"
      useFlexGap
      spacing={1}
      sx={{ flexWrap: "wrap", alignItems: "center", minHeight: SUMMARY_HEIGHT }}
    >
      {notClear.length === 0 ? (
        <Chip
          label={`All ${total} clear`}
          size="small"
          sx={statusChipSx("Not discharging")}
        />
      ) : (
        <>
          {notClear.map((state) => (
            <Chip
              key={state}
              label={`${counts.get(state)} ${CSO_STATE_UI[state].label}`}
              size="small"
              sx={statusChipSx(state)}
            />
          ))}
          <Typography variant="body2" color="text.secondary">
            of {total} monitors
          </Typography>
        </>
      )}
    </Stack>
  );
};

const CsoListCard: React.FC = () => {
  const data = useSevernContext();
  const { cso, csoError } = data;
  const outfalls = cso?.outfalls ?? [];
  const showSkeleton = showSkeletonFor(data, { key: "cso", hasData: !!cso });

  return (
    <Card>
      <CardContent>
        <Typography variant="h5" component="h2">
          Sewage Overflows
        </Typography>

        {showSkeleton && (
          <>
            <Stack
              direction="row"
              spacing={1}
              sx={{ mt: 1, mb: 2, height: SUMMARY_HEIGHT }}
            >
              <Skeleton
                variant="rounded"
                width={110}
                height={SUMMARY_HEIGHT}
                animation="wave"
                sx={{ borderRadius: "8px" }}
              />
              <Skeleton
                variant="rounded"
                width={80}
                height={SUMMARY_HEIGHT}
                animation="wave"
                sx={{ borderRadius: "8px" }}
              />
            </Stack>
            <RiverSchematicSkeleton />
          </>
        )}

        {!showSkeleton && csoError && !cso && (
          <InfoPanel align="flex-start" sx={{ mt: 2 }}>
            <CloudOffIcon color="warning" sx={{ flexShrink: 0 }} />
            <Typography variant="body2" color="text.secondary">
              Couldn&apos;t load CSO monitoring data. Try refreshing.
            </Typography>
          </InfoPanel>
        )}

        {!showSkeleton && cso && (
          <Grow in appear {...springTransition()}>
            <Stack spacing={2} sx={{ mt: 1 }}>
              {outfalls.length === 0 && (
                <Typography variant="body2" color="text.secondary">
                  No monitored CSOs found in this catchment.
                </Typography>
              )}

              {outfalls.length > 0 && (
                <>
                  <OutfallSummary outfalls={outfalls} />
                  <SpillWeekStrip />
                  <RiverSchematic outfalls={outfalls} />
                </>
              )}
            </Stack>
          </Grow>
        )}
      </CardContent>
    </Card>
  );
};

export default CsoListCard;
