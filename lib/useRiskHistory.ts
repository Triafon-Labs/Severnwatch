"use client";

import { useEffect, useState } from "react";
import { RiskHistoryDay, RiskHistoryResponse } from "@/types";

// The recorded risk, a day at a time (app/api/risk-history). Fetched once
// per page load and shared by the cards that draw it (Rain vs Water Quality,
// and the spill strip on Sewage Overflows), rather than through
// useSevernData: it changes by the day and belongs to no freshness line,
// and until recording has begun there is nothing to show - an empty list,
// which is also what a failed fetch gives. `loading` is for skeletons.
let request: Promise<RiskHistoryDay[]> | null = null;
let loaded: RiskHistoryDay[] | null = null;

const load = (): Promise<RiskHistoryDay[]> =>
  (request ??= fetch("/api/risk-history")
    .then((response) => (response.ok ? response.json() : null))
    .then((body: RiskHistoryResponse | null) =>
      Array.isArray(body?.days) ? body.days : []
    )
    .catch(() => [] as RiskHistoryDay[])
    .then((days) => (loaded = days)));

export const useRiskHistory = (): {
  days: RiskHistoryDay[];
  loading: boolean;
} => {
  const [days, setDays] = useState<RiskHistoryDay[] | null>(loaded);

  useEffect(() => {
    if (loaded) return;
    let cancelled = false;
    load().then((result) => {
      if (!cancelled) setDays(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return { days: days ?? [], loading: days === null };
};
