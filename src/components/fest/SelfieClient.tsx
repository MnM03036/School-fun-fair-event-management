"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Camera,
  CheckCircle2,
  Clock,
  ImagePlus,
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

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MiB

async function prepareImageForUpload(
  file: File
): Promise<{ blob: Blob; filename: string }> {
  if (
    ALLOWED_IMAGE_TYPES.has(file.type) &&
    file.size > 0 &&
    file.size <= MAX_IMAGE_BYTES
  ) {
    return { blob: file, filename: file.name || "selfie.jpg" };
  }

  if (!file.type.startsWith("image/") && !ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error("Unsupported image type. Please choose a JPEG, PNG, or WebP image.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error("Could not read this image file. Please try JPEG, PNG, or WebP."));
      el.src = objectUrl;
    });

    const attempts: Array<{ maxDim: number; quality: number }> = [
      { maxDim: 1600, quality: 0.86 },
      { maxDim: 1080, quality: 0.76 },
    ];

    for (const { maxDim, quality } of attempts) {
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
      const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("Unable to process image in this browser.");
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality)
      );
      if (blob && blob.size > 0 && blob.size <= MAX_IMAGE_BYTES) {
        return { blob, filename: "selfie.jpg" };
      }
    }

    throw new Error("Image is still larger than 12 MB after compression. Please pick a smaller photo.");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function SelfieClient({ event }: SelfieClientProps) {
  const [me, setMe] = useState<StudentMePayload | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Live camera & file upload capture state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const capturedUrlRef = useRef<string | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [capturedFilename, setCapturedFilename] = useState("selfie.jpg");
  const [captureSource, setCaptureSource] = useState<"camera" | "upload">("camera");
  const [preparingFile, setPreparingFile] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);

  const updatePreviewUrl = (nextUrl: string | null) => {
    if (capturedUrlRef.current) {
      URL.revokeObjectURL(capturedUrlRef.current);
    }
    capturedUrlRef.current = nextUrl;
    setCapturedUrl(nextUrl);
  };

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
      if (capturedUrlRef.current) {
        URL.revokeObjectURL(capturedUrlRef.current);
      }
    };
  }, []);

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
        setCaptureSource("camera");
        setCapturedFilename("selfie.jpg");
        setCapturedBlob(blob);
        updatePreviewUrl(URL.createObjectURL(blob));
        stopCamera();
      },
      "image/jpeg",
      0.86
    );
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (me?.selfieAuthorization?.status !== "ready_for_capture" || !me.captureTicket) {
      return;
    }

    setError(null);
    setCameraError(null);
    setPreparingFile(true);
    try {
      stopCamera();
      const { blob, filename } = await prepareImageForUpload(file);
      setCaptureSource("upload");
      setCapturedFilename(filename);
      setCapturedBlob(blob);
      updatePreviewUrl(URL.createObjectURL(blob));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not process selected image. Please use JPEG, PNG, or WebP."
      );
    } finally {
      setPreparingFile(false);
    }
  }

  function handleRetake() {
    updatePreviewUrl(null);
    setCapturedBlob(null);
    if (captureSource === "camera") {
      void startCamera();
    }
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
    if (
      !capturedBlob ||
      !me?.selfieAuthorization?.id ||
      me.selfieAuthorization.status !== "ready_for_capture" ||
      !me.captureTicket
    ) {
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const form = new FormData();
      form.append("authorizationId", me.selfieAuthorization.id);
      form.append("captureToken", me.captureTicket);
      form.append("image", capturedBlob, capturedFilename);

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

  const canParticipate =
    Boolean(me?.signedIn && me.student?.verification_status !== "rejected");
  const auth = me?.selfieAuthorization;
  const submittedSelfie = me?.selfie;
  const captureUnlocked =
    auth?.status === "ready_for_capture" && Boolean(me?.captureTicket);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-extrabold tracking-tight text-[#251052]">
            {event.contest_title}
          </h2>
          <p className="text-sm text-[#554472]">
            One selfie per student. Published selfies go straight to the public
            gallery for voting!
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

      {canParticipate && (
        <Card className="p-5">
          {error && (
            <div className="mb-4 rounded-2xl border border-[#ee4d48]/30 bg-[#fde8e8] px-3.5 py-2.5 text-sm text-[#a3221e]">
              {error}
            </div>
          )}

          {/* Already submitted */}
          {(submittedSelfie || uploadSuccess) && (
            <div className="space-y-4">
              {submittedSelfie?.status === "removed" ? (
                <div className="rounded-2xl border border-[#ee4d48]/30 bg-[#fde8e8] p-4 text-sm text-[#a3221e]">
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
                <div className="rounded-2xl border border-[#2f7d44]/25 bg-[#e7f5ea] p-4 text-[#205e32]">
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="h-5 w-5 text-[#2f7d44]" />
                    Your Selfie is Published!
                  </div>
                  <p className="mt-1 text-sm text-[#205e32]">
                    Your entry is now live in the public gallery and eligible for
                    voting.
                  </p>
                  <Link
                    href={`/e/${event.slug}/gallery`}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#2f7d44] px-4 py-2 text-xs font-semibold text-white shadow-[0_2px_0_0_#194927] transition-all hover:bg-[#256637]"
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
                <div className="rounded-2xl border border-[#3b1d7a]/15 bg-[#f6efe5]/70 px-4 py-3 text-sm text-[#554472]">
                  Selfie contest submissions are currently closed.
                </div>
              ) : !auth || auth.status === "rejected" || auth.status === "expired" ? (
                <div className="space-y-4">
                  {auth?.status === "rejected" && (
                    <div className="rounded-2xl border border-[#ee4d48]/30 bg-[#fde8e8] px-3.5 py-2.5 text-xs text-[#a3221e]">
                      Previous request rejected
                      {auth.rejection_reason ? `: ${auth.rejection_reason}` : "."}
                    </div>
                  )}
                  <div className="rounded-2xl border border-[#3b1d7a]/15 bg-[#f6efe5]/70 p-4 text-xs leading-relaxed text-[#554472]">
                    <strong className="text-[#251052]">Contest Notice:</strong>{" "}
                    Request your selfie slot below, then pay your coupons and
                    show your college ID at the desk to unlock live camera or
                    photo upload. Your full name, class, and selfie will be
                    publicly visible in the gallery and post-event archive.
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
                <div className="rounded-2xl border border-[#d99b00]/30 bg-[#fff4d1]/70 p-4 text-[#6d4800]">
                  <div className="flex items-center gap-2 font-bold">
                    <Clock className="h-5 w-5 text-[#6d4800]" />
                    Waiting for Coupon Approval
                  </div>
                  <p className="mt-1.5 text-sm text-[#6d4800]">
                    Please hand{" "}
                    <strong>{auth.coupons_required_snapshot} physical coupons</strong>{" "}
                    and show your college ID at the desk. Camera &amp; photo
                    upload will unlock here automatically once approved.
                  </p>
                </div>
              ) : auth.status === "ready_for_capture" ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2f7d44]/25 bg-[#e7f5ea] px-3.5 py-2.5 text-xs text-[#205e32]">
                    {captureUnlocked ? (
                      <span className="font-semibold">
                        Coupon Accepted — Camera &amp; Upload Unlocked!
                      </span>
                    ) : (
                      <span className="font-semibold text-[#6d4800]">
                        Ticket expired — ask desk to re-authorize.
                      </span>
                    )}
                  </div>

                  {cameraError && (
                    <div className="rounded-2xl border border-[#ee4d48]/30 bg-[#fde8e8] px-3.5 py-2.5 text-xs text-[#a3221e]">
                      {cameraError}
                    </div>
                  )}

                  {captureUnlocked && !cameraActive && !capturedUrl && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Button onClick={startCamera} className="w-full" size="lg">
                        <Camera className="h-5 w-5" />
                        Open Live Camera
                      </Button>

                      <div>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          capture="user"
                          onChange={handleFileSelected}
                          className="hidden"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="lg"
                          className="w-full"
                          disabled={preparingFile}
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <ImagePlus className="h-5 w-5" />
                          {preparingFile
                            ? "Preparing Photo..."
                            : "Take Photo / Upload Image"}
                        </Button>
                      </div>
                    </div>
                  )}

                  {captureUnlocked && cameraActive && (
                    <div className="space-y-3">
                      <div className="overflow-hidden rounded-2xl border border-[#3b1d7a]/15 bg-[#251052]">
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

                  {captureUnlocked && capturedUrl && (
                    <div className="space-y-3">
                      <div className="overflow-hidden rounded-2xl border border-[#3b1d7a]/15 bg-[#251052]">
                        <img
                          src={capturedUrl}
                          alt="Selfie preview"
                          className="aspect-[3/4] w-full object-cover sm:aspect-[4/3]"
                        />
                      </div>
                      <p className="text-center text-xs text-[#6b5e7b]">
                        Preview your photo. Once submitted, it cannot be changed.
                      </p>
                      <div className="grid grid-cols-2 gap-3">
                        <Button
                          variant="outline"
                          onClick={handleRetake}
                          disabled={uploading}
                        >
                          <RefreshCw className="h-4 w-4" />
                          {captureSource === "camera" ? "Retake" : "Change Photo"}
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
