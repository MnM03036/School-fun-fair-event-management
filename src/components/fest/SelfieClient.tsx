"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Camera,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldAlert,
  Ticket,
  Upload,
} from "lucide-react";
import type { PublicEventState } from "@/lib/types";
import { Badge, Button, Card } from "@/components/ui";
import { StudentGateCard, type StudentMePayload } from "./StudentGateCard";

interface SelfieClientProps {
  event: PublicEventState;
}

export function SelfieClient({ event }: SelfieClientProps) {
  const [me, setMe] = useState<StudentMePayload | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Live camera capture state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
      if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    };
  }, [capturedUrl]);

  async function startCamera() {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Camera access is not supported in this browser. Open this link in Chrome or Safari over HTTPS."
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 1080 },
          height: { ideal: 1350 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setCameraError(
        "Camera permission was denied or unavailable. Allow camera access in your browser settings and try again."
      );
    }
  }

  function handleCaptureFrame() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const targetW = Math.round(video.videoWidth * scale);
    const targetH = Math.round(video.videoHeight * scale);

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Mirror horizontally to match front-facing preview
    ctx.translate(targetW, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, targetW, targetH);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        if (capturedUrl) URL.revokeObjectURL(capturedUrl);
        setCapturedBlob(blob);
        setCapturedUrl(URL.createObjectURL(blob));
        stopCamera();
      },
      "image/jpeg",
      0.86
    );
  }

  function handleRetake() {
    if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    setCapturedUrl(null);
    setCapturedBlob(null);
    void startCamera();
  }

  async function handleRequestAuth() {
    setError(null);
    setRequesting(true);
    try {
      const res = await fetch("/api/student/selfie-authorizations", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not request selfie authorization");
      } else {
        const meRes = await fetch(
          `/api/student/me?slug=${encodeURIComponent(event.slug)}`,
          { cache: "no-store" }
        );
        if (meRes.ok) setMe(await meRes.json());
      }
    } catch {
      setError("Network error while requesting selfie entry.");
    } finally {
      setRequesting(false);
    }
  }

  async function handleUploadFinal() {
    if (!capturedBlob || !me?.selfieAuthorization?.id || !me.captureTicket) return;
    setError(null);
    setUploading(true);
    try {
      const form = new FormData();
      form.append("authorizationId", me.selfieAuthorization.id);
      form.append("captureToken", me.captureTicket);
      form.append("image", capturedBlob, "selfie.jpg");

      const res = await fetch("/api/student/selfies", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not upload selfie");
      } else {
        setUploadSuccess(true);
        const meRes = await fetch(
          `/api/student/me?slug=${encodeURIComponent(event.slug)}`,
          { cache: "no-store" }
        );
        if (meRes.ok) setMe(await meRes.json());
      }
    } catch {
      setError("Network error uploading selfie. Please retry.");
    } finally {
      setUploading(false);
    }
  }

  const isVerified = me?.signedIn && me.student?.verification_status === "verified";
  const auth = me?.selfieAuthorization;
  const submittedSelfie = me?.selfie;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold text-slate-900">
            {event.contest_title}
          </h2>
          <p className="text-sm text-slate-600">
            One live-camera selfie per student. Published selfies go straight to
            the public gallery for voting!
          </p>
        </div>
        <Badge tone="indigo">
          <Ticket className="h-3.5 w-3.5" />
          {event.selfie_coupon_cost} coupons required
        </Badge>
      </div>

      <StudentGateCard
        eventSlug={event.slug}
        defaultCollegeName={event.college_name}
        eventStatus={event.status}
        onStatusLoaded={setMe}
      />

      {isVerified && (
        <Card className="p-5">
          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
              {error}
            </div>
          )}

          {/* Already submitted */}
          {(submittedSelfie || uploadSuccess) && (
            <div className="space-y-4">
              {submittedSelfie?.status === "removed" ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
                  <div className="flex items-center gap-2 font-bold">
                    <ShieldAlert className="h-4 w-4" />
                    Selfie Removed by Moderator
                  </div>
                  <p className="mt-1 text-xs">
                    {submittedSelfie.removal_reason ||
                      "This entry was removed from the contest."}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    Your Selfie is Published!
                  </div>
                  <p className="mt-1 text-sm text-emerald-800">
                    Your entry is now live in the public gallery and eligible for
                    voting.
                  </p>
                  <Link
                    href={`/e/${event.slug}/gallery`}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    View in Public Gallery →
                  </Link>
                </div>
              )}
            </div>
          )}

          {/* Not yet submitted */}
          {!submittedSelfie && !uploadSuccess && (
            <>
              {!event.activities.selfieOpen ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                  Selfie contest submissions are currently closed.
                </div>
              ) : !auth || auth.status === "rejected" || auth.status === "expired" ? (
                <div className="space-y-4">
                  {auth?.status === "rejected" && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                      Previous request rejected
                      {auth.rejection_reason ? `: ${auth.rejection_reason}` : "."}
                    </div>
                  )}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
                    <strong className="text-slate-800">Contest Notice:</strong>{" "}
                    Only live camera capture is allowed (no gallery uploads). Your
                    full name, class, and selfie will be publicly visible in the
                    gallery and post-event archive.
                  </div>
                  <Button
                    onClick={handleRequestAuth}
                    disabled={requesting}
                    className="w-full"
                  >
                    <Camera className="h-4 w-4" />
                    {requesting
                      ? "Requesting..."
                      : `Request Camera Unlock (${event.selfie_coupon_cost} Coupons)`}
                  </Button>
                </div>
              ) : auth.status === "requested" ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
                  <div className="flex items-center gap-2 font-bold">
                    <Clock className="h-5 w-5 text-amber-600" />
                    Waiting for Coupon Approval
                  </div>
                  <p className="mt-1.5 text-sm text-amber-900">
                    Please hand{" "}
                    <strong>{auth.coupons_required_snapshot} physical coupons</strong>{" "}
                    to the verification desk. Your camera will unlock here
                    automatically once approved.
                  </p>
                </div>
              ) : auth.status === "ready_for_capture" ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                    <span className="font-semibold">
                      Camera unlocked! Capture and submit your one final selfie.
                    </span>
                    {!me?.captureTicket && (
                      <span className="text-amber-700">
                        Ticket expired — ask desk to re-authorize.
                      </span>
                    )}
                  </div>

                  {cameraError && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                      {cameraError}
                    </div>
                  )}

                  {!cameraActive && !capturedUrl && me?.captureTicket && (
                    <Button onClick={startCamera} className="w-full" size="lg">
                      <Camera className="h-5 w-5" />
                      Open Live Camera
                    </Button>
                  )}

                  {cameraActive && (
                    <div className="space-y-3">
                      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-black">
                        <video
                          ref={videoRef}
                          playsInline
                          muted
                          className="aspect-[3/4] w-full -scale-x-100 object-cover sm:aspect-[4/3]"
                        />
                      </div>
                      <Button
                        onClick={handleCaptureFrame}
                        className="w-full"
                        size="lg"
                      >
                        <Camera className="h-5 w-5" />
                        Take Photo
                      </Button>
                    </div>
                  )}

                  {capturedUrl && (
                    <div className="space-y-3">
                      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-black">
                        <img
                          src={capturedUrl}
                          alt="Selfie preview"
                          className="aspect-[3/4] w-full object-cover sm:aspect-[4/3]"
                        />
                      </div>
                      <p className="text-center text-xs text-slate-500">
                        Preview your photo. Once submitted, it cannot be changed.
                      </p>
                      <div className="grid grid-cols-2 gap-3">
                        <Button
                          variant="outline"
                          onClick={handleRetake}
                          disabled={uploading}
                        >
                          <RefreshCw className="h-4 w-4" />
                          Retake
                        </Button>
                        <Button
                          variant="success"
                          onClick={handleUploadFinal}
                          disabled={uploading}
                        >
                          <Upload className="h-4 w-4" />
                          {uploading ? "Publishing..." : "Submit Final Selfie"}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </>
          )}
        </Card>
      )}
    </div>
  );
}
