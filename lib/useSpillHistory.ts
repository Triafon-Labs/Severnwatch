"use client";

import { useEffect, useState } from "react";
import { SpillHistoryResponse } from "@/types";

// Every overflow's recorded spills (app/api/spill-history), fetched once per
// page load and shared by every outfall row. Rows mount only when their stop
// is opened, so nothing is fetched until someone looks. A failed fetch gives
// null, and the rows simply leave the history line out.
let request: Promise<SpillHistoryResponse | null> | null = null;
let loaded: SpillHistoryResponse | null = null;

const load = (): Promise<SpillHistoryResponse | null> =>
  (request ??= fetch("/api/spill-history")
    .then((response) => (response.ok ? response.json() : null))
    .then((body: SpillHistoryResponse | null) => {
      loaded = body && typeof body.outfalls === "object" ? body : null;
      return loaded;
    })
    .catch(() => null));

export const useSpillHistory = (): SpillHistoryResponse | null => {
  const [data, setData] = useState(loaded);
  useEffect(() => {
    if (loaded) return;
    let cancelled = false;
    load().then((body) => {
      if (!cancelled) setData(body);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return data;
};
