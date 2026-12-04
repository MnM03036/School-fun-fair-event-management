"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Camera,
  Home,
  Images,
  Music2,
  Radio,
  Trophy,
  Archive,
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
    <div className="min-h-screen bg-slate-50 pb-24 md:pb-12">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <Link href={base} className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-sm font-bold text-white shadow-sm">
                FF
              </span>
              <div className="min-w-0">
                <h1 className="truncate font-[family-name:var(--font-display)] text-base font-bold text-slate-900 sm:text-lg">
                  {event.name}
                </h1>
                <p className="truncate text-xs text-slate-500">
                  {event.college_name}
                </p>
              </div>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            {event.status === "live" && (
              <Badge tone="success">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live
              </Badge>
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

        {/* Desktop navigation */}
        <nav className="hidden border-t border-slate-100 bg-slate-50/70 md:block">
          <div className="mx-auto flex max-w-4xl items-center gap-1 px-4 py-1.5">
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
                    "inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors",
                    active
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-slate-600 hover:bg-white hover:text-slate-900"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
            <div className="ml-auto flex items-center gap-2 text-xs">
              <Link
                href={`${base}/dj`}
                className="rounded-lg px-2.5 py-1.5 font-medium text-slate-500 hover:bg-white hover:text-slate-900"
              >
                DJ Desk
              </Link>
              <Link
                href={`${base}/admin`}
                className="rounded-lg px-2.5 py-1.5 font-medium text-slate-500 hover:bg-white hover:text-slate-900"
              >
                Admin
              </Link>
            </div>
          </div>
        </nav>

        {/* Now Playing live bar */}
        {event.currently_playing && (
          <div className="border-t border-indigo-100 bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 px-4 py-2 text-white">
            <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 text-xs sm:text-sm">
              <div className="flex min-w-0 items-center gap-2">
                <Radio className="h-4 w-4 shrink-0 animate-pulse" />
                <span className="shrink-0 font-bold uppercase tracking-wider text-indigo-100">
                  Now Playing:
                </span>
                <span className="truncate font-semibold">
                  {event.currently_playing.song_title}
                  {event.currently_playing.artist
                    ? ` — ${event.currently_playing.artist}`
                    : ""}
                </span>
              </div>
              <span className="hidden shrink-0 text-xs text-indigo-100 sm:inline">
                Requested by {event.currently_playing.requester_name}
              </span>
            </div>
          </div>
        )}
      </header>

      {event.status === "archived" && (
        <div className="mx-auto mt-4 max-w-4xl px-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-100 px-4 py-3 text-sm text-slate-700">
            This event is archived and in read-only mode. The gallery,
            leaderboard, and winners remain available to view.
          </div>
        </div>
      )}

      <main className="mx-auto max-w-4xl px-4 py-5">{children}</main>

      <footer className="mx-auto mt-8 max-w-4xl px-4 text-center text-xs text-slate-400">
        <div className="flex items-center justify-center gap-4">
          <Link href={`${base}/admin`} className="hover:text-slate-600">
            Staff Admin
          </Link>
          <span>•</span>
          <Link href={`${base}/dj`} className="hover:text-slate-600">
            DJ Console
          </Link>
        </div>
      </footer>

      {/* Mobile bottom tab bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden">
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
                  "flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold transition-colors",
                  active ? "text-indigo-600" : "text-slate-500"
                )}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
