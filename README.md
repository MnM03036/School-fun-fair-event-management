# Fun Fair — Hillgreen High School and Jr. College

Mobile-first Campus Fest web application built with **Next.js App Router (TypeScript)**, **Tailwind CSS**, **Supabase (PostgreSQL, Auth, Storage)**, and **Upstash Redis** (with clean local development fallbacks).

## Features

- **Public & Student Portal (`/e/fun-fair`)**
  - **Student Registration & Physical ID Verification:** Students register once with roll number, class, department, and phone; `HttpOnly` cookie holds an opaque session token whose SHA-256 hash is stored in `student_sessions`.
  - **Song Requests (`/e/fun-fair/songs`):** Verified students submit requests (`1 coupon` default) and track their personal timeline (`Submitted` → `Approved` → `In queue` → `Currently playing` → `Played` / `Rejected` / `Skipped`) without exposing the full upcoming queue.
  - **Selfie Contest (`/e/fun-fair/selfie`):** Verified students request authorization (`2 coupons` default). After physical coupon approval, a short-lived one-time capture ticket unlocks the live front-facing camera (`getUserMedia`, no file upload picker) and uploads to the private `event-selfies` bucket.
  - **Public Gallery & Phone OTP Voting (`/e/fun-fair/gallery`):** Paginated gallery showing only contestant name, class, photo, and vote counts (never roll numbers or phone numbers). Students, teachers, and visitors verify their phone via OTP and cast 1 active vote per event.
  - **Leaderboard & Top-5 Winners (`/e/fun-fair/leaderboard`):** Live ranked leaderboard with deterministic tie-breaking (vote count DESC, earlier submission ASC, selfie UUID ASC) and finalized Top-5 snapshot.
- **Admin Dashboard (`/e/fun-fair/admin`)**
  - Overview metrics, student ID verification + **Session Recovery Link & QR Code**, song coupon collection/approval, selfie camera unlock, gallery moderation (removing a selfie voids its votes and invalidates any finalized winner snapshot), event configuration/scheduling/archiving, Top-5 finalization, staff role assignments, and audit logs.
- **DJ Console (`/e/fun-fair/dj`)**
  - Currently playing deck, searchable approved queue, queue reordering (`reorder_song_queue`), and Play / Mark Played / Skip / Reject controls.

## Quick Start (Local Dev Fallback Mode)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` (leave Supabase/Upstash blank to run in local dev fallback mode):
   ```bash
   cp .env.example .env.local
   ```
3. Start the dev server:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000` (redirects to `/e/fun-fair`).
   - **Dev Admin/DJ Logins:**
     - Super Admin: `admin@hillgreen.edu` / `admin1234`
     - Verifier: `verifier@hillgreen.edu` / `verify1234`
     - DJ Operator: `dj@hillgreen.edu` / `dj1234`
   - **Dev Voter OTP:** Enter any 10-digit Indian mobile number (normalized to `+91...`) and use OTP `123456`.

## Production Setup (Supabase + Upstash + Vercel)

1. Run the SQL files in `supabase/migrations/` in numerical order (`0001` → `0004`), then run `supabase/seed.sql`.
   - Note: `0003_workflow_functions.sql` (`cast_vote`) normalizes `auth.users.phone` with `ltrim(..., '+')` so both `+91...` and `91...` formats stored by Supabase Auth match reliably.
2. Create a **private** Supabase Storage bucket named `event-selfies`.
3. Enable **Email + Password** auth (for staff) and **Phone OTP** with an Indian DLT-compliant SMS provider (for voters) in Supabase Auth.
4. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_SESSION_SECRET`, and optionally `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` in `.env.local` or Vercel environment variables, and set `DEV_MOCK_MODE=false`.
5. Run the pre-event load test against your staging URL:
   ```bash
   node scripts/load-test.mjs https://your-app.vercel.app/api/events/fun-fair 200 1500
   ```
