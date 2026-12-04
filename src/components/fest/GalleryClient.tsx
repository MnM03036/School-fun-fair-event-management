"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Heart, LogOut, Phone, ShieldCheck } from "lucide-react";
import type { PublicEventState, PublicGalleryItem } from "@/lib/types";
import { Badge, Button, Card, Input, Label } from "@/components/ui";

interface GalleryClientProps {
  event: PublicEventState;
  initialItems: PublicGalleryItem[];
  initialTotal: number;
  openVoteModalInitially?: boolean;
}

interface VoterSession {
  verified: boolean;
  phoneE164?: string;
  displayName?: string | null;
  votedSelfieId?: string | null;
}

export function GalleryClient({
  event,
  initialItems,
  initialTotal,
  openVoteModalInitially = false,
}: GalleryClientProps) {
  const [items, setItems] = useState<PublicGalleryItem[]>(initialItems);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(
    Math.max(1, Math.ceil(initialTotal / 12))
  );
  const [loadingPage, setLoadingPage] = useState(false);

  const [voter, setVoter] = useState<VoterSession>({ verified: false });
  const [showOtpModal, setShowOtpModal] = useState(openVoteModalInitially);
  const [pendingSelfieId, setPendingSelfieId] = useState<string | null>(null);

  // OTP form state
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [devHint, setDevHint] = useState<string | null>(null);
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);

  const [voteError, setVoteError] = useState<string | null>(null);
  const [votingId, setVotingId] = useState<string | null>(null);

  const loadGallery = useCallback(
    async (targetPage: number) => {
      setLoadingPage(true);
      try {
        const res = await fetch(
          `/api/events/${event.slug}/gallery?page=${targetPage}&pageSize=12`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const data = await res.json();
          setItems(data.items ?? []);
          setTotal(data.total ?? 0);
          setTotalPages(data.totalPages ?? 1);
          setPage(targetPage);
        }
      } finally {
        setLoadingPage(false);
      }
    },
    [event.slug]
  );

  const loadVoterSession = useCallback(async () => {
    try {
      const res = await fetch(`/api/events/${event.slug}/voter/session`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as VoterSession;
        setVoter(data);
        if (data.displayName) setDisplayName(data.displayName);
      }
    } catch {
      // Ignore
    }
  }, [event.slug]);

  useEffect(() => {
    void loadVoterSession();
  }, [loadVoterSession]);

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setOtpError(null);
    setOtpLoading(true);
    try {
      const res = await fetch(`/api/events/${event.slug}/voter/send-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, displayName }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOtpError(data.error || "Could not send OTP");
      } else {
        setOtpSent(true);
        if (data.devHint) setDevHint(data.devHint);
      }
    } catch {
      setOtpError("Network error sending OTP");
    } finally {
      setOtpLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setOtpError(null);
    setOtpLoading(true);
    try {
      const res = await fetch(`/api/events/${event.slug}/voter/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, token: otpCode, displayName }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOtpError(data.error || "Invalid OTP");
      } else {
        setVoter({
          verified: true,
          phoneE164: data.phoneE164,
          displayName: data.displayName,
          votedSelfieId: data.votedSelfieId,
        });
        setShowOtpModal(false);
        if (pendingSelfieId && !data.votedSelfieId && event.activities.votingOpen) {
          await castVoteForSelfie(pendingSelfieId, data.displayName || displayName);
          setPendingSelfieId(null);
        }
      }
    } catch {
      setOtpError("Network error verifying OTP");
    } finally {
      setOtpLoading(false);
    }
  }

  async function castVoteForSelfie(selfieId: string, voterName?: string) {
    setVoteError(null);
    setVotingId(selfieId);
    try {
      const res = await fetch(`/api/events/${event.slug}/votes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          selfieId,
          displayName: voterName || voter.displayName || displayName || "Voter",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setVoteError(data.error || "Could not cast vote");
      } else {
        setVoter((prev) => ({ ...prev, votedSelfieId: selfieId }));
        await loadGallery(page);
      }
    } catch {
      setVoteError("Network error submitting vote");
    } finally {
      setVotingId(null);
    }
  }

  async function handleVoteClick(selfieId: string) {
    if (!event.activities.votingOpen) {
      setVoteError("Voting is currently closed.");
      return;
    }
    if (!voter.verified) {
      setPendingSelfieId(selfieId);
      setShowOtpModal(true);
      return;
    }
    await castVoteForSelfie(selfieId);
  }

  async function handleLogoutVoter() {
    await fetch(`/api/events/${event.slug}/voter/logout`, { method: "POST" });
    setVoter({ verified: false });
    setOtpSent(false);
    setOtpCode("");
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-extrabold tracking-tight text-[#251052]">
            Photo Gallery
          </h2>
          <p className="text-sm text-[#554472]">
            {total} published {total === 1 ? "entry" : "entries"} • Vote once
            with your verified phone number.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge tone={event.activities.votingOpen ? "success" : "neutral"}>
            {event.activities.votingOpen ? "Voting Open" : "Voting Closed"}
          </Badge>
          {voter.verified ? (
            <div className="flex items-center gap-2">
              <Badge tone="indigo">
                <ShieldCheck className="h-3.5 w-3.5" />
                {voter.phoneE164}
              </Badge>
              <button
                type="button"
                onClick={handleLogoutVoter}
                className="rounded-lg p-1.5 text-[#6b5e7b] hover:bg-[#f6efe5] hover:text-[#251052]"
                title="Sign out voter session"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            event.activities.votingOpen && (
              <Button size="sm" onClick={() => setShowOtpModal(true)}>
                <Phone className="h-3.5 w-3.5" />
                Verify to Vote
              </Button>
            )
          )}
        </div>
      </div>

      {voter.verified && voter.votedSelfieId && (
        <div className="flex items-center gap-2 rounded-2xl border border-[#2f7d44]/25 bg-[#e7f5ea] px-4 py-3 text-sm text-[#205e32]">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-[#2f7d44]" />
          <span>
            Your vote has been recorded! Each phone number gets one active vote
            for the event.
          </span>
        </div>
      )}

      {voteError && (
        <div className="rounded-2xl border border-[#ee4d48]/30 bg-[#fde8e8] px-4 py-3 text-sm text-[#a3221e]">
          {voteError}
        </div>
      )}

      {/* Gallery grid */}
      {items.length === 0 ? (
        <Card className="p-8 text-center text-sm text-[#6b5e7b]">
          No selfies have been published yet. Be the first contestant to enter!
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const isMyVote = voter.votedSelfieId === item.selfie_id;
            const alreadyVotedElsewhere =
              Boolean(voter.votedSelfieId) && !isMyVote;
            return (
              <Card key={item.selfie_id} className="overflow-hidden p-2.5">
                <div className="relative aspect-[4/5] overflow-hidden rounded-2xl border border-[#3b1d7a]/15 bg-[#f6efe5]">
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.contestant_name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-[#6b5e7b]">
                      Image unavailable
                    </div>
                  )}
                  <div className="absolute right-2.5 top-2.5 rounded-full bg-[#251052]/85 px-2.5 py-1 text-xs font-semibold tabular-nums text-[#ffc72c] backdrop-blur">
                    {item.vote_count ?? 0} vote{(item.vote_count ?? 0) === 1 ? "" : "s"}
                  </div>
                </div>

                <div className="px-1.5 pb-1.5 pt-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate font-[family-name:var(--font-display)] font-bold tracking-tight text-[#251052]">
                        {item.contestant_name}
                      </h3>
                      <p className="truncate text-xs text-[#6b5e7b]">
                        {item.class_name}
                      </p>
                    </div>
                  </div>

                  {event.activities.votingOpen && (
                    <div className="mt-3">
                      {isMyVote ? (
                        <Button
                          variant="success"
                          size="sm"
                          className="w-full"
                          disabled
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Your Vote
                        </Button>
                      ) : (
                        <Button
                          variant={alreadyVotedElsewhere ? "outline" : "primary"}
                          size="sm"
                          className="w-full"
                          disabled={
                            alreadyVotedElsewhere || votingId === item.selfie_id
                          }
                          onClick={() => handleVoteClick(item.selfie_id)}
                        >
                          <Heart className="h-4 w-4" />
                          {votingId === item.selfie_id
                            ? "Voting..."
                            : alreadyVotedElsewhere
                            ? "Already Voted"
                            : "Vote"}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1 || loadingPage}
            onClick={() => loadGallery(page - 1)}
          >
            Previous
          </Button>
          <span className="text-xs font-semibold text-[#554472]">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages || loadingPage}
            onClick={() => loadGallery(page + 1)}
          >
            Next
          </Button>
        </div>
      )}

      {/* OTP Verification Modal */}
      {showOtpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#251052]/60 p-4 backdrop-blur-sm">
          <Card className="w-full max-w-md p-6">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight text-[#251052]">
                  Verify Mobile Number to Vote
                </h3>
                <p className="mt-1 text-xs text-[#554472]">
                  Open to all students, teachers, and fest visitors. One active
                  vote per phone number.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOtpModal(false)}
                className="rounded-lg px-2 py-1 text-sm font-bold text-[#6b5e7b] hover:bg-[#f6efe5] hover:text-[#251052]"
              >
                ✕
              </button>
            </div>

            {otpError && (
              <div className="mt-3 rounded-2xl border border-[#ee4d48]/30 bg-[#fde8e8] px-3 py-2 text-xs text-[#a3221e]">
                {otpError}
              </div>
            )}

            {devHint && (
              <div className="mt-3 rounded-2xl border border-[#3b1d7a]/20 bg-[#eee7fb]/60 px-3 py-2 text-xs text-[#3b1d7a]">
                {devHint}
              </div>
            )}

            {!otpSent ? (
              <form onSubmit={handleSendOtp} className="mt-4 space-y-3">
                <div>
                  <Label htmlFor="voterName">Your Name</Label>
                  <Input
                    id="voterName"
                    required
                    placeholder="e.g. Prof. Sharma / Riya"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="voterPhone">Mobile Number</Label>
                  <Input
                    id="voterPhone"
                    type="tel"
                    required
                    placeholder="10-digit or +91..."
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
                <Button type="submit" className="w-full" disabled={otpLoading}>
                  {otpLoading ? "Sending OTP..." : "Send Verification OTP"}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="mt-4 space-y-3">
                <div>
                  <Label htmlFor="otpCode">Enter 6-Digit OTP</Label>
                  <Input
                    id="otpCode"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    placeholder="123456"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                  />
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setOtpSent(false)}
                    disabled={otpLoading}
                  >
                    Change Number
                  </Button>
                  <Button type="submit" className="flex-1" disabled={otpLoading}>
                    {otpLoading ? "Verifying..." : "Verify & Continue"}
                  </Button>
                </div>
              </form>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
