"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Archive,
  Award,
  Camera,
  Check,
  Copy,
  Disc3,
  ExternalLink,
  LogOut,
  Music2,
  QrCode,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from "lucide-react";
import type {
  AdminUserContext,
  AppRole,
  AuditLogRecord,
  EventRecord,
  StudentRecord,
  StudentVerificationStatus,
  WinnerEntry,
} from "@/lib/types";
import type {
  AdminOverviewStats,
  EventRoleAssignment,
  ModerationSelfieItem,
  SelfieAuthWithStudent,
  SongRequestWithStudent,
} from "@/lib/data";
import { Badge, Button, Card, Input, Label } from "@/components/ui";
import { formatTimeIST } from "@/lib/utils";
import { StaffLoginCard } from "./StaffLoginCard";

interface AdminDashboardClientProps {
  eventId: string;
  eventSlug: string;
  isMockMode: boolean;
}

type AdminTab =
  | "overview"
  | "students"
  | "songs"
  | "selfies"
  | "settings"
  | "audit";

interface DashboardData {
  admin: AdminUserContext;
  event: EventRecord;
  stats: AdminOverviewStats;
  students: StudentRecord[];
  songRequests: SongRequestWithStudent[];
  selfieAuthorizations: SelfieAuthWithStudent[];
  selfies: ModerationSelfieItem[];
  winners: WinnerEntry[];
  auditLogs: AuditLogRecord[];
  roles: EventRoleAssignment[];
}

export function AdminDashboardClient({
  eventId,
  eventSlug,
  isMockMode,
}: AdminDashboardClientProps) {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [data, setData] = useState<DashboardData | null>(null);
  const [tab, setTab] = useState<AdminTab>("overview");
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Filters
  const [studentQuery, setStudentQuery] = useState("");
  const [studentStatus, setStudentStatus] = useState("all");
  const [songStatus, setSongStatus] = useState("pending");

  // Recovery modal
  const [recoveryInfo, setRecoveryInfo] = useState<{
    studentName: string;
    recoveryUrl: string;
    qrDataUrl: string;
    expiresAt: string;
  } | null>(null);

  // Settings form state
  const [settingsForm, setSettingsForm] = useState<{
    name: string;
    collegeName: string;
    contestTitle: string;
    status: "draft" | "live" | "archived";
    songCouponCost: number;
    selfieCouponCost: number;
    songControlMode: "manual" | "scheduled";
    songManualOpen: boolean;
    songOpensAt: string;
    songClosesAt: string;
    selfieControlMode: "manual" | "scheduled";
    selfieManualOpen: boolean;
    selfieOpensAt: string;
    selfieClosesAt: string;
    votingControlMode: "manual" | "scheduled";
    votingManualOpen: boolean;
    votingOpensAt: string;
    votingClosesAt: string;
  } | null>(null);

  // Role assignment form
  const [roleEmail, setRoleEmail] = useState("");
  const [roleName, setRoleName] = useState("");
  const [roleValue, setRoleValue] = useState<AppRole>("verification_admin");

  const showNotice = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  const toLocalInput = (iso: string | null) => {
    if (!iso) return "";
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
      d.getDate()
    )}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const loadDashboard = useCallback(async () => {
    const params = new URLSearchParams({
      studentStatus,
      q: studentQuery,
      songStatus,
    });
    const res = await fetch(
      `/api/admin/events/${eventId}/dashboard?${params.toString()}`,
      { cache: "no-store" }
    );
    if (res.status === 401 || res.status === 403) {
      setAuthenticated(false);
      setAuthChecked(true);
      return;
    }
    if (res.ok) {
      const payload = (await res.json()) as DashboardData;
      setData(payload);
      setAuthenticated(true);
      setAuthChecked(true);
      setSettingsForm((prev) =>
        prev
          ? prev
          : {
              name: payload.event.name,
              collegeName: payload.event.college_name,
              contestTitle: payload.event.contest_title,
              status: payload.event.status,
              songCouponCost: payload.event.song_coupon_cost,
              selfieCouponCost: payload.event.selfie_coupon_cost,
              songControlMode: payload.event.song_control_mode,
              songManualOpen: payload.event.song_manual_open,
              songOpensAt: toLocalInput(payload.event.song_opens_at),
              songClosesAt: toLocalInput(payload.event.song_closes_at),
              selfieControlMode: payload.event.selfie_control_mode,
              selfieManualOpen: payload.event.selfie_manual_open,
              selfieOpensAt: toLocalInput(payload.event.selfie_opens_at),
              selfieClosesAt: toLocalInput(payload.event.selfie_closes_at),
              votingControlMode: payload.event.voting_control_mode,
              votingManualOpen: payload.event.voting_manual_open,
              votingOpensAt: toLocalInput(payload.event.voting_opens_at),
              votingClosesAt: toLocalInput(payload.event.voting_closes_at),
            }
      );
    } else {
      setAuthChecked(true);
    }
  }, [eventId, studentQuery, studentStatus, songStatus]);

  useEffect(() => {
    void loadDashboard();
    const interval = setInterval(() => {
      if (authenticated) void loadDashboard();
    }, 6000);
    return () => clearInterval(interval);
  }, [loadDashboard, authenticated]);

  async function apiAction(
    url: string,
    options: RequestInit,
    successMsg: string
  ) {
    const res = await fetch(url, options);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      showNotice("err", json.error || "Action failed");
      return null;
    }
    showNotice("ok", successMsg);
    await loadDashboard();
    return json;
  }

  async function handleVerifyStudent(studentId: string, approve: boolean) {
    let rejectionReason: string | undefined;
    if (!approve) {
      const input = window.prompt("Reason for rejecting student ID:");
      if (input === null) return;
      rejectionReason = input;
    }
    await apiAction(
      `/api/admin/students/${studentId}/verify`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approve, rejectionReason }),
      },
      approve ? "Student ID verified." : "Student rejected."
    );
  }

  async function handleRecoveryLink(student: StudentRecord) {
    const res = await fetch(`/api/admin/students/${student.id}/recovery-link`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventId }),
    });
    const json = await res.json();
    if (!res.ok) {
      showNotice("err", json.error || "Could not generate recovery link");
      return;
    }
    setRecoveryInfo({
      studentName: `${student.full_name} (${student.roll_number})`,
      recoveryUrl: json.recoveryUrl,
      qrDataUrl: json.qrDataUrl,
      expiresAt: json.expiresAt,
    });
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settingsForm) return;
    const toIso = (local: string) =>
      local ? new Date(local).toISOString() : null;

    const updated = await apiAction(
      `/api/admin/events/${eventId}/settings`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: settingsForm.name,
          collegeName: settingsForm.collegeName,
          contestTitle: settingsForm.contestTitle,
          status: settingsForm.status,
          songCouponCost: Number(settingsForm.songCouponCost),
          selfieCouponCost: Number(settingsForm.selfieCouponCost),
          songControlMode: settingsForm.songControlMode,
          songManualOpen: settingsForm.songManualOpen,
          songOpensAt:
            settingsForm.songControlMode === "scheduled"
              ? toIso(settingsForm.songOpensAt)
              : null,
          songClosesAt:
            settingsForm.songControlMode === "scheduled"
              ? toIso(settingsForm.songClosesAt)
              : null,
          selfieControlMode: settingsForm.selfieControlMode,
          selfieManualOpen: settingsForm.selfieManualOpen,
          selfieOpensAt:
            settingsForm.selfieControlMode === "scheduled"
              ? toIso(settingsForm.selfieOpensAt)
              : null,
          selfieClosesAt:
            settingsForm.selfieControlMode === "scheduled"
              ? toIso(settingsForm.selfieClosesAt)
              : null,
          votingControlMode: settingsForm.votingControlMode,
          votingManualOpen: settingsForm.votingManualOpen,
          votingOpensAt:
            settingsForm.votingControlMode === "scheduled"
              ? toIso(settingsForm.votingOpensAt)
              : null,
          votingClosesAt:
            settingsForm.votingControlMode === "scheduled"
              ? toIso(settingsForm.votingClosesAt)
              : null,
        }),
      },
      "Event settings updated."
    );
    if (updated) {
      setSettingsForm(null);
      await loadDashboard();
    }
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-carnival-grid p-6">
        <div className="mx-auto max-w-5xl">
          <Card className="p-8 text-center text-sm text-[#554472]">
            Loading Admin Dashboard...
          </Card>
        </div>
      </div>
    );
  }

  if (!authenticated || !data) {
    return (
      <StaffLoginCard
        title="Admin & Staff Sign In"
        subtitle="Verify students, collect coupons, moderate gallery, and manage event settings."
        isMockMode={isMockMode}
        onSuccess={() => void loadDashboard()}
      />
    );
  }

  const roles = data.admin.roles;
  const isSuper = roles.includes("super_admin");
  const canVerify = isSuper || roles.includes("verification_admin");
  const canModerate = isSuper || roles.includes("moderator");
  const canDj = isSuper || roles.includes("dj_operator");

  const studentById = new Map(data.students.map((st) => [st.id, st]));

  const renderVerificationBadge = (status?: StudentVerificationStatus) => {
    if (status === "verified") {
      return <Badge tone="success">ID Verified</Badge>;
    }
    if (status === "rejected") {
      return <Badge tone="danger">ID Rejected</Badge>;
    }
    if (status === "pending") {
      return <Badge tone="warning">ID Pending — Verify with Coupon</Badge>;
    }
    return null;
  };

  return (
    <div className="min-h-screen bg-carnival-grid pb-16 text-[#251052]">
      <header className="sticky top-0 z-30 border-t-4 border-t-[#ffc72c] border-b border-[#3b1d7a]/15 bg-[#fffdf9]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-[family-name:var(--font-display)] text-lg font-extrabold tracking-tight text-[#251052]">
                {data.event.name} — Admin Console
              </h1>
              <Badge
                tone={
                  data.event.status === "live"
                    ? "success"
                    : data.event.status === "archived"
                    ? "neutral"
                    : "warning"
                }
              >
                {data.event.status}
              </Badge>
            </div>
            <p className="text-xs text-[#554472]">
              Signed in as {data.admin.displayName} ({roles.join(", ")})
            </p>
          </div>

          <div className="flex items-center gap-2">
            {canDj && (
              <Link
                href={`/e/${eventSlug}/dj`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#3b1d7a]/20 bg-[#fffdf9] px-3.5 py-2 text-xs font-semibold text-[#251052] transition-colors hover:border-[#3b1d7a]/50 hover:bg-[#f6efe5]"
              >
                <Disc3 className="h-4 w-4 text-[#3b1d7a]" />
                DJ Console
              </Link>
            )}
            <Link
              href={`/e/${eventSlug}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#3b1d7a]/20 bg-[#fffdf9] px-3.5 py-2 text-xs font-semibold text-[#251052] transition-colors hover:border-[#3b1d7a]/50 hover:bg-[#f6efe5]"
            >
              <ExternalLink className="h-4 w-4 text-[#3b1d7a]" />
              Public Site
            </Link>
            <Button
              variant="ghost"
              size="sm"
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

        {/* Navigation tabs */}
        <div className="border-t border-[#3b1d7a]/10 bg-[#fffdf9]">
          <div className="mx-auto flex max-w-6xl gap-1.5 overflow-x-auto px-4 py-2">
            {[
              { id: "overview" as const, label: "Overview", show: true },
              {
                id: "students" as const,
                label: `Students (${data.stats.studentsPending})`,
                show: canVerify,
              },
              {
                id: "songs" as const,
                label: `Song Approvals (${data.stats.songsPending})`,
                show: canVerify || canDj,
              },
              {
                id: "selfies" as const,
                label: `Selfies (${data.stats.selfiesPendingAuth})`,
                show: canVerify || canModerate,
              },
              {
                id: "settings" as const,
                label: "Event & Winners",
                show: isSuper,
              },
              { id: "audit" as const, label: "Audit Log", show: true },
            ]
              .filter((t) => t.show)
              .map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    tab === t.id
                      ? "bg-[#3b1d7a] text-[#fffdf9] shadow-sm"
                      : "text-[#554472] hover:bg-[#f6efe5] hover:text-[#251052]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-5">
        {toast && (
          <div
            className={`rounded-2xl border px-4 py-3 text-sm font-medium ${
              toast.type === "ok"
                ? "border-[#2f7d44]/30 bg-[#e7f5ea] text-[#205e32]"
                : "border-[#ee4d48]/30 bg-[#fde8e8] text-[#a3221e]"
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* OVERVIEW TAB */}
        {tab === "overview" && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <div className="text-xs font-semibold text-[#554472]">
                Students Pending ID
              </div>
              <div className="mt-1 text-2xl font-extrabold text-[#d99b00]">
                {data.stats.studentsPending}
              </div>
              <div className="mt-1 text-xs text-[#6b5e7b]">
                {data.stats.studentsVerified} verified •{" "}
                {data.stats.studentsRejected} rejected
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs font-semibold text-[#554472]">
                Songs Awaiting Coupon
              </div>
              <div className="mt-1 text-2xl font-extrabold text-[#3b1d7a]">
                {data.stats.songsPending}
              </div>
              <div className="mt-1 text-xs text-[#6b5e7b]">
                {data.stats.songsInQueue} in DJ queue •{" "}
                {data.stats.songsPlayingOrPlayed} played
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs font-semibold text-[#554472]">
                Selfie Desk Requests
              </div>
              <div className="mt-1 text-2xl font-extrabold text-[#ee4d48]">
                {data.stats.selfiesPendingAuth}
              </div>
              <div className="mt-1 text-xs text-[#6b5e7b]">
                {data.stats.selfiesPublished} published •{" "}
                {data.stats.selfiesRemoved} removed
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs font-semibold text-[#554472]">
                Valid Votes Cast
              </div>
              <div className="mt-1 text-2xl font-extrabold text-[#2f7d44]">
                {data.stats.totalVotesCast}
              </div>
              <div className="mt-1 text-xs text-[#6b5e7b]">
                {data.winners.length > 0
                  ? "Top 5 winners finalized"
                  : "Live contest tally"}
              </div>
            </Card>
          </div>
        )}

        {/* STUDENTS TAB */}
        {tab === "students" && (
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-bold text-[#251052]">
                  <Users className="h-5 w-5 text-[#3b1d7a]" />
                  Student Verification & Session Recovery
                </h2>
                <p className="mt-1 text-xs text-[#554472]">
                  Optional manual ID checks &amp; session recovery. Pending
                  students are also automatically verified when their song or
                  selfie coupon is approved.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-[#6b5e7b]" />
                  <Input
                    placeholder="Search name, roll, phone..."
                    className="h-10 w-56 pl-9"
                    value={studentQuery}
                    onChange={(e) => setStudentQuery(e.target.value)}
                  />
                </div>
                <select
                  value={studentStatus}
                  onChange={(e) => setStudentStatus(e.target.value)}
                  className="h-10 rounded-2xl border border-[#3b1d7a]/20 bg-[#fffdf9] px-3.5 text-xs font-semibold text-[#251052] focus:border-[#3b1d7a] focus:outline-none focus:ring-2 focus:ring-[#ffc72c]/50"
                >
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending</option>
                  <option value="verified">Verified</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
            </div>

            <div className="mt-4 divide-y divide-[#3b1d7a]/10">
              {data.students.length === 0 ? (
                <p className="py-6 text-center text-sm text-[#554472]">
                  No matching student records.
                </p>
              ) : (
                data.students.map((st) => (
                  <div
                    key={st.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#251052]">
                          {st.full_name}
                        </span>
                        <Badge
                          tone={
                            st.verification_status === "verified"
                              ? "success"
                              : st.verification_status === "rejected"
                              ? "danger"
                              : "warning"
                          }
                        >
                          {st.verification_status}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-[#554472]">
                        Roll: <strong>{st.roll_number}</strong> • {st.class_name} (
                        {st.department}) • {st.phone_e164}
                      </p>
                      {st.rejection_reason && (
                        <p className="mt-1 text-xs text-[#a3221e]">
                          Reason: {st.rejection_reason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {st.verification_status !== "verified" && (
                        <Button
                          size="sm"
                          variant="success"
                          onClick={() => handleVerifyStudent(st.id, true)}
                        >
                          <Check className="h-3.5 w-3.5" />
                          Verify ID
                        </Button>
                      )}
                      {st.verification_status !== "rejected" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleVerifyStudent(st.id, false)}
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleRecoveryLink(st)}
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        Recovery QR
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        )}

        {/* SONGS TAB */}
        {tab === "songs" && (
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-bold text-[#251052]">
                <Music2 className="h-5 w-5 text-[#3b1d7a]" />
                Song Coupon & Approval Queue
              </h2>
              <select
                value={songStatus}
                onChange={(e) => setSongStatus(e.target.value)}
                className="h-10 rounded-2xl border border-[#3b1d7a]/20 bg-[#fffdf9] px-3.5 text-xs font-semibold text-[#251052] focus:border-[#3b1d7a] focus:outline-none focus:ring-2 focus:ring-[#ffc72c]/50"
              >
                <option value="pending">Pending Coupon</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="all">All Requests</option>
              </select>
            </div>

            <div className="mt-4 divide-y divide-[#3b1d7a]/10">
              {data.songRequests.length === 0 ? (
                <p className="py-6 text-center text-sm text-[#554472]">
                  No song requests in this filter.
                </p>
              ) : (
                data.songRequests.map((song) => {
                  const requester = studentById.get(song.student_id);
                  const isIdPending =
                    requester?.verification_status === "pending";
                  return (
                    <div
                      key={song.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-[#251052]">
                            {song.song_title}
                          </span>
                          {song.artist && (
                            <span className="text-xs text-[#554472]">
                              — {song.artist}
                            </span>
                          )}
                          <Badge
                            tone={
                              song.approval_status === "approved"
                                ? "success"
                                : song.approval_status === "rejected"
                                ? "danger"
                                : "warning"
                            }
                          >
                            {song.approval_status} • {song.playback_status}
                          </Badge>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#554472]">
                          <span>
                            Requester:{" "}
                            <strong className="text-[#251052]">
                              {song.student_name}
                            </strong>{" "}
                            ({song.student_class} • Roll{" "}
                            <strong>{song.student_roll_number}</strong>)
                          </span>
                          <span>•</span>
                          <strong>
                            {song.coupons_required_snapshot} coupon(s)
                          </strong>
                          {renderVerificationBadge(
                            requester?.verification_status
                          )}
                        </div>
                        {song.dedication && (
                          <p className="mt-0.5 text-xs italic text-[#554472]">
                            &ldquo;{song.dedication}&rdquo;
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {song.approval_status === "pending" && canVerify && (
                          <Button
                            size="sm"
                            variant="success"
                            onClick={() =>
                              apiAction(
                                `/api/admin/song-requests/${song.id}/approve`,
                                { method: "POST" },
                                isIdPending
                                  ? "Student ID verified, coupon collected & song added to DJ queue."
                                  : "Coupon collected & song added to DJ queue."
                              )
                            }
                          >
                            <Check className="h-3.5 w-3.5" />
                            {isIdPending
                              ? "Verify ID & Collect Coupon"
                              : "Collect Coupon & Approve"}
                          </Button>
                        )}
                        {song.playback_status !== "currently_playing" &&
                          song.playback_status !== "played" &&
                          song.approval_status !== "rejected" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={async () => {
                                const reason = window.prompt(
                                  "Reason for rejecting this song request:"
                                );
                                if (!reason?.trim()) return;
                                await apiAction(
                                  `/api/admin/song-requests/${song.id}/reject`,
                                  {
                                    method: "POST",
                                    headers: {
                                      "Content-Type": "application/json",
                                    },
                                    body: JSON.stringify({ reason }),
                                  },
                                  "Song request rejected."
                                );
                              }}
                            >
                              Reject
                            </Button>
                          )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </Card>
        )}

        {/* SELFIES TAB */}
        {tab === "selfies" && (
          <div className="space-y-5">
            {canVerify && (
              <Card className="p-5">
                <h2 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-bold text-[#251052]">
                  <Camera className="h-5 w-5 text-[#ee4d48]" />
                  Selfie Camera Authorizations
                </h2>
                <div className="mt-4 divide-y divide-[#3b1d7a]/10">
                  {data.selfieAuthorizations.length === 0 ? (
                    <p className="py-4 text-sm text-[#554472]">
                      No selfie authorization requests yet.
                    </p>
                  ) : (
                    data.selfieAuthorizations.map((auth) => {
                      const expiredReady =
                        auth.status === "ready_for_capture" &&
                        auth.capture_token_expires_at &&
                        new Date(auth.capture_token_expires_at).getTime() <=
                          Date.now();
                      const isUnlocked =
                        auth.status === "ready_for_capture" && !expiredReady;
                      const requester = studentById.get(auth.student_id);
                      const isIdPending =
                        requester?.verification_status === "pending";
                      return (
                        <div
                          key={auth.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-[#251052]">
                                {auth.student_name}
                              </span>
                              <Badge
                                tone={
                                  auth.status === "consumed"
                                    ? "success"
                                    : isUnlocked
                                    ? "indigo"
                                    : auth.status === "rejected"
                                    ? "danger"
                                    : "warning"
                                }
                              >
                                {expiredReady ? "ticket expired" : auth.status}
                              </Badge>
                              {isUnlocked && (
                                <Badge tone="success">
                                  Camera &amp; Upload Unlocked
                                </Badge>
                              )}
                              {renderVerificationBadge(
                                requester?.verification_status
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-[#554472]">
                              Roll {auth.student_roll_number} •{" "}
                              {auth.student_class} ({auth.student_department}) •{" "}
                              {auth.coupons_required_snapshot} coupons
                              {isUnlocked && auth.capture_token_expires_at && (
                                <>
                                  {" "}
                                  • Unlocked until{" "}
                                  {formatTimeIST(
                                    auth.capture_token_expires_at,
                                    data.event.timezone
                                  )}
                                </>
                              )}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            {(auth.status === "requested" ||
                              auth.status === "expired" ||
                              expiredReady) && (
                              <Button
                                size="sm"
                                variant="success"
                                onClick={() =>
                                  apiAction(
                                    `/api/admin/selfie-authorizations/${auth.id}/approve`,
                                    { method: "POST" },
                                    isIdPending
                                      ? "Student ID verified, coupons collected & student camera unlocked for 15 min."
                                      : "Coupons collected & student camera unlocked for 15 min."
                                  )
                                }
                              >
                                <Check className="h-3.5 w-3.5" />
                                {isIdPending
                                  ? "Verify ID, Collect Coupons & Unlock"
                                  : "Collect Coupons & Unlock Camera"}
                              </Button>
                            )}
                            {auth.status !== "consumed" &&
                              auth.status !== "rejected" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={async () => {
                                    const reason = window.prompt(
                                      "Reason for rejecting selfie authorization:"
                                    );
                                    if (!reason?.trim()) return;
                                    await apiAction(
                                      `/api/admin/selfie-authorizations/${auth.id}/reject`,
                                      {
                                        method: "POST",
                                        headers: {
                                          "Content-Type": "application/json",
                                        },
                                        body: JSON.stringify({ reason }),
                                      },
                                      "Selfie authorization rejected."
                                    );
                                  }}
                                >
                                  Reject
                                </Button>
                              )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </Card>
            )}

            {canModerate && (
              <Card className="p-5">
                <h2 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-bold text-[#251052]">
                  <ShieldAlert className="h-5 w-5 text-[#ee4d48]" />
                  Gallery Moderation ({data.selfies.length})
                </h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {data.selfies.map((sf) => (
                    <Card
                      key={sf.id}
                      className="overflow-hidden border-[#3b1d7a]/15 bg-[#fffdf9]"
                    >
                      <div className="aspect-[4/4] bg-[#f6efe5]">
                        {sf.image_url && (
                          <img
                            src={sf.image_url}
                            alt={sf.contestant_name}
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                      <div className="p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-bold text-[#251052]">
                            {sf.contestant_name}
                          </span>
                          <Badge
                            tone={sf.status === "published" ? "success" : "danger"}
                          >
                            {sf.status}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-[#554472]">
                          {sf.class_name} • Roll {sf.roll_number} •{" "}
                          {sf.vote_count} votes
                        </p>
                        {sf.status === "published" ? (
                          <Button
                            size="sm"
                            variant="danger"
                            className="mt-3 w-full"
                            onClick={async () => {
                              const reason = window.prompt(
                                "Removal reason (this will void its votes):"
                              );
                              if (!reason?.trim()) return;
                              await apiAction(
                                `/api/admin/selfies/${sf.id}/remove`,
                                {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ reason }),
                                },
                                "Selfie removed and its active votes voided."
                              );
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove Entry
                          </Button>
                        ) : (
                          <p className="mt-2 text-xs text-[#a3221e]">
                            Removed: {sf.removal_reason}
                          </p>
                        )}
                      </div>
                    </Card>
                  ))}
                </div>
              </Card>
            )}
          </div>
        )}

        {/* SETTINGS, WINNERS & ROLES TAB */}
        {tab === "settings" && isSuper && settingsForm && (
          <div className="space-y-5">
            <Card className="p-5">
              <h2 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-bold text-[#251052]">
                <Settings className="h-5 w-5 text-[#3b1d7a]" />
                Event Configuration & Activity Controls
              </h2>

              <form onSubmit={handleSaveSettings} className="mt-4 space-y-5">
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <Label>Event Name</Label>
                    <Input
                      value={settingsForm.name}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, name: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <Label>Contest Title</Label>
                    <Input
                      value={settingsForm.contestTitle}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          contestTitle: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <Label>College Name</Label>
                    <Input
                      value={settingsForm.collegeName}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          collegeName: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <Label>Event Status</Label>
                    <select
                      value={settingsForm.status}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          status: e.target.value as "draft" | "live" | "archived",
                        })
                      }
                      className="h-11 w-full rounded-2xl border border-[#3b1d7a]/20 bg-[#fffdf9] px-3.5 text-sm text-[#251052] focus:border-[#3b1d7a] focus:outline-none focus:ring-2 focus:ring-[#ffc72c]/50"
                    >
                      <option value="draft">Draft</option>
                      <option value="live">Live</option>
                      <option value="archived">Archived (Read-only)</option>
                    </select>
                  </div>
                  <div>
                    <Label>Song Coupon Cost</Label>
                    <Input
                      type="number"
                      min={1}
                      max={20}
                      value={settingsForm.songCouponCost}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          songCouponCost: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div>
                    <Label>Selfie Coupon Cost</Label>
                    <Input
                      type="number"
                      min={1}
                      max={20}
                      value={settingsForm.selfieCouponCost}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          selfieCouponCost: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                </div>

                {/* Activity switches */}
                <div className="grid gap-4 md:grid-cols-3">
                  {(
                    [
                      {
                        label: "Song Requests",
                        modeKey: "songControlMode",
                        openKey: "songManualOpen",
                        startKey: "songOpensAt",
                        endKey: "songClosesAt",
                      },
                      {
                        label: "Selfie Contest",
                        modeKey: "selfieControlMode",
                        openKey: "selfieManualOpen",
                        startKey: "selfieOpensAt",
                        endKey: "selfieClosesAt",
                      },
                      {
                        label: "Voting",
                        modeKey: "votingControlMode",
                        openKey: "votingManualOpen",
                        startKey: "votingOpensAt",
                        endKey: "votingClosesAt",
                      },
                    ] as const
                  ).map((act) => (
                    <div
                      key={act.label}
                      className="space-y-2.5 rounded-2xl border border-[#3b1d7a]/15 bg-[#f6efe5]/70 p-3.5"
                    >
                      <div className="text-sm font-bold text-[#251052]">
                        {act.label}
                      </div>
                      <select
                        value={settingsForm[act.modeKey]}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            [act.modeKey]: e.target.value as "manual" | "scheduled",
                          })
                        }
                        className="h-9 w-full rounded-2xl border border-[#3b1d7a]/20 bg-[#fffdf9] px-3 text-xs font-semibold text-[#251052] focus:border-[#3b1d7a] focus:outline-none focus:ring-2 focus:ring-[#ffc72c]/50"
                      >
                        <option value="manual">Manual Switch</option>
                        <option value="scheduled">Scheduled Window</option>
                      </select>

                      {settingsForm[act.modeKey] === "manual" ? (
                        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#251052]">
                          <input
                            type="checkbox"
                            checked={settingsForm[act.openKey]}
                            onChange={(e) =>
                              setSettingsForm({
                                ...settingsForm,
                                [act.openKey]: e.target.checked,
                              })
                            }
                            className="h-4 w-4 accent-[#3b1d7a]"
                          />
                          Activity Open
                        </label>
                      ) : (
                        <div className="space-y-2">
                          <div>
                            <Label className="text-[11px]">Opens At</Label>
                            <Input
                              type="datetime-local"
                              className="h-9 text-xs"
                              value={settingsForm[act.startKey]}
                              onChange={(e) =>
                                setSettingsForm({
                                  ...settingsForm,
                                  [act.startKey]: e.target.value,
                                })
                              }
                            />
                          </div>
                          <div>
                            <Label className="text-[11px]">Closes At</Label>
                            <Input
                              type="datetime-local"
                              className="h-9 text-xs"
                              value={settingsForm[act.endKey]}
                              onChange={(e) =>
                                setSettingsForm({
                                  ...settingsForm,
                                  [act.endKey]: e.target.value,
                                })
                              }
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <Button type="submit">Save Event Settings</Button>
              </form>
            </Card>

            {/* Winners Finalization & Archive */}
            <Card className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-bold text-[#251052]">
                    <Award className="h-5 w-5 text-[#d99b00]" />
                    Winner Finalization & Event Archive
                  </h3>
                  <p className="mt-1 text-xs text-[#554472]">
                    Close voting before finalizing the top-5 winner snapshot.
                    Archiving locks all mutations while keeping gallery & results
                    readable.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="success"
                    disabled={data.winners.length > 0}
                    onClick={() =>
                      apiAction(
                        `/api/admin/events/${eventId}/finalize-winners`,
                        { method: "POST" },
                        "Top 5 winners finalized!"
                      )
                    }
                  >
                    <Award className="h-4 w-4" />
                    {data.winners.length > 0
                      ? "Winners Finalized"
                      : "Finalize Top 5 Winners"}
                  </Button>
                  {data.event.status !== "archived" && (
                    <Button
                      variant="danger"
                      onClick={() => {
                        if (
                          !window.confirm(
                            "Archive this event? All submissions, approvals, DJ edits, and voting will stop."
                          )
                        )
                          return;
                        void apiAction(
                          `/api/admin/events/${eventId}/archive`,
                          { method: "POST" },
                          "Event archived."
                        );
                      }}
                    >
                      <Archive className="h-4 w-4" />
                      Archive Event
                    </Button>
                  )}
                </div>
              </div>
            </Card>

            {/* Staff Role Management */}
            <Card className="p-5">
              <h3 className="font-[family-name:var(--font-display)] text-lg font-bold text-[#251052]">
                Staff Role Assignments
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await apiAction(
                    `/api/admin/events/${eventId}/roles`,
                    {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        email: roleEmail,
                        displayName: roleName,
                        role: roleValue,
                      }),
                    },
                    "Role assigned."
                  );
                  if (ok) {
                    setRoleEmail("");
                    setRoleName("");
                  }
                }}
                className="mt-3 grid gap-2.5 sm:grid-cols-4"
              >
                <Input
                  placeholder="Staff email"
                  type="email"
                  required
                  value={roleEmail}
                  onChange={(e) => setRoleEmail(e.target.value)}
                />
                <Input
                  placeholder="Display name"
                  required
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                />
                <select
                  value={roleValue}
                  onChange={(e) => setRoleValue(e.target.value as AppRole)}
                  className="h-11 rounded-2xl border border-[#3b1d7a]/20 bg-[#fffdf9] px-3.5 text-sm text-[#251052] focus:border-[#3b1d7a] focus:outline-none focus:ring-2 focus:ring-[#ffc72c]/50"
                >
                  <option value="verification_admin">Verification Admin</option>
                  <option value="dj_operator">DJ Operator</option>
                  <option value="moderator">Moderator</option>
                  <option value="super_admin">Super Admin</option>
                </select>
                <Button type="submit">Assign Role</Button>
              </form>

              <div className="mt-4 divide-y divide-[#3b1d7a]/10">
                {data.roles.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 py-2.5 text-sm"
                  >
                    <div>
                      <span className="font-semibold text-[#251052]">
                        {r.display_name}
                      </span>{" "}
                      <span className="text-xs text-[#554472]">({r.email})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone="indigo">{r.role}</Badge>
                      {r.user_id !== data.admin.userId && (
                        <button
                          type="button"
                          onClick={() =>
                            apiAction(
                              `/api/admin/events/${eventId}/roles/${r.id}`,
                              { method: "DELETE" },
                              "Role removed."
                            )
                          }
                          className="cursor-pointer text-xs font-semibold text-[#ee4d48] hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        {/* AUDIT LOG TAB */}
        {tab === "audit" && (
          <Card className="p-5">
            <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-[#251052]">
              Audit Log (Latest {data.auditLogs.length})
            </h2>
            <div className="mt-4 divide-y divide-[#3b1d7a]/10 text-xs">
              {data.auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <div>
                    <span className="font-bold text-[#251052]">{log.action}</span>{" "}
                    <span className="text-[#554472]">
                      ({log.entity_type}
                      {log.entity_id ? ` ${log.entity_id.slice(0, 8)}...` : ""})
                    </span>
                    {Object.keys(log.details ?? {}).length > 0 && (
                      <span className="ml-2 text-[#554472]">
                        {JSON.stringify(log.details)}
                      </span>
                    )}
                  </div>
                  <span className="text-[#6b5e7b]">
                    {formatTimeIST(log.created_at, data.event.timezone)}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        )}
      </main>

      {/* Recovery QR Modal */}
      {recoveryInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#251052]/60 p-4 backdrop-blur-sm">
          <Card className="w-full max-w-sm p-6 text-center">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#251052]">Student Session Recovery</h3>
              <button
                type="button"
                onClick={() => setRecoveryInfo(null)}
                className="cursor-pointer text-[#6b5e7b] hover:text-[#251052]"
              >
                ✕
              </button>
            </div>
            <p className="mt-1 text-xs text-[#554472]">
              {recoveryInfo.studentName}
            </p>
            <img
              src={recoveryInfo.qrDataUrl}
              alt="Recovery QR Code"
              className="mx-auto my-4 h-56 w-56 rounded-2xl border border-[#3b1d7a]/15 bg-[#fffdf9] p-2"
            />
            <p className="text-xs text-[#554472]">
              Have the student scan this QR code to restore their session on
              their phone.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-4 w-full"
              onClick={async () => {
                await navigator.clipboard.writeText(recoveryInfo.recoveryUrl);
                showNotice("ok", "Recovery link copied to clipboard.");
              }}
            >
              <Copy className="h-3.5 w-3.5" />
              Copy Recovery Link
            </Button>
          </Card>
        </div>
      )}
    </div>
  );
}
