import fs from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";
import {
  PHASE_DEVELOPMENT_SERVER,
  PHASE_PRODUCTION_BUILD,
} from "next/constants";

// Which place the app covers: locations/<LOCATION>.yaml, chosen by the
// LOCATION environment variable (see "Choosing which file the app uses" in
// README.md). The same arrangement as Paddlecheck's settings files.
//
// - `next build` (a deployment, or `npm run build`) requires LOCATION. A site
//   that silently fell back to the example would show a real-looking list of
//   spills for a corridor nobody chose, so a missing LOCATION fails the build
//   instead - on Vercel the current site stays up.
// - `npm run dev` falls back to locations/example.yaml and says so in the
//   terminal, so a fresh copy runs with no setup.
//
// Set LOCATION in .env.local for your own computer, or in the host's
// environment variables (Vercel: Project Settings → Environment Variables).
const FALLBACK_LOCATION = "example";

const locationsDir = path.join(process.cwd(), "locations");
const availableLocations = () =>
  fs
    .readdirSync(locationsDir)
    .filter((f) => f.endsWith(".yaml"))
    .map((f) => f.replace(/\.yaml$/, ""))
    .join(", ");

const chooseLocation = (phase: string): string => {
  const location = (process.env.LOCATION ?? "").trim();
  // Only dev and build read the file. `next start` serves a finished build,
  // whose location was fixed when it was built, so nothing is checked or
  // printed there.
  if (phase !== PHASE_DEVELOPMENT_SERVER && phase !== PHASE_PRODUCTION_BUILD) {
    return location || FALLBACK_LOCATION;
  }
  if (!location) {
    if (phase === PHASE_PRODUCTION_BUILD) {
      throw new Error(
        `LOCATION isn't set, so there's no way to tell which place to build. ` +
          `Set it to the name of your file in locations/ (one of: ${availableLocations()}) – ` +
          `in .env.local, or in your host's environment variables ` +
          `(Vercel: Project Settings → Environment Variables).`
      );
    }
    // `next dev` loads this file in more than one process; the variable is
    // inherited, so the notice prints once.
    if (!process.env.SEVERNWATCH_LOCATION_NOTICE) {
      process.env.SEVERNWATCH_LOCATION_NOTICE = "shown";
      console.warn(
        `\n  LOCATION isn't set – using locations/${FALLBACK_LOCATION}.yaml. ` +
          `Set LOCATION in .env.local to use your own file.\n`
      );
    }
    return FALLBACK_LOCATION;
  }
  if (
    !/^[\w-]+$/.test(location) ||
    !fs.existsSync(path.join(locationsDir, `${location}.yaml`))
  ) {
    throw new Error(
      `LOCATION is "${location}", but there's no locations/${location}.yaml. ` +
        `Set LOCATION to one of: ${availableLocations()}.`
    );
  }
  return location;
};

const nextConfig = (phase: string): NextConfig => {
  const locationFile = `locations/${chooseLocation(phase)}.yaml`;
  return {
    turbopack: {
      // The chosen location's settings are imported like a module, as
      // "@location-config" (lib/locationConfig.ts).
      resolveAlias: {
        "@location-config": `./${locationFile}`,
      },
      rules: {
        "*.yaml": {
          loaders: ["yaml-loader"],
          as: "*.js",
        },
      },
    },
    env: {
      // Surfaced in the settings sheet's About section. Read from npm's own
      // env at build time rather than by importing package.json, which would
      // pull the whole manifest into the client bundle.
      NEXT_PUBLIC_APP_VERSION: process.env.npm_package_version,
      // The settings file in use, so a problem in it is reported by its name.
      NEXT_PUBLIC_LOCATION_FILE: locationFile,
    },
  };
};

export default nextConfig;
