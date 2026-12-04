"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Disc3,
  ExternalLink,
  LogOut,
  Play,
  Radio,
  Search,
  SkipForward,
  XCircle,
} from "lucide-react";
import type { SongRequestWithStudent } from "@/lib/data";
import { Badge, Button, Card, Input } from "@/components/ui";
import { StaffLoginCard } from "./StaffLoginCard";

interface DjDashboardClientProps {
  eventId: string;
  eventSlug: string;
  isMockMode: boolean;
}

interface DjQueuePayload {
  event: {
    id: string;
    name: string;
    slug: string;
    status: string;
  };
  currentlyPlaying: SongRequestWithStudent | null;
  queue: SongRequestWithStudent[];
  history: SongRequestWithStudent[];
}

export function DjDashboardClient({
  eventId,
  eventSlug,
  isMockMode,
}: DjDashboardClientProps) {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [data, setData] = useState<DjQueuePayload | null>(null);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const showNotice = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const loadQueue = useCallback(async () => {
    const res = await fetch(
      `/api/dj/queue?eventId=${encodeURIComponent(eventId)}`,
      { cache: "no-store" }
    );
    if (res.status === 401 || res.status === 403) {
      setAuthenticated(false);
      setAuthChecked(true);
      return;
    }
    if (res.ok) {
      const payload = (await res.json()) as DjQueuePayload;
      setData(payload);
      setAuthenticated(true);
      setAuthChecked(true);
    } else {
      setAuthChecked(true);
    }
  }, [eventId]);

  useEffect(() => {
    void loadQueue();
    const interval = setInterval(() => {
      if (authenticated && !busy) void loadQueue();
    }, 4000);
    return () => clearInterval(interval);
  }, [loadQueue, authenticated, busy]);

  async function djAction(url: string, body?: object, successMsg?: string) {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showNotice("err", json.error || "DJ action failed");
      } else {
        if (successMsg) showNotice("ok", successMsg);
        await loadQueue();
      }
    } finally {
      setBusy(false);
    }
  }

  async function moveQueueItem(index: number, direction: -1 | 1) {
    if (!data) return;
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= data.queue.length) return;
    const reordered = [...data.queue];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(nextIndex, 0, moved);

    // Optimistic update + authoritative RPC
    setData({ ...data, queue: reordered });
    await djAction(
      "/api/dj/queue/reorder",
      {
        eventId,
        orderedSongRequestIds: reordered.map((s) => s.id),
      },
      "Queue order saved."
    );
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-carnival-grid p-6">
        <div className="mx-auto max-w-4xl">
          <Card className="p-8 text-center text-sm text-[#554472]">
            Loading DJ Console...
          </Card>
        </div>
      </div>
    );
  }

  if (!authenticated || !data) {
    return (
      <StaffLoginCard
        title="DJ Console Sign In"
        subtitle="Manage the live approved song queue, reorder tracks, and update playback status."
        isMockMode={isMockMode}
        onSuccess={() => void loadQueue()}
      />
    );
  }

  const term = search.trim().toLowerCase();
  const filteredQueue = data.queue.filter((s) => {
    if (!term) return true;
    return (
      s.song_title.toLowerCase().includes(term) ||
      (s.artist ?? "").toLowerCase().includes(term) ||
      s.student_name.toLowerCase().includes(term) ||
      s.student_class.toLowerCase().includes(term) ||
      s.id.toLowerCase().includes(term)
    );
  });

  return (
    <div className="min-h-screen bg-[#160a30] pb-16 text-[#fffdf9]">
      <header className="sticky top-0 z-30 border-b border-[#ffc72c]/20 bg-[#211145]/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#ffc72c]/30 bg-[#3b1d7a] text-[#ffc72c]">
              <Disc3 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-[family-name:var(--font-display)] text-lg font-extrabold tracking-tight text-[#fffdf9]">
                {data.event.name} — DJ Booth
              </h1>
              <p className="text-xs text-[#a695c7]">
                {data.queue.length} track{data.queue.length === 1 ? "" : "s"} in
                approved queue
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/e/${eventSlug}/admin`}
              className="rounded-full border border-[#ffc72c]/25 bg-[#160a30]/60 px-3.5 py-2 text-xs font-semibold text-[#fffdf9] transition-colors hover:border-[#ffc72c]/60 hover:bg-[#3b1d7a]/60"
            >
              Admin
            </Link>
            <Link
              href={`/e/${eventSlug}`}
              className="inline-flex items-center gap-1 rounded-full border border-[#ffc72c]/25 bg-[#160a30]/60 px-3.5 py-2 text-xs font-semibold text-[#fffdf9] transition-colors hover:border-[#ffc72c]/60 hover:bg-[#3b1d7a]/60"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Public
            </Link>
            <Button
              variant="ghost"
              size="sm"
              className="text-[#d8ccee] hover:bg-[#3b1d7a]/60 hover:text-[#fffdf9]"
              onClick={async () => {
                await fetch("/api/auth/admin/logout", { method: "POST" });
                setAuthenticated(false);
                setData(null);
              }}
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        {toast && (
          <div
            className={`rounded-2xl border px-4 py-3 text-sm font-medium ${
              toast.type === "ok"
                ? "border-[#2f7d44]/50 bg-[#2f7d44]/20 text-[#d8f3df]"
                : "border-[#ee4d48]/50 bg-[#ee4d48]/20 text-[#ffd7d6]"
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* Currently Playing Deck */}
        <section className="rounded-3xl border border-[#ffc72c]/50 bg-gradient-to-br from-[#2b155c] via-[#211145] to-[#160a30] p-6 shadow-lg">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#ffc72c]">
            <Radio className="h-4 w-4 animate-pulse" />
            On Air / Currently Playing
          </div>

          {data.currentlyPlaying ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-2xl font-extrabold text-[#fffdf9]">
                  {data.currentlyPlaying.song_title}
                </h2>
                <p className="mt-1 text-sm text-[#e6dcf7]">
                  {data.currentlyPlaying.artist || "Unknown Artist"} • Requested
                  by {data.currentlyPlaying.student_name} (
                  {data.currentlyPlaying.student_class})
                </p>
                {data.currentlyPlaying.dedication && (
                  <p className="mt-2 rounded-xl border border-[#ffc72c]/20 bg-[#160a30]/50 px-3 py-1.5 text-xs italic text-[#fff4d1]">
                    Dedication: &ldquo;{data.currentlyPlaying.dedication}&rdquo;
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="success"
                  disabled={busy}
                  onClick={() =>
                    djAction(
                      `/api/dj/song-requests/${data.currentlyPlaying!.id}/played`,
                      undefined,
                      "Marked as played!"
                    )
                  }
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Mark Played
                </Button>
                <Button
                  variant="outline"
                  className="border-[#ffc72c]/30 bg-[#3b1d7a]/60 text-[#fffdf9] hover:border-[#ffc72c]/60 hover:bg-[#3b1d7a]"
                  disabled={busy}
                  onClick={() => {
                    const reason =
                      window.prompt("Optional skip reason:") ?? undefined;
                    void djAction(
                      `/api/dj/song-requests/${data.currentlyPlaying!.id}/skip`,
                      { reason },
                      "Track skipped."
                    );
                  }}
                >
                  <SkipForward className="h-4 w-4" />
                  Skip
                </Button>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-sm text-[#a695c7]">
              No track currently playing. Click <strong>Start Playing</strong> on
              a song in the queue below.
            </p>
          )}
        </section>

        {/* Approved Queue */}
        <section className="rounded-3xl border border-[#ffc72c]/20 bg-[#211145] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-[family-name:var(--font-display)] text-lg font-bold text-[#fffdf9]">
              Approved Up Next ({data.queue.length})
            </h3>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-3 h-4 w-4 text-[#a695c7]" />
              <Input
                placeholder="Search title, artist, requester..."
                className="h-10 border-[#ffc72c]/25 bg-[#160a30] pl-9 text-[#fffdf9] placeholder:text-[#a695c7] focus:border-[#ffc72c] focus:ring-[#ffc72c]/30"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="mt-4 divide-y divide-[#ffc72c]/15">
            {filteredQueue.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#a695c7]">
                The approved queue is empty.
              </p>
            ) : (
              filteredQueue.map((song) => {
                const realIdx = data.queue.findIndex((q) => q.id === song.id);
                return (
                  <div
                    key={song.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                  >
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#3b1d7a] text-xs font-bold text-[#ffc72c]">
                        #{realIdx + 1}
                      </span>
                      <div>
                        <div className="font-bold text-[#fffdf9]">
                          {song.song_title}
                          {song.artist && (
                            <span className="font-normal text-[#a695c7]">
                              {" "}
                              — {song.artist}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#a695c7]">
                          {song.student_name} ({song.student_class}) • ID{" "}
                          {song.id.slice(0, 8)}
                        </p>
                        {song.dedication && (
                          <p className="mt-0.5 text-xs italic text-[#ffc72c]/90">
                            &ldquo;{song.dedication}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {!term && (
                        <>
                          <button
                            type="button"
                            disabled={realIdx === 0 || busy}
                            onClick={() => moveQueueItem(realIdx, -1)}
                            className="rounded-lg border border-[#ffc72c]/25 bg-[#160a30]/50 p-2 text-[#e6dcf7] transition-colors hover:border-[#ffc72c]/60 hover:bg-[#3b1d7a] disabled:opacity-30 cursor-pointer"
                            title="Move Up"
                          >
                            <ArrowUp className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={realIdx === data.queue.length - 1 || busy}
                            onClick={() => moveQueueItem(realIdx, 1)}
                            className="rounded-lg border border-[#ffc72c]/25 bg-[#160a30]/50 p-2 text-[#e6dcf7] transition-colors hover:border-[#ffc72c]/60 hover:bg-[#3b1d7a] disabled:opacity-30 cursor-pointer"
                            title="Move Down"
                          >
                            <ArrowDown className="h-4 w-4" />
                          </button>
                        </>
                      )}

                      <Button
                        size="sm"
                        variant="accent"
                        disabled={Boolean(data.currentlyPlaying) || busy}
                        onClick={() =>
                          djAction(
                            `/api/dj/song-requests/${song.id}/playing`,
                            undefined,
                            `Now playing: ${song.song_title}`
                          )
                        }
                      >
                        <Play className="h-3.5 w-3.5" />
                        Play
                      </Button>

                      <Button
                        size="sm"
                        variant="outline"
                        className="border-[#ffc72c]/25 bg-[#160a30]/60 text-[#fffdf9] hover:border-[#ffc72c]/60 hover:bg-[#3b1d7a]"
                        disabled={busy}
                        onClick={() =>
                          djAction(
                            `/api/dj/song-requests/${song.id}/skip`,
                            {},
                            "Song skipped."
                          )
                        }
                      >
                        Skip
                      </Button>

                      <Button
                        size="sm"
                        variant="danger"
                        disabled={busy}
                        onClick={() => {
                          const reason = window.prompt(
                            "Reason for rejecting unsuitable song:"
                          );
                          if (!reason?.trim()) return;
                          void djAction(
                            `/api/admin/song-requests/${song.id}/reject`,
                            { reason },
                            "Song rejected."
                          );
                        }}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Recent History */}
        <section className="rounded-3xl border border-[#ffc72c]/20 bg-[#211145] p-5">
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold text-[#fffdf9]">
            Recent Played / Skipped / Rejected
          </h3>
          <div className="mt-3 divide-y divide-[#ffc72c]/15 text-xs">
            {data.history.length === 0 ? (
              <p className="py-4 text-[#a695c7]">No history yet.</p>
            ) : (
              data.history.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 py-2.5"
                >
                  <div>
                    <span className="font-semibold text-[#fffdf9]">
                      {item.song_title}
                    </span>{" "}
                    <span className="text-[#a695c7]">
                      ({item.student_name})
                    </span>
                  </div>
                  <Badge
                    tone={
                      item.playback_status === "played"
                        ? "success"
                        : item.approval_status === "rejected"
                        ? "danger"
                        : "warning"
                    }
                  >
                    {item.approval_status === "rejected"
                      ? "rejected"
                      : item.playback_status}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
