"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Camera,
  Heart,
  Images,
  Music2,
  Sparkles,
} from "lucide-react";
import type { PublicEventState, WinnerEntry } from "@/lib/types";
import { Badge, Card } from "@/components/ui";
import { StudentGateCard } from "./StudentGateCard";

interface HomeHubProps {
  event: PublicEventState;
  winners: WinnerEntry[];
}

export function HomeHub({ event, winners }: HomeHubProps) {
  const base = `/e/${event.slug}`;

  const options = [
    {
      title: "Request a Song",
      description: `Dedicate a track to the DJ booth (${event.song_coupon_cost} coupon per song).`,
      href: `${base}/songs`,
      icon: Music2,
      open: event.activities.songOpen,
      accent: "from-indigo-500 to-blue-600",
      badgeText: event.activities.songOpen ? "Open" : "Closed",
    },
    {
      title: event.contest_title || "Selfie Contest",
      description: `Take one live selfie after desk approval (${event.selfie_coupon_cost} coupons).`,
      href: `${base}/selfie`,
      icon: Camera,
      open: event.activities.selfieOpen,
      accent: "from-fuchsia-500 to-rose-600",
      badgeText: event.activities.selfieOpen ? "Open" : "Closed",
    },
    {
      title: "Vote for Contestants",
      description:
        "Students, teachers, and visitors: verify your phone via OTP to cast 1 vote.",
      href: `${base}/gallery?vote=1`,
      icon: Heart,
      open: event.activities.votingOpen,
      accent: "from-amber-500 to-orange-600",
      badgeText: event.activities.votingOpen ? "Voting Open" : "Voting Closed",
    },
    {
      title: "Photo Gallery & Ranks",
      description:
        "Browse all published fest selfies and check the live leaderboard.",
      href: `${base}/gallery`,
      icon: Images,
      open: true,
      accent: "from-emerald-500 to-teal-600",
      badgeText: "Public",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-700 via-violet-700 to-fuchsia-700 p-6 text-white shadow-md">
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">
            <Sparkles className="h-3.5 w-3.5" />
            {event.college_name}
          </div>
          <h2 className="mt-3 font-[family-name:var(--font-display)] text-2xl font-bold tracking-tight sm:text-3xl">
            Welcome to {event.name}!
          </h2>
          <p className="mt-2 text-sm text-indigo-100 sm:text-base">
            Request songs for the DJ, enter the {event.contest_title}, and vote
            for your favorite moments right from your phone.
          </p>
        </div>
      </section>

      {/* Four primary options */}
      <section className="grid gap-4 sm:grid-cols-2">
        {options.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.title} href={item.href} className="group block">
              <Card className="h-full p-5 transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md">
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${item.accent} text-white shadow-sm`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  <Badge tone={item.open ? "success" : "neutral"}>
                    {item.badgeText}
                  </Badge>
                </div>
                <h3 className="mt-4 flex items-center justify-between font-[family-name:var(--font-display)] text-lg font-bold text-slate-900">
                  {item.title}
                  <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-indigo-600" />
                </h3>
                <p className="mt-1 text-sm text-slate-600">{item.description}</p>
              </Card>
            </Link>
          );
        })}
      </section>

      {/* Finalized Winners showcase if available */}
      {winners.length > 0 && (
        <section>
          <Card className="border-amber-200 bg-gradient-to-br from-amber-50/80 to-white p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-amber-600" />
                <h3 className="font-[family-name:var(--font-display)] text-lg font-bold text-slate-900">
                  Official Top {winners.length} Winners
                </h3>
              </div>
              <Link
                href={`${base}/leaderboard`}
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                Full Results →
              </Link>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {winners.map((w) => (
                <div
                  key={w.selfie_id}
                  className="flex items-center gap-3 rounded-2xl border border-amber-200/80 bg-white p-3"
                >
                  {w.image_url ? (
                    <img
                      src={w.image_url}
                      alt={w.contestant_name}
                      className="h-14 w-14 shrink-0 rounded-xl object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-amber-100 font-bold text-amber-800">
                      #{w.place}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-amber-700">
                      Place #{w.place} • {w.vote_count_snapshot} votes
                    </div>
                    <div className="truncate font-semibold text-slate-900">
                      {w.contestant_name}
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      {w.class_name}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </section>
      )}

      {/* Student Verification Pass / Registration */}
      <StudentGateCard
        eventSlug={event.slug}
        defaultCollegeName={event.college_name}
        eventStatus={event.status}
      />
    </div>
  );
}
