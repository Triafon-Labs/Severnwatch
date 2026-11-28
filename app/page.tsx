import { Container, Stack } from "@mui/material";
import GlanceCard from "@/components/GlanceCard";
import CsoListCard from "@/components/CsoListCard";
import RainfallCard from "@/components/RainfallCard";
import LatestSampleCard from "@/components/LatestSampleCard";
import SampleHistoryCard from "@/components/SampleHistoryCard";
import RiskHistoryCard from "@/components/RiskHistoryCard";

export default function HomePage() {
  return (
    // 16px between cards, against the 24px inset the theme gives CardContent -
    // M3 wants the inset larger than the gap so the card edge is legible as a
    // boundary. The page used to sit at 32, which read as four unrelated
    // panels rather than one dashboard.
    //
    // The facts at a glance first, then what the water actually measured,
    // the spills that are the main live cause, then the rain that drives
    // them - so each card details something the glance only counts. The
    // sample history is the deepest read, so it goes last, with the record
    // of how rain, spills and flow compared to the samples after it.
    //
    // Kept fixed rather than reordered by the data (e.g. dropping a stale
    // sample down the page): cards that move around are harder to find than
    // any one order is to read. A stale sample says so on its own card.
    <Container maxWidth="md" sx={{ px: 2 }}>
      <Stack spacing={2}>
        <GlanceCard />
        <LatestSampleCard />
        <CsoListCard />
        <RainfallCard />
        <SampleHistoryCard />
        {/* Hidden only if no sample has rain, flow or spills against it. */}
        <RiskHistoryCard />
      </Stack>
    </Container>
  );
}
