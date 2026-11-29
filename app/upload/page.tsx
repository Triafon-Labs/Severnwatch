import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Container } from "@mui/material";
import UploadForm from "@/components/UploadForm";
import { APP_NAME, SAMPLES_ENABLED } from "@/lib/config";

// Where the tester uploads each week's SAS export, reached from Settings ->
// Info -> For Testers. Kept out of search results; the passcode on the page
// guards uploads.
export const metadata: Metadata = {
  title: `Upload Samples – ${APP_NAME}`,
  robots: { index: false, follow: false },
};

export default function UploadPage() {
  // Nothing to upload to where the location file has no samples section.
  if (!SAMPLES_ENABLED) notFound();
  return (
    <Container maxWidth="sm" sx={{ px: 2 }}>
      <UploadForm />
    </Container>
  );
}
