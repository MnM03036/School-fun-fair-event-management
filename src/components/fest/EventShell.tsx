"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Archive,
  Camera,
  Home,
  Images,
  Music2,
  Radio,
  Trophy,
} from "lucide-react";
import type { PublicEventState } from "@/lib/types";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/utils";

interface EventShellProps {
  initialEvent: PublicEventState;
  children: React.ReactNode;
}

export function EventShell({ initialEvent, children }: EventShellProps) {
  const pathname = usePathname();
  const [event, setEvent] = useState<PublicEventState>(initialEvent);

  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/events/${initialEvent.slug}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = (await res.json()) as { event?: PublicEventState };
          if (data.event) setEvent(data.event);
        }
      } catch {
        // Ignore transient network errors during polling
      }
    }, 6000);
    return () => clearInterval(interval);
  }, [initialEvent.slug]);

  const base = `/e/${event.slug}`;
  const navItems = [
    { href: base, label: "Home", icon: Home, exact: true },
    { href: `${base}/songs`, label: "Songs", icon: Music2 },
    { href: `${base}/selfie`, label: "Selfie", icon: Camera },
    { href: `${base}/gallery`, label: "Gallery", icon: Images },
    { href: `${base}/leaderboard`, label: "Ranks", icon: Trophy },
  ];

  return (
    <div className="min-h-screen pb-28 md:pb-14">
      {/* Top Floating Carnival Marigold Pill Header */}
      <header className="sticky top-0 z-30 px-4 pt-3 sm:pt-4">
        <div className="mx-auto max-w-5xl">
          <div className="flex items-center justify-between gap-3 rounded-full border border-[#3b1d7a]/20 bg-[#ffc72c] px-3 py-2 shadow-[0_4px_20px_rgba(37,16,82,0.08)] sm:px-5">
            <Link href={base} className="flex min-w-0 items-center gap-2.5 pl-1">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#3b1d7a] font-[family-name:var(--font-display)] text-xs font-extrabold tracking-tight text-[#ffc72c]">
                FF
              </span>
              <div className="min-w-0">
                <div className="truncate font-[family-name:var(--font-display)] text-sm font-extrabold tracking-tight text-[#251052] sm:text-base">
                  {event.name}
                </div>
                <div className="hidden truncate text-[11px] font-medium text-[#3b1d7a]/80 sm:block">
                  {event.college_name}
                </div>
              </div>
            </Link>

            {/* Desktop Pill Navigation inside Marigold Bar */}
            <nav className="hidden items-center gap-1 md:flex">
              {navItems.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "rounded-full px-4 py-1.5 text-xs font-bold tracking-tight transition-all duration-150",
                      active
                        ? "bg-[#3b1d7a] text-[#fffdf9] shadow-sm"
                        : "text-[#251052]/80 hover:bg-[#3b1d7a]/10 hover:text-[#251052]"
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="flex shrink-0 items-center gap-2">
              {event.status === "live" && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ee4d48] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow-sm">
                  <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                  Live
                </span>
              )}
              {event.status === "draft" && <Badge tone="warning">Preview</Badge>}
              {event.status === "archived" && (
                <Badge tone="neutral">
                  <Archive className="h-3 w-3" />
                  Archived
                </Badge>
              )}
            </div>
          </div>

          {/* Live Now Playing Strip */}
          {event.currently_playing && (
            <div className="mx-auto mt-2 flex max-w-3xl items-center justify-between gap-3 rounded-full border border-[#3b1d7a]/20 bg-[#251052] px-4 py-1.5 text-xs text-[#fffdf9] shadow-sm">
              <div className="flex min-w-0 items-center gap-2">
                <Radio className="h-3.5 w-3.5 shrink-0 text-[#ffc72c] animate-pulse" />
                <span className="shrink-0 font-bold uppercase tracking-wider text-[#ffc72c]">
                  Now Playing
                </span>
                <span className="truncate font-semibold">
                  {event.currently_playing.song_title}
                  {event.currently_playing.artist
                    ? ` — ${event.currently_playing.artist}`
                    : ""}
                </span>
              </div>
              <span className="hidden shrink-0 text-[11px] text-[#fffdf9]/70 sm:inline">
                by {event.currently_playing.requester_name}
              </span>
            </div>
          )}
        </div>
      </header>

      {event.status === "archived" && (
        <div className="mx-auto mt-4 max-w-5xl px-4">
          <div className="rounded-2xl border border-[#3b1d7a]/15 bg-[#fffdf9] px-4 py-3 text-sm text-[#554472]">
            This event is archived and in read-only mode. The gallery,
            leaderboard, and finalized winners remain available to browse.
          </div>
        </div>
      )}

      <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">{children}</main>

      <footer className="mx-auto mt-10 max-w-5xl border-t border-[#3b1d7a]/10 px-4 pt-6 text-center text-xs text-[#6b5e7b]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>
            {event.name} • {event.college_name}
          </span>
          <div className="flex items-center gap-4 font-semibold">
            <Link href={`${base}/dj`} className="hover:text-[#3b1d7a]">
              DJ Console
            </Link>
            <span className="text-[#3b1d7a]/25">•</span>
            <Link href={`${base}/admin`} className="hover:text-[#3b1d7a]">
              Staff Admin
            </Link>
          </div>
        </div>
      </footer>

      {/* Mobile Floating Bottom Pill Bar */}
      <nav className="fixed bottom-3 left-3 right-3 z-40 rounded-full border border-[#3b1d7a]/20 bg-[#fffdf9]/95 px-2 py-1.5 shadow-[0_8px_30px_rgba(37,16,82,0.14)] backdrop-blur md:hidden">
        <div className="grid grid-cols-5">
          {navItems.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[10px] font-bold transition-colors",
                  active
                    ? "bg-[#3b1d7a] text-[#ffc72c]"
                    : "text-[#554472] hover:text-[#251052]"
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
