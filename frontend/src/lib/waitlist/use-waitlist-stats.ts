"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useBackgroundAwareInterval } from "@/hooks/use-background-aware-interval";
import {
  betaFetchLeaderboard,
  betaFetchStats,
  type BetaLeaderboardEntry,
  type BetaStats,
} from "@/lib/beta-api";

export function useWaitlistStats() {
  const [stats, setStats] = useState<BetaStats | null>(null);
  const [leaderboard, setLeaderboard] = useState<BetaLeaderboardEntry[]>([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const generation = useRef(0);
  const load = useCallback(async () => {
    const request = ++generation.current;
    await Promise.all([
      betaFetchStats()
        .then((value) => {
          if (generation.current === request) {
            setStats(value);
            setError(false);
          }
        })
        .catch(() => {
          if (generation.current === request) {
            setStats(null);
            setError(true);
          }
        })
        .finally(() => {
          if (generation.current === request) setLoading(false);
        }),
      betaFetchLeaderboard(10)
        .then((rows) => {
          if (generation.current === request) setLeaderboard(rows);
        })
        .catch(() => {
          if (generation.current === request) setLeaderboard([]);
        }),
    ]);
  }, []);
  useEffect(() => {
    void load();
    return () => {
      generation.current++;
    };
  }, [load]);
  useBackgroundAwareInterval(() => void load(), 60000);
  return {
    stats,
    leaderboard,
    error,
    loading,
    spotsRemaining: stats?.spots_left ?? null,
    signupsToday: stats?.signups_today ?? null,
    cap: stats?.cap ?? 1000,
    total: stats?.total_signups ?? null,
    statsLive: stats !== null,
  };
}
