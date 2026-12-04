"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, Music2, Play, Send, Ticket, XCircle } from "lucide-react";
import type { PublicEventState } from "@/lib/types";
import type { StudentSongWithHistory } from "@/lib/data";
import { Badge, Button, Card, Input, Label, Textarea } from "@/components/ui";
import { formatTimeIST } from "@/lib/utils";
import { StudentGateCard, type StudentMePayload } from "./StudentGateCard";

interface SongsClientProps {
  event: PublicEventState;
}

function getStatusBadge(song: StudentSongWithHistory) {
  if (song.approval_status === "rejected") {
    return <Badge tone="danger">Rejected</Badge>;
  }
  if (song.playback_status === "currently_playing") {
    return <Badge tone="indigo">Currently Playing</Badge>;
  }
  if (song.playback_status === "played") {
    return <Badge tone="success">Played</Badge>;
  }
  if (song.playback_status === "skipped") {
    return <Badge tone="warning">Skipped</Badge>;
  }
  if (song.playback_status === "in_queue") {
    return <Badge tone="indigo">In Queue (#{song.queue_position})</Badge>;
  }
  if (song.approval_status === "approved") {
    return <Badge tone="success">Approved</Badge>;
  }
  return <Badge tone="warning">Submitted — Awaiting Coupon</Badge>;
}

function getTimelineSteps(song: StudentSongWithHistory) {
  if (song.approval_status === "rejected") {
    return [
      { label: "Submitted", done: true },
      { label: "Rejected", done: true, error: true },
    ];
  }
  const approved = song.approval_status === "approved";
  const inQueueOrBeyond =
    song.playback_status === "in_queue" ||
    song.playback_status === "currently_playing" ||
    song.playback_status === "played" ||
    song.playback_status === "skipped";
  const playingOrBeyond =
    song.playback_status === "currently_playing" ||
    song.playback_status === "played";
  const played = song.playback_status === "played";
  const skipped = song.playback_status === "skipped";

  const steps = [
    { label: "Submitted", done: true },
    { label: "Approved", done: approved },
    { label: "In queue", done: inQueueOrBeyond },
    { label: "Playing", done: playingOrBeyond },
    {
      label: skipped ? "Skipped" : "Played",
      done: played || skipped,
      warn: skipped,
    },
  ];
  return steps;
}

export function SongsClient({ event }: SongsClientProps) {
  const [me, setMe] = useState<StudentMePayload | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [songs, setSongs] = useState<StudentSongWithHistory[]>([]);
  const [songTitle, setSongTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [dedication, setDedication] = useState("");

  // Inline student registration fields (shown when not yet signed in)
  const [fullName, setFullName] = useState("");
  const [rollNumber, setRollNumber] = useState("");
  const [collegeName, setCollegeName] = useState(event.college_name);
  const [department, setDepartment] = useState("");
  const [className, setClassName] = useState("");
  const [phone, setPhone] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadSongs = useCallback(async () => {
    try {
      const res = await fetch("/api/student/song-requests", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as {
          songRequests?: StudentSongWithHistory[];
        };
        setSongs(data.songRequests ?? []);
      }
    } catch {
      // Ignore polling error
    }
  }, []);

  useEffect(() => {
    if (me?.signedIn) {
      void loadSongs();
      const interval = setInterval(() => {
        void loadSongs();
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [me?.signedIn, loadSongs]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      let currentMe = me;
      if (!currentMe) {
        const meRes = await fetch(
          `/api/student/me?slug=${encodeURIComponent(event.slug)}`,
          { cache: "no-store" }
        );
        if (meRes.ok) {
          currentMe = (await meRes.json()) as StudentMePayload;
          setMe(currentMe);
        }
      }

      const needsRegistration = !currentMe?.signedIn;
      if (needsRegistration) {
        if (
          !fullName.trim() ||
          !rollNumber.trim() ||
          !collegeName.trim() ||
          !department.trim() ||
          !className.trim() ||
          !phone.trim()
        ) {
          setError("Please fill in your student registration details below.");
          return;
        }

        const regRes = await fetch(
          `/api/events/${event.slug}/students/register`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              fullName,
              rollNumber,
              collegeName,
              department,
              className,
              phone,
            }),
          }
        );
        const regData = await regRes.json();
        if (!regRes.ok) {
          setError(regData.error || "Could not register student details");
          return;
        }
        setRefreshKey((k) => k + 1);
      }

      const res = await fetch("/api/student/song-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ songTitle, artist, dedication }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit song request");
      } else {
        setSongTitle("");
        setArtist("");
        setDedication("");
        setSuccess(
          `Request submitted! Take ${event.song_coupon_cost} physical coupon(s) to the desk to queue it — your ID will be checked there.`
        );
        await loadSongs();
      }
    } catch {
      setError("Network error submitting song request");
    } finally {
      setSubmitting(false);
    }
  }

  const isRejected =
    Boolean(me?.signedIn && me.student?.verification_status === "rejected");
  const showInlineRegister = me !== null && !me.signedIn && event.status === "live";
  const showTimeline = Boolean(me?.signedIn && !isRejected);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-extrabold tracking-tight text-[#251052]">
            Song Requests
          </h2>
          <p className="text-sm text-[#554472]">
            Submit a track for the DJ booth and track your request status live.
          </p>
        </div>
        <Badge tone="indigo">
          <Ticket className="h-3.5 w-3.5" />
          {event.song_coupon_cost} coupon{event.song_coupon_cost > 1 ? "s" : ""} per song
        </Badge>
      </div>

      <StudentGateCard
        eventSlug={event.slug}
        defaultCollegeName={event.college_name}
        eventStatus={event.status}
        onStatusLoaded={setMe}
        hideRegistrationWhenSignedOut
        refreshKey={refreshKey}
      />

      <Card className="p-5">
        <h3 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-bold tracking-tight text-[#251052]">
          <Music2 className="h-5 w-5 text-[#3b1d7a]" />
          Request a Song
        </h3>

        {isRejected ? (
          <div className="mt-3 rounded-2xl border border-[#ee4d48]/30 bg-[#fde8e8] px-4 py-3 text-sm text-[#a3221e]">
            Your student verification was rejected. Please check with the
            verification desk before submitting song requests.
          </div>
        ) : !event.activities.songOpen ? (
          <div className="mt-3 rounded-2xl border border-[#3b1d7a]/15 bg-[#f6efe5]/70 px-4 py-3 text-sm text-[#554472]">
            Song request submissions are currently closed by the organizers.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            {error && (
              <div className="rounded-2xl border border-[#ee4d48]/30 bg-[#fde8e8] px-3.5 py-2.5 text-sm text-[#a3221e]">
                {error}
              </div>
            )}
            {success && (
              <div className="rounded-2xl border border-[#2f7d44]/25 bg-[#e7f5ea] px-3.5 py-2.5 text-sm text-[#205e32]">
                {success}
              </div>
            )}

            <div>
              <Label htmlFor="songTitle">Song Name *</Label>
              <Input
                id="songTitle"
                required
                placeholder="Enter song name (e.g. Kesariya)"
                value={songTitle}
                onChange={(e) => setSongTitle(e.target.value)}
              />
            </div>

            <div>
              <Label htmlFor="artist">Artist (optional)</Label>
              <Input
                id="artist"
                placeholder="Artist name (optional)"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
              />
            </div>

            <div>
              <Label htmlFor="dedication">Dedication (optional)</Label>
              <Textarea
                id="dedication"
                rows={2}
                placeholder="Optional dedication or shoutout (e.g. For 12th Sci-A!)"
                value={dedication}
                onChange={(e) => setDedication(e.target.value)}
              />
            </div>

            {showInlineRegister && (
              <div className="space-y-3 rounded-2xl border border-[#3b1d7a]/15 bg-[#f6efe5]/70 p-3.5">
                <div>
                  <p className="text-xs font-bold text-[#251052]">
                    Your Details (One-time Registration)
                  </p>
                  <p className="text-xs text-[#6b5e7b]">
                    Registers you and submits your song in one click. Show your
                    college ID when paying coupons at the desk.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="songRegFullName">Full Name *</Label>
                    <Input
                      id="songRegFullName"
                      required
                      placeholder="e.g. Aarav Deshmukh"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </div>

                  <div>
                    <Label htmlFor="songRegRollNumber">Roll Number *</Label>
                    <Input
                      id="songRegRollNumber"
                      required
                      placeholder="e.g. HG-204"
                      value={rollNumber}
                      onChange={(e) => setRollNumber(e.target.value)}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <Label htmlFor="songRegCollegeName">College Name *</Label>
                    <Input
                      id="songRegCollegeName"
                      required
                      value={collegeName}
                      onChange={(e) => setCollegeName(e.target.value)}
                    />
                  </div>

                  <div>
                    <Label htmlFor="songRegDepartment">Department *</Label>
                    <Input
                      id="songRegDepartment"
                      required
                      placeholder="e.g. Science / Commerce / Arts"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                    />
                  </div>

                  <div>
                    <Label htmlFor="songRegClassName">Class *</Label>
                    <Input
                      id="songRegClassName"
                      required
                      placeholder="e.g. 12th Sci-A"
                      value={className}
                      onChange={(e) => setClassName(e.target.value)}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <Label htmlFor="songRegPhone">Mobile Number *</Label>
                    <Input
                      id="songRegPhone"
                      type="tel"
                      required
                      placeholder="10-digit or +91..."
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}

            <Button type="submit" className="w-full" disabled={submitting}>
              <Send className="h-4 w-4" />
              {submitting
                ? "Submitting..."
                : showInlineRegister
                ? `Register & Submit Song (${event.song_coupon_cost} Coupon${event.song_coupon_cost > 1 ? "s" : ""})`
                : `Submit Request (${event.song_coupon_cost} Coupon${event.song_coupon_cost > 1 ? "s" : ""})`}
            </Button>
          </form>
        )}
      </Card>

      {showTimeline && (
        <section className="space-y-3">
          <h3 className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight text-[#251052]">
            Your Song Requests ({songs.length})
          </h3>

            {songs.length === 0 ? (
              <Card className="p-6 text-center text-sm text-[#6b5e7b]">
                You haven&apos;t requested any songs yet.
              </Card>
            ) : (
              songs.map((song) => {
                const steps = getTimelineSteps(song);
                return (
                  <Card key={song.id} className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h4 className="font-[family-name:var(--font-display)] font-bold tracking-tight text-[#251052]">
                          {song.song_title}
                          {song.artist && (
                            <span className="font-normal text-[#6b5e7b]">
                              {" "}
                              — {song.artist}
                            </span>
                          )}
                        </h4>
                        {song.dedication && (
                          <p className="mt-0.5 text-xs italic text-[#554472]">
                            &ldquo;{song.dedication}&rdquo;
                          </p>
                        )}
                        <p className="mt-1 text-xs text-[#6b5e7b]">
                          Submitted {formatTimeIST(song.submitted_at, event.timezone)} •{" "}
                          {song.coupons_required_snapshot} coupon(s)
                        </p>
                      </div>
                      {getStatusBadge(song)}
                    </div>

                    {song.rejection_reason && (
                      <div className="mt-3 rounded-2xl border border-[#ee4d48]/30 bg-[#fde8e8] px-3 py-2 text-xs text-[#a3221e]">
                        Note: {song.rejection_reason}
                      </div>
                    )}

                    {/* Stepper timeline */}
                    <div className="mt-4 flex items-center gap-1 overflow-x-auto pb-1">
                      {steps.map((step, idx) => (
                        <React.Fragment key={step.label}>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <span
                              className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                                "error" in step && step.error
                                  ? "bg-[#ee4d48] text-white"
                                  : "warn" in step && step.warn
                                  ? "bg-[#ffc72c] text-[#251052]"
                                  : step.done
                                  ? "bg-[#3b1d7a] text-[#ffc72c]"
                                  : "bg-[#e5dccf] text-[#6b5e7b]"
                              }`}
                            >
                              {"error" in step && step.error ? (
                                <XCircle className="h-3.5 w-3.5" />
                              ) : step.done ? (
                                step.label === "Playing" ? (
                                  <Play className="h-3 w-3" />
                                ) : (
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                )
                              ) : (
                                <Clock className="h-3 w-3" />
                              )}
                            </span>
                            <span
                              className={`text-xs font-semibold ${
                                step.done ? "text-[#251052]" : "text-[#6b5e7b]"
                              }`}
                            >
                              {step.label}
                            </span>
                          </div>
                          {idx < steps.length - 1 && (
                            <div
                              className={`h-0.5 min-w-4 flex-1 rounded ${
                                steps[idx + 1]?.done
                                  ? "bg-[#3b1d7a]"
                                  : "bg-[#e5dccf]"
                              }`}
                            />
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  </Card>
                );
              })
            )}
        </section>
      )}
    </div>
  );
}
