import { CsoResponse, RainfallResponse, WaterQualityResponse } from "@/types";
import { APP_NAME } from "@/lib/config";
import { BAND_LABEL, formatChange, levelBand } from "@/lib/river";
import { glanceFacts, plural } from "@/lib/glance";
import { SAMPLE_BAND_UI, SampleBand } from "@/lib/waterQuality";
import { formatDaysAgo, formatLondonDate, londonDaysAgo } from "@/lib/time";

// What the share button sends: the At a Glance card's facts as sentences, so
// it reads as a message rather than a list of tile captions. No verdict -
// the card doesn't give one either (see lib/glance.ts).

const SAMPLE_DOT: Record<SampleBand, string> = {
  excellent: "🟢",
  good: "🟢",
  poor: "🔴",
};

// " (+0.21 m in 8h, normal)", or nothing with no parts.
const bracket = (parts: (string | false | null | undefined)[]) => {
  const present = parts.filter(Boolean);
  return present.length ? ` (${present.join(", ")})` : "";
};

export const buildShareText = (
  cso: CsoResponse | null,
  rainfall: RainfallResponse | null,
  waterQuality: WaterQualityResponse | null,
  now: number = Date.now()
): string => {
  const facts = glanceFacts(cso, rainfall, waterQuality);
  const lines: string[] = [];

  if (cso) {
    const { spillingInWorcester: here, spillingUpstream: up } = facts;
    if (here + up === 0) {
      lines.push("✅ No sewage overflows discharging right now");
    } else if (here > 0) {
      lines.push(
        `🚰 ${plural(here, "overflow")} discharging in Worcester right now` +
          (up > 0 ? `, and ${up} upstream` : "")
      );
    } else {
      lines.push(`🚰 ${plural(up, "overflow")} discharging upstream right now`);
    }
    if (facts.spilled48h > 0) {
      lines.push(
        `🕑 ${plural(facts.spilled48h, "overflow")} spilled in the last 48 hours`
      );
    }
    if (facts.offlineInWorcester > 0) {
      lines.push(
        `❔ ${plural(facts.offlineInWorcester, "Worcester monitor")} offline, so spills there can't be seen`
      );
    }
  }

  if (facts.rain24hMm !== null) {
    lines.push(`🌧️ ${facts.rain24hMm} mm of rain in the last 24 hours`);
  }

  const level = facts.levelWorcester;
  if (level) {
    const band = levelBand(level);
    lines.push(
      `📏 River level in Worcester: ${level.value.toFixed(2)} m` +
        (level.trend ? `, ${level.trend}` : "") +
        bracket([
          typeof level.change === "number" &&
            formatChange(level.change, "m", 2),
          band && BAND_LABEL[band].toLowerCase(),
        ])
    );
  }
  const flow = facts.flowBewdley;
  if (flow) {
    lines.push(
      `🌊 Upstream flow at Bewdley: ${Math.round(flow.value)} m³/s` +
        (flow.trend ? `, ${flow.trend}` : "") +
        bracket([
          typeof flow.change === "number" &&
            formatChange(flow.change, "m³/s", 0),
        ])
    );
  }

  if (facts.sampleBand && facts.sampleMs !== null) {
    const when = `${formatLondonDate(facts.sampleMs)}, ${formatDaysAgo(londonDaysAgo(facts.sampleMs, now))}`;
    lines.push(
      `${SAMPLE_DOT[facts.sampleBand]} Latest water sample: ${SAMPLE_BAND_UI[facts.sampleBand].label} (${when})`
    );
  }

  if (lines.length === 0) {
    return `Check current River Severn conditions at Worcester on ${APP_NAME}.`;
  }
  return ["*River Severn at Worcester*", ...lines].join("\n");
};
