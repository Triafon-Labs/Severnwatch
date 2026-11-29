import rawLocation from "@location-config";

// Reads the location's settings file - locations/<LOCATION>.yaml, chosen in
// next.config.ts - checks it, and turns it into the shapes lib/config.ts
// exports. A mistake stops `npm run dev` and `npm run build` with a message
// naming the setting, rather than quietly dropping outfalls from the page.
// The same arrangement as Paddlecheck's settings file loader.

export interface CatchmentWaypoint {
  name: string;
  // Short form for the river schematic, where a row is too narrow for the
  // full disambiguating name.
  label: string;
  lat: number;
  lon: number;
  radiusKm: number;
  branch: string;
  // Position along `branch`, furthest upstream first: the order the file
  // lists the branch's waypoints in. A sequence, not a distance - we have
  // outfall coordinates but no river-network topology, so the schematic can
  // say "this stop is upstream of that one" and nothing more.
  downstreamOrder: number;
  // Part of the stretch the app is about. Spills here count as "in <place>"
  // on At a Glance; everything above it as upstream.
  isReach?: boolean;
}

export interface RiverBranch {
  id: string;
  label: string;
  joinsAt: string | null; // null for the trunk itself
  // Receiving watercourse names (upper case) that put an outfall on this
  // branch when it's within range of one of the branch's waypoints, ahead
  // of a nearer waypoint on another branch.
  watercourses: string[];
}

export interface LocationConfig {
  app: { name: string; description: string; disclaimer: string };
  place: { name: string; river: string; latitude: number; longitude: number };
  overflows: {
    feed: string;
    company: string;
    recentHours: number;
    branches: RiverBranch[];
    waypoints: CatchmentWaypoint[];
    exclude: {
      watercourses: string[];
      localities: string[];
      outfallIds: string[];
    };
    siteNames: Record<string, string>;
  };
  rain: { gauges: { id: string; label: string }[] };
  river: {
    level: { stationId: string; place: string; steadyWithinM: number };
    flow: { stationId: string; place: string; typicalPeakM3s: number };
  };
  samples: { siteName: string; staleDays: number } | null;
  usefulLinks: { name: string; url: string }[];
}

// The rain chart has a colour for each of this many gauges
// (lib/chartColors.ts).
const MAX_GAUGES = 3;

const DEFAULTS = {
  appName: "Severnwatch",
  recentHours: 48,
  steadyWithinM: 0.1,
  staleDays: 14,
  disclaimer: (app: string) =>
    `${app} is an unofficial guide. It shows spill reports, rainfall, river flow and volunteer samples as they are published, so it can't promise the water is clean: outfalls without a monitor never show up, and monitors can be offline or wrong. Please use your own judgement before going in or on the river.`,
};

// --- A small checker that collects every problem before giving up ---

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const FILE =
  process.env.NEXT_PUBLIC_LOCATION_FILE ?? "The location's settings file";

const problems: string[] = [];
const missingSections: string[] = [];
const problem = (path: string, message: string) => {
  if (missingSections.some((section) => path.startsWith(`${section} → `)))
    return;
  problems.push(`${path}: ${message}`);
};

const show = (v: unknown) => (v === undefined ? "nothing" : JSON.stringify(v));

const obj = (v: unknown, path: string): Obj => {
  if (isObj(v)) return v;
  if (v === undefined) {
    problem(path, "missing");
    missingSections.push(path);
  } else problem(path, `expected a section of settings, found ${show(v)}`);
  return {};
};

const optionalObj = (v: unknown, path: string): Obj =>
  v === undefined || v === null ? {} : obj(v, path);

// Flags settings this file doesn't know - usually a typo, which would
// otherwise be silently ignored.
const known = (o: Obj, keys: string[], path: string) => {
  for (const key of Object.keys(o)) {
    if (!keys.includes(key))
      problem(
        path === "" ? key : `${path} → ${key}`,
        `isn't a setting here. Expected: ${keys.join(", ")}`
      );
  }
};

const str = (v: unknown, path: string): string => {
  if (typeof v === "string" && v.trim() !== "") return v.trim();
  // YAML reads 2642 as a number; station IDs are fine as text too.
  if (typeof v === "number") return String(v);
  problem(path, `expected some text, found ${show(v)}`);
  return "";
};

const optionalStr = (v: unknown, path: string, fallback: string) =>
  v === undefined || v === null ? fallback : str(v, path);

const url = (v: unknown, path: string): string => {
  const s = str(v, path);
  if (s && !/^https:\/\//.test(s)) problem(path, "must start with https://");
  return s;
};

const num = (v: unknown, path: string): number => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  problem(path, `expected a number, found ${show(v)}`);
  return 0;
};

const optionalNum = (v: unknown, path: string, fallback: number) =>
  v === undefined || v === null ? fallback : num(v, path);

const inRange = (n: number, min: number, max: number, path: string) => {
  if (n < min || n > max) problem(path, `must be between ${min} and ${max}`);
  return n;
};

const positive = (n: number, path: string) => {
  if (!(n > 0)) problem(path, "must be more than 0");
  return n;
};

const bool = (v: unknown, path: string): boolean => {
  if (typeof v === "boolean") return v;
  problem(path, `expected true or false, found ${show(v)}`);
  return false;
};

const list = (v: unknown, path: string): unknown[] => {
  if (Array.isArray(v)) return v;
  if (v === undefined) problem(path, "missing");
  else problem(path, `expected a list, found ${show(v)}`);
  return [];
};

const strList = (v: unknown, path: string): string[] =>
  v === undefined || v === null
    ? []
    : list(v, path).map((item, i) => str(item, `${path}[${i + 1}]`));

// The data the app uses (the EA's gauges, the water companies' feeds) is
// England's, so a point far outside Great Britain is almost certainly a
// latitude and longitude the wrong way round.
const latitude = (v: unknown, path: string) =>
  inRange(num(v, path), 49.5, 61, path);
const longitude = (v: unknown, path: string) =>
  inRange(num(v, path), -8.5, 2, path);

// Bigger than this and a circle is taking in another river's catchment.
const MAX_RADIUS_KM = 25;
const radius = (v: unknown, path: string) => {
  const n = num(v, path);
  if (typeof v === "number" && !(n > 0 && n <= MAX_RADIUS_KM))
    problem(path, `must be more than 0 and at most ${MAX_RADIUS_KM}`);
  return n;
};

// --- The sections ---

const parseBranches = (v: unknown): RiverBranch[] => {
  const branches = list(v, "overflows → branches").map((raw, i) => {
    const o = obj(raw, `overflows → branches[${i + 1}]`);
    const id = str(o.id, `overflows → branches[${i + 1}] → id`);
    const at = `overflows → branches → "${id || i + 1}"`;
    known(o, ["id", "label", "joinsAt", "watercourses"], at);
    return {
      id,
      label: str(o.label, `${at} → label`),
      joinsAt:
        o.joinsAt === undefined || o.joinsAt === null
          ? null
          : str(o.joinsAt, `${at} → joinsAt`),
      watercourses: strList(o.watercourses, `${at} → watercourses`).map((w) =>
        w.toUpperCase()
      ),
    };
  });
  const trunks = branches.filter((b) => b.joinsAt === null);
  if (branches.length > 0 && trunks.length !== 1)
    problem(
      "overflows → branches",
      `exactly one branch must be the main river (no joinsAt); found ${trunks.length}`
    );
  branches.forEach((b, i) => {
    if (branches.findIndex((other) => other.id === b.id) !== i)
      problem("overflows → branches", `"${b.id}" appears twice`);
  });
  return branches;
};

const parseWaypoints = (
  v: unknown,
  branches: RiverBranch[]
): CatchmentWaypoint[] => {
  const ids = branches.map((b) => b.id);
  const position: Record<string, number> = {};
  const waypoints = list(v, "overflows → waypoints").map((raw, i) => {
    const o = obj(raw, `overflows → waypoints[${i + 1}]`);
    const name = str(o.name, `overflows → waypoints[${i + 1}] → name`);
    const at = `overflows → waypoints → "${name || i + 1}"`;
    known(
      o,
      ["name", "label", "latitude", "longitude", "radiusKm", "branch", "reach"],
      at
    );
    const branch = str(o.branch, `${at} → branch`);
    if (branch && ids.length > 0 && !ids.includes(branch))
      problem(
        `${at} → branch`,
        `"${branch}" isn't a branch. Use one of: ${ids.join(", ")}`
      );
    const downstreamOrder = position[branch] ?? 0;
    position[branch] = downstreamOrder + 1;
    const waypoint: CatchmentWaypoint = {
      name,
      label: optionalStr(o.label, `${at} → label`, name),
      lat: latitude(o.latitude, `${at} → latitude`),
      lon: longitude(o.longitude, `${at} → longitude`),
      radiusKm: radius(o.radiusKm, `${at} → radiusKm`),
      branch,
      downstreamOrder,
    };
    if (o.reach !== undefined)
      waypoint.isReach = bool(o.reach, `${at} → reach`);
    return waypoint;
  });

  if (waypoints.length === 0 && Array.isArray(v))
    problem("overflows → waypoints", "needs at least one waypoint");
  waypoints.forEach((w, i) => {
    if (waypoints.findIndex((other) => other.name === w.name) !== i)
      problem("overflows → waypoints", `"${w.name}" appears twice`);
  });

  const trunk = branches.find((b) => b.joinsAt === null);
  if (trunk) {
    const onTrunk = waypoints.filter((w) => w.branch === trunk.id);
    if (onTrunk.length > 0 && !onTrunk.some((w) => w.isReach))
      problem(
        "overflows → waypoints",
        `mark at least one "${trunk.id}" waypoint with reach: true – the stretch the app is about`
      );
    for (const w of waypoints) {
      // A branch that doesn't exist has already been reported.
      if (w.isReach && ids.includes(w.branch) && w.branch !== trunk.id)
        problem(
          `overflows → waypoints → "${w.name}" → reach`,
          `only waypoints on the main river ("${trunk.id}") can be in the reach`
        );
    }
    for (const b of branches) {
      if (b.joinsAt !== null && !onTrunk.some((w) => w.name === b.joinsAt))
        problem(
          `overflows → branches → "${b.id}" → joinsAt`,
          `"${b.joinsAt}" isn't the name of a waypoint on "${trunk.id}"`
        );
    }
  }
  return waypoints;
};

const parseSiteNames = (v: unknown): Record<string, string> => {
  const o = optionalObj(v, "overflows → siteNames");
  return Object.fromEntries(
    Object.entries(o).map(([id, name]) => [
      id,
      str(name, `overflows → siteNames → ${id}`),
    ])
  );
};

const parse = (root: Obj): LocationConfig => {
  known(
    root,
    ["app", "place", "overflows", "rain", "river", "samples", "usefulLinks"],
    ""
  );

  const app = optionalObj(root.app, "app");
  known(app, ["name", "description", "disclaimer"], "app");
  const place = obj(root.place, "place");
  known(place, ["name", "river", "latitude", "longitude"], "place");
  const overflows = obj(root.overflows, "overflows");
  known(
    overflows,
    [
      "feed",
      "company",
      "recentHours",
      "branches",
      "waypoints",
      "exclude",
      "siteNames",
    ],
    "overflows"
  );
  const exclude = optionalObj(overflows.exclude, "overflows → exclude");
  known(
    exclude,
    ["watercourses", "localities", "outfallIds"],
    "overflows → exclude"
  );
  const rain = obj(root.rain, "rain");
  known(rain, ["gauges"], "rain");
  const river = obj(root.river, "river");
  known(river, ["level", "flow"], "river");
  const level = obj(river.level, "river → level");
  known(level, ["stationId", "place", "steadyWithinM"], "river → level");
  const flow = obj(river.flow, "river → flow");
  known(flow, ["stationId", "place", "typicalPeakM3s"], "river → flow");

  const placeName = str(place.name, "place → name");
  const riverName = str(place.river, "place → river");
  const appName = optionalStr(app.name, "app → name", DEFAULTS.appName);

  const branches = parseBranches(overflows.branches);

  const gauges = list(rain.gauges, "rain → gauges").map((raw, i) => {
    const o = obj(raw, `rain → gauges[${i + 1}]`);
    known(o, ["id", "label"], `rain → gauges[${i + 1}]`);
    return {
      id: str(o.id, `rain → gauges[${i + 1}] → id`),
      label: str(o.label, `rain → gauges[${i + 1}] → label`),
    };
  });
  if (Array.isArray(rain.gauges) && gauges.length === 0)
    problem("rain → gauges", "needs at least one gauge");
  if (gauges.length > MAX_GAUGES)
    problem(
      "rain → gauges",
      `at most ${MAX_GAUGES} – the rain chart has a colour for each of ${MAX_GAUGES}`
    );

  let samples: LocationConfig["samples"] = null;
  if (root.samples !== undefined && root.samples !== null) {
    const s = obj(root.samples, "samples");
    known(s, ["siteName", "staleDays"], "samples");
    samples = {
      siteName: str(s.siteName, "samples → siteName"),
      staleDays: positive(
        optionalNum(s.staleDays, "samples → staleDays", DEFAULTS.staleDays),
        "samples → staleDays"
      ),
    };
  }

  return {
    app: {
      name: appName,
      description: optionalStr(
        app.description,
        "app → description",
        `${riverName} water quality and rainfall conditions at ${placeName}`
      ),
      disclaimer: optionalStr(
        app.disclaimer,
        "app → disclaimer",
        DEFAULTS.disclaimer(appName)
      ),
    },
    place: {
      name: placeName,
      river: riverName,
      latitude: latitude(place.latitude, "place → latitude"),
      longitude: longitude(place.longitude, "place → longitude"),
    },
    overflows: {
      feed: url(overflows.feed, "overflows → feed"),
      company: str(overflows.company, "overflows → company"),
      recentHours: positive(
        optionalNum(
          overflows.recentHours,
          "overflows → recentHours",
          DEFAULTS.recentHours
        ),
        "overflows → recentHours"
      ),
      branches,
      waypoints: parseWaypoints(overflows.waypoints, branches),
      exclude: {
        watercourses: strList(
          exclude.watercourses,
          "overflows → exclude → watercourses"
        ).map((w) => w.toUpperCase()),
        localities: strList(
          exclude.localities,
          "overflows → exclude → localities"
        ).map((l) => l.toLowerCase()),
        outfallIds: strList(
          exclude.outfallIds,
          "overflows → exclude → outfallIds"
        ),
      },
      siteNames: parseSiteNames(overflows.siteNames),
    },
    rain: { gauges },
    river: {
      level: {
        stationId: str(level.stationId, "river → level → stationId"),
        place: optionalStr(level.place, "river → level → place", placeName),
        steadyWithinM: positive(
          optionalNum(
            level.steadyWithinM,
            "river → level → steadyWithinM",
            DEFAULTS.steadyWithinM
          ),
          "river → level → steadyWithinM"
        ),
      },
      flow: {
        stationId: str(flow.stationId, "river → flow → stationId"),
        place: str(flow.place, "river → flow → place"),
        typicalPeakM3s: positive(
          num(flow.typicalPeakM3s, "river → flow → typicalPeakM3s"),
          "river → flow → typicalPeakM3s"
        ),
      },
    },
    samples,
    usefulLinks: (root.usefulLinks === undefined
      ? []
      : list(root.usefulLinks, "usefulLinks")
    ).map((l, i) => {
      const o = obj(l, `usefulLinks[${i + 1}]`);
      known(o, ["name", "url"], `usefulLinks[${i + 1}]`);
      return {
        name: str(o.name, `usefulLinks[${i + 1}] → name`),
        url: url(o.url, `usefulLinks[${i + 1}] → url`),
      };
    }),
  };
};

// Exported for checking a file other than the one built in.
export const parseLocationConfig = (raw: unknown): LocationConfig => {
  problems.length = 0;
  missingSections.length = 0;
  if (!isObj(raw)) {
    throw new Error(
      `${FILE} has a problem:\n  • ` +
        (raw == null
          ? "the file is empty"
          : `expected settings such as "place:" and "overflows:", found ${show(raw)}`)
    );
  }
  const config = parse(raw);
  if (problems.length > 0) {
    throw new Error(
      `${FILE} has ${problems.length === 1 ? "a problem" : `${problems.length} problems`}:\n` +
        problems.map((p) => `  • ${p}`).join("\n")
    );
  }
  return config;
};

export const LOCATION: LocationConfig = parseLocationConfig(rawLocation);
