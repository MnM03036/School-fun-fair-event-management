"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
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
import { CarnivalHeroArt } from "./CarnivalArt";

interface HomeHubProps {
  event: PublicEventState;
  winners: WinnerEntry[];
}

export function HomeHub({ event, winners }: HomeHubProps) {
  const base = `/e/${event.slug}`;

  const options = [
    {
      index: "01",
      tag: "DJ BOOTH",
      title: "Request a Song",
      description: `Send your track and dedication straight to the live DJ console (${event.song_coupon_cost} coupon per song).`,
      href: `${base}/songs`,
      icon: Music2,
      open: event.activities.songOpen,
      badgeText: event.activities.songOpen ? "Open Now" : "Closed",
      accentBar: "bg-[#3b1d7a]",
      iconWrap: "bg-[#eee7fb] text-[#3b1d7a]",
    },
    {
      index: "02",
      tag: "SELFIE STAGE",
      title: event.contest_title || "Selfie Contest",
      description: `Unlock your live camera after desk coupon check (${event.selfie_coupon_cost} coupons) and enter the gallery.`,
      href: `${base}/selfie`,
      icon: Camera,
      open: event.activities.selfieOpen,
      badgeText: event.activities.selfieOpen ? "Open Now" : "Closed",
      accentBar: "bg-[#ee4d48]",
      iconWrap: "bg-[#fde8e8] text-[#ee4d48]",
    },
    {
      index: "03",
      tag: "LIVE VOTING",
      title: "Vote for Contestants",
      description:
        "Students, teachers, and visitors: verify your phone via OTP to cast your 1 official vote.",
      href: `${base}/gallery?vote=1`,
      icon: Heart,
      open: event.activities.votingOpen,
      badgeText: event.activities.votingOpen ? "Voting Open" : "Voting Closed",
      accentBar: "bg-[#ffc72c]",
      iconWrap: "bg-[#fff4d1] text-[#6d4800]",
    },
    {
      index: "04",
      tag: "PUBLIC GALLERY",
      title: "Photo Gallery & Ranks",
      description:
        "Browse every published campus selfie and follow the live top-5 contest leaderboard.",
      href: `${base}/gallery`,
      icon: Images,
      open: true,
      badgeText: "Public",
      accentBar: "bg-[#2f7d44]",
      iconWrap: "bg-[#e7f5ea] text-[#205e32]",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Editorial Carnival Hero framed with diagonal stripe trim */}
      <section className="carnival-stripe-border rounded-[2rem] p-[5px] shadow-[0_14px_40px_rgba(37,16,82,0.08)]">
        <div className="relative overflow-hidden rounded-[1.7rem] bg-[#fffdf9] p-6 sm:p-10">
          <div className="grid items-center gap-8 md:grid-cols-[1.15fr_0.85fr]">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-[#ee4d48] px-3.5 py-1 text-xs font-bold tracking-wide text-white shadow-sm">
                <Sparkles className="h-3.5 w-3.5" />
                {event.college_name}
              </div>

              <h2 className="mt-5 font-[family-name:var(--font-display)] text-4xl font-extrabold uppercase leading-[0.95] tracking-tight text-[#3b1d7a] sm:text-5xl">
                {event.name}
                <span className="block text-outline-plum mt-1">
                  CAMPUS FEST
                </span>
              </h2>

              <p className="mt-4 max-w-md text-sm leading-relaxed text-[#554472] sm:text-base">
                Queue tracks for the DJ booth, step into the {event.contest_title},
                and cast your verified vote — all straight from your phone.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  href={`${base}/songs`}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-[#ffc72c] px-5 text-sm font-bold text-[#251052] border border-[#3b1d7a] shadow-[0_2px_0_0_#3b1d7a] transition-transform hover:-translate-y-0.5"
                >
                  <Music2 className="h-4 w-4" />
                  Request a Song
                </Link>
                <Link
                  href={`${base}/gallery`}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-[#3b1d7a]/25 bg-[#f6efe5]/70 px-5 text-sm font-bold text-[#3b1d7a] transition-colors hover:border-[#3b1d7a] hover:bg-[#f6efe5]"
                >
                  Explore Gallery
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="flex justify-center">
              <CarnivalHeroArt className="w-full max-w-[300px] sm:max-w-[330px]" />
            </div>
          </div>
        </div>
      </section>

      {/* Framer-inspired Numbered Workflow Grid */}
      <section className="space-y-3">
        <div className="flex items-end justify-between px-1">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#6b5e7b]">
              FEST WORKFLOWS
            </p>
            <h3 className="font-[family-name:var(--font-display)] text-xl font-extrabold tracking-tight text-[#251052] sm:text-2xl">
              Choose what you want to do
            </h3>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {options.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.title} href={item.href} className="group block">
                <Card className="relative h-full overflow-hidden p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#3b1d7a]/45 hover:shadow-[0_12px_30px_rgba(37,16,82,0.08)]">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="font-[family-name:var(--font-display)] text-xs font-extrabold text-[#3b1d7a]/45">
                        {item.index}
                      </span>
                      <span className="h-3 w-px bg-[#3b1d7a]/15" />
                      <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#6b5e7b]">
                        {item.tag}
                      </span>
                    </div>
                    <Badge tone={item.open ? "success" : "neutral"}>
                      {item.badgeText}
                    </Badge>
                  </div>

                  <div className="mt-5 flex items-start justify-between gap-4">
                    <div>
                      <h4 className="font-[family-name:var(--font-display)] text-lg font-extrabold tracking-tight text-[#251052] group-hover:text-[#3b1d7a]">
                        {item.title}
                      </h4>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#554472]">
                        {item.description}
                      </p>
                    </div>
                    <div
                      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#3b1d7a]/10 transition-transform duration-200 group-hover:scale-105 ${item.iconWrap}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                  </div>

                  <div className="mt-5 flex items-center gap-1.5 text-xs font-bold text-[#3b1d7a]">
                    <span>Open workflow</span>
                    <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Finalized Winners showcase if available */}
      {winners.length > 0 && (
        <section>
          <Card className="border-[#3b1d7a]/20 bg-[#fff4d1]/45 p-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#ffc72c] text-[#251052] border border-[#3b1d7a]/25">
                  <Award className="h-4 w-4" />
                </span>
                <h3 className="font-[family-name:var(--font-display)] text-lg font-extrabold text-[#251052]">
                  Official Top {winners.length} Winners
                </h3>
              </div>
              <Link
                href={`${base}/leaderboard`}
                className="text-xs font-bold text-[#3b1d7a] hover:underline"
              >
                Full Results →
              </Link>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {winners.map((w) => (
                <div
                  key={w.selfie_id}
                  className="flex items-center gap-3 rounded-2xl border border-[#3b1d7a]/15 bg-[#fffdf9] p-3"
                >
                  {w.image_url ? (
                    <img
                      src={w.image_url}
                      alt={w.contestant_name}
                      className="h-14 w-14 shrink-0 rounded-xl object-cover border border-[#3b1d7a]/10"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#ffc72c] font-bold text-[#251052]">
                      #{w.place}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#ee4d48]">
                      Place #{w.place} • {w.vote_count_snapshot} votes
                    </div>
                    <div className="truncate font-bold text-[#251052]">
                      {w.contestant_name}
                    </div>
                    <div className="truncate text-xs text-[#6b5e7b]">
                      {w.class_name}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </section>
      )}

      {/* Student Pass / Registration */}
      <StudentGateCard
        eventSlug={event.slug}
        defaultCollegeName={event.college_name}
        eventStatus={event.status}
      />
    </div>
  );
}
