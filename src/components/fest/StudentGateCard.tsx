"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Clock, ShieldAlert, UserCheck } from "lucide-react";
import { Badge, Button, Card, Input, Label } from "@/components/ui";
import type { StudentVerificationStatus } from "@/lib/types";

export interface StudentMePayload {
  signedIn: boolean;
  student?: {
    id: string;
    event_id: string;
    full_name: string;
    roll_number: string;
    college_name: string;
    department: string;
    class_name: string;
    verification_status: StudentVerificationStatus;
    rejection_reason: string | null;
  };
  selfieAuthorization?: {
    id: string;
    status: "requested" | "ready_for_capture" | "consumed" | "rejected" | "expired";
    coupons_required_snapshot: number;
    capture_token_expires_at: string | null;
    rejection_reason: string | null;
  } | null;
  captureTicket?: string | null;
  selfie?: {
    id: string;
    status: "published" | "removed";
    submitted_at: string;
    removal_reason: string | null;
  } | null;
}

interface StudentGateCardProps {
  eventSlug: string;
  defaultCollegeName: string;
  eventStatus: "draft" | "live" | "archived";
  onStatusLoaded?: (data: StudentMePayload) => void;
  hideRegistrationWhenSignedOut?: boolean;
  refreshKey?: number;
}

export function StudentGateCard({
  eventSlug,
  defaultCollegeName,
  eventStatus,
  onStatusLoaded,
  hideRegistrationWhenSignedOut = false,
  refreshKey = 0,
}: StudentGateCardProps) {
  const [me, setMe] = useState<StudentMePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [rollNumber, setRollNumber] = useState("");
  const [collegeName, setCollegeName] = useState(defaultCollegeName);
  const [department, setDepartment] = useState("");
  const [className, setClassName] = useState("");
  const [phone, setPhone] = useState("");

  async function fetchMe() {
    try {
      const res = await fetch(`/api/student/me?slug=${encodeURIComponent(eventSlug)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as StudentMePayload;
        setMe(data);
        onStatusLoaded?.(data);
      } else {
        const fallback: StudentMePayload = { signedIn: false };
        setMe((prev) => prev ?? fallback);
        onStatusLoaded?.(fallback);
      }
    } catch {
      const fallback: StudentMePayload = { signedIn: false };
      setMe((prev) => prev ?? fallback);
      onStatusLoaded?.(fallback);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchMe();
    const interval = setInterval(() => {
      void fetchMe();
    }, 4500);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventSlug, refreshKey]);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/events/${eventSlug}/students/register`, {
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
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not register");
      } else {
        await fetchMe();
      }
    } catch {
      setError("Network error while registering. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    if (hideRegistrationWhenSignedOut) return null;
    return (
      <Card className="p-5">
        <div className="h-5 w-40 animate-pulse rounded bg-[#e5dccf]" />
        <div className="mt-3 h-4 w-72 animate-pulse rounded bg-[#f6efe5]" />
      </Card>
    );
  }

  if (me?.signedIn && me.student) {
    const st = me.student;
    return (
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-[#3b1d7a]" />
              <h2 className="font-[family-name:var(--font-display)] font-bold tracking-tight text-[#251052]">
                {st.full_name}
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#6b5e7b]">
              {st.class_name} • {st.department} • Roll No: {st.roll_number}
            </p>
          </div>

          {st.verification_status === "verified" && (
            <Badge tone="success">
              <CheckCircle2 className="h-3.5 w-3.5" />
              ID Verified
            </Badge>
          )}
          {st.verification_status === "pending" && (
            <Badge tone="warning">
              <Clock className="h-3.5 w-3.5" />
              Registered — Verify at Coupon Desk
            </Badge>
          )}
          {st.verification_status === "rejected" && (
            <Badge tone="danger">
              <ShieldAlert className="h-3.5 w-3.5" />
              Rejected
            </Badge>
          )}
        </div>

        {st.verification_status === "pending" && (
          <div className="mt-3 rounded-2xl border border-[#d99b00]/30 bg-[#fff4d1]/70 px-3.5 py-2.5 text-xs text-[#6d4800]">
            You&apos;re registered and can submit song requests or request a
            selfie entry right away. Your physical college ID will be checked
            when you pay coupons at the desk.
          </div>
        )}

        {st.verification_status === "rejected" && (
          <div className="mt-3 rounded-2xl border border-[#ee4d48]/30 bg-[#fde8e8] px-3.5 py-2.5 text-xs text-[#a3221e]">
            Verification rejected
            {st.rejection_reason ? `: ${st.rejection_reason}` : "."} Please
            check with the verification desk.
          </div>
        )}
      </Card>
    );
  }

  if (eventStatus !== "live") {
    return (
      <Card className="p-5">
        <h2 className="font-[family-name:var(--font-display)] font-bold tracking-tight text-[#251052]">
          Student Registration Closed
        </h2>
        <p className="mt-1 text-sm text-[#554472]">
          Student registration is only available while the event is live. You can
          still browse the public gallery and leaderboard.
        </p>
      </Card>
    );
  }

  if (hideRegistrationWhenSignedOut) {
    return null;
  }

  return (
    <Card className="p-5">
      <div className="mb-4">
        <h2 className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight text-[#251052]">
          Student Registration &amp; ID Check
        </h2>
        <p className="mt-1 text-sm text-[#554472]">
          Register once with your college details to submit song requests and
          enter the selfie contest. Your physical ID will be checked when you
          pay coupons at the desk.
        </p>
      </div>

      {error && (
        <div className="mb-4 rounded-2xl border border-[#ee4d48]/30 bg-[#fde8e8] px-3.5 py-2.5 text-sm text-[#a3221e]">
          {error}
        </div>
      )}

      <form onSubmit={handleRegister} className="grid gap-3.5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="fullName">Full Name</Label>
          <Input
            id="fullName"
            required
            placeholder="e.g. Aarav Deshmukh"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </div>

        <div>
          <Label htmlFor="rollNumber">Roll Number</Label>
          <Input
            id="rollNumber"
            required
            placeholder="e.g. HG-204"
            value={rollNumber}
            onChange={(e) => setRollNumber(e.target.value)}
          />
        </div>

        <div>
          <Label htmlFor="phone">Mobile Number</Label>
          <Input
            id="phone"
            type="tel"
            required
            placeholder="10-digit or +91..."
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>

        <div className="sm:col-span-2">
          <Label htmlFor="collegeName">College Name</Label>
          <Input
            id="collegeName"
            required
            value={collegeName}
            onChange={(e) => setCollegeName(e.target.value)}
          />
        </div>

        <div>
          <Label htmlFor="department">Department / Stream</Label>
          <Input
            id="department"
            required
            placeholder="e.g. Science / Commerce / Arts"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
          />
        </div>

        <div>
          <Label htmlFor="className">Class / Division</Label>
          <Input
            id="className"
            required
            placeholder="e.g. 12th Sci-A"
            value={className}
            onChange={(e) => setClassName(e.target.value)}
          />
        </div>

        <div className="sm:col-span-2 pt-1">
          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? "Submitting..." : "Register & Get Verification Pass"}
          </Button>
          <p className="mt-2 text-center text-xs text-[#6b5e7b]">
            Lost your browser session later? Ask an admin at the verification
            desk for a recovery QR link.
          </p>
        </div>
      </form>
    </Card>
  );
}
