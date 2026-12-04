"use client";

import React, { useEffect, useState } from "react";
import { Award, Medal, Trophy } from "lucide-react";
import type { LeaderboardEntry, PublicEventState, WinnerEntry } from "@/lib/types";
import { Badge, Card } from "@/components/ui";
import { formatTimeIST } from "@/lib/utils";

interface LeaderboardClientProps {
  event: PublicEventState;
  initialLeaderboard: LeaderboardEntry[];
  initialWinners: WinnerEntry[];
}

export function LeaderboardClient({
  event,
  initialLeaderboard,
  initialWinners,
}: LeaderboardClientProps) {
  const [leaderboard, setLeaderboard] =
    useState<LeaderboardEntry[]>(initialLeaderboard);
  const [winners, setWinners] = useState<WinnerEntry[]>(initialWinners);

  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/events/${event.slug}/leaderboard`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          setLeaderboard(data.leaderboard ?? []);
          setWinners(data.winners ?? []);
        }
      } catch {
        // Ignore transient polling error
      }
    }, 6000);
    return () => clearInterval(interval);
  }, [event.slug]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-extrabold tracking-tight text-[#251052]">
            Contest Leaderboard
          </h2>
          <p className="text-sm text-[#554472]">
            Top 5 contestants win! Ties are broken by earlier selfie submission.
          </p>
        </div>
        <Badge tone={winners.length > 0 ? "success" : "indigo"}>
          {winners.length > 0 ? "Results Finalized" : "Live Tally"}
        </Badge>
      </div>

      {winners.length > 0 && (
        <Card className="border-[#3b1d7a]/20 bg-[#fff4d1]/45 p-5">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-[#3b1d7a]" />
            <h3 className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight text-[#251052]">
              Finalized Top {winners.length} Winners
            </h3>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {winners.map((w) => (
              <div
                key={w.selfie_id}
                className="flex items-center gap-3 rounded-2xl border border-[#3b1d7a]/15 bg-[#fffdf9] p-3.5"
              >
                {w.image_url ? (
                  <img
                    src={w.image_url}
                    alt={w.contestant_name}
                    className="h-16 w-16 shrink-0 rounded-xl border border-[#3b1d7a]/15 object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-[#ffc72c] font-bold text-[#251052]">
                    #{w.place}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#ee4d48]">
                    <Medal className="h-3.5 w-3.5" />
                    Place #{w.place}
                  </div>
                  <div className="truncate font-bold text-[#251052]">
                    {w.contestant_name}
                  </div>
                  <div className="truncate text-xs text-[#6b5e7b]">
                    {w.class_name}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-extrabold tabular-nums text-[#3b1d7a]">
                    {w.vote_count_snapshot}
                  </div>
                  <div className="text-[11px] text-[#6b5e7b]">votes</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        {leaderboard.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#6b5e7b]">
            No published selfies on the leaderboard yet.
          </div>
        ) : (
          <div className="divide-y divide-[#3b1d7a]/10">
            {leaderboard.map((entry) => (
              <div
                key={entry.selfie_id}
                className="flex items-center gap-3.5 px-4 py-3.5 sm:px-5"
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold ${
                    entry.rank_position === 1
                      ? "bg-[#ffc72c] text-[#251052]"
                      : entry.rank_position === 2
                      ? "bg-[#eee7fb] text-[#3b1d7a]"
                      : entry.rank_position === 3
                      ? "bg-[#fde8e8] text-[#ee4d48]"
                      : entry.rank_position <= 5
                      ? "bg-[#f6efe5] text-[#3b1d7a]"
                      : "bg-[#f6efe5]/70 text-[#6b5e7b]"
                  }`}
                >
                  {entry.rank_position <= 3 ? (
                    <Trophy className="h-4 w-4" />
                  ) : (
                    `#${entry.rank_position}`
                  )}
                </div>

                {entry.image_url && (
                  <img
                    src={entry.image_url}
                    alt={entry.contestant_name}
                    className="h-12 w-12 shrink-0 rounded-xl border border-[#3b1d7a]/15 object-cover"
                  />
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-bold text-[#251052]">
                      {entry.contestant_name}
                    </span>
                    {entry.rank_position <= 5 && (
                      <Badge tone="indigo" className="hidden sm:inline-flex">
                        Top 5
                      </Badge>
                    )}
                  </div>
                  <p className="truncate text-xs text-[#6b5e7b]">
                    {entry.class_name} • Submitted{" "}
                    {formatTimeIST(entry.submitted_at, event.timezone)}
                  </p>
                </div>

                <div className="shrink-0 text-right">
                  <div className="text-lg font-extrabold tabular-nums text-[#251052]">
                    {entry.vote_count}
                  </div>
                  <div className="text-[11px] font-medium text-[#6b5e7b]">
                    vote{entry.vote_count === 1 ? "" : "s"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
