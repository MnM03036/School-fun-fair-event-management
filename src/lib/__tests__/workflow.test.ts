import fs from "fs";
import path from "path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { e164PhoneSchema, registerStudentSchema } from "@/lib/validation";
import { MockFestRepository } from "@/lib/data/mock-repository";
import { readRelayCaptureTicket } from "@/lib/data/helpers";

const DB_PATH = path.join(process.cwd(), ".local-dev-db.json");
const UPLOADS_DIR = path.join(process.cwd(), ".local-dev-uploads");

function resetLocalMockStorage() {
  if (fs.existsSync(DB_PATH)) fs.unlinkSync(DB_PATH);
  if (fs.existsSync(UPLOADS_DIR)) {
    fs.rmSync(UPLOADS_DIR, { recursive: true, force: true });
  }
}

describe("Validation & Normalization", () => {
  it("normalizes 10-digit Indian mobile numbers to +91 E.164", () => {
    expect(e164PhoneSchema.parse("9876543210")).toBe("+919876543210");
    expect(e164PhoneSchema.parse("09876543210")).toBe("+919876543210");
    expect(e164PhoneSchema.parse("+91 98765-43210")).toBe("+919876543210");
  });

  it("rejects invalid registration payloads", () => {
    const res = registerStudentSchema.safeParse({
      fullName: "A",
      rollNumber: "",
      collegeName: "Hillgreen",
      department: "Science",
      className: "12A",
      phone: "123",
    });
    expect(res.success).toBe(false);
  });
});

describe("Campus Fest End-to-End Workflows (Mock Repository)", () => {
  beforeEach(() => {
    resetLocalMockStorage();
  });

  afterAll(() => {
    resetLocalMockStorage();
  });

  it("enforces student verification, coupon song queueing, DJ controls, selfie capture, voting, moderation, and winners", async () => {
    const repo = new MockFestRepository();
    const event = await repo.getEventBySlug("fun-fair");
    expect(event).not.toBeNull();
    expect(event!.name).toBe("Fun Fair");
    expect(event!.college_name).toBe("Hillgreen High School and Jr. College");

    const admin = await repo.devAdminSignIn!("admin@hillgreen.edu", "admin1234");
    const dj = await repo.devAdminSignIn!("dj@hillgreen.edu", "dj1234");

    // 1. Register student & verify duplicate roll number check
    const reg = await repo.registerStudent(event!.id, {
      fullName: "Sanya Joshi",
      rollNumber: "HG-501",
      collegeName: "Hillgreen High School and Jr. College",
      department: "Science",
      className: "12th Sci-B",
      phone: "9822001122",
    });
    expect(reg.student.verification_status).toBe("pending");

    await expect(
      repo.registerStudent(event!.id, {
        fullName: "Duplicate",
        rollNumber: " hg-501 ",
        collegeName: "Hillgreen High School and Jr. College",
        department: "Science",
        className: "12th Sci-B",
        phone: "9822001123",
      })
    ).rejects.toThrow();

    // Unverified student cannot request songs
    await expect(
      repo.createSongRequest(event!.id, reg.student.id, {
        songTitle: "Blocked Song",
      })
    ).rejects.toThrow();

    // 2. Admin verifies student & issues recovery session
    const verified = await repo.verifyStudentIdentity(
      reg.student.id,
      admin.userId,
      true
    );
    expect(verified.verification_status).toBe("verified");

    const recovery = await repo.issueStudentRecoverySession(
      event!.id,
      reg.student.id,
      admin.userId
    );
    const recoveredSession = await repo.getStudentBySessionToken(
      recovery.rawToken
    );
    expect(recoveredSession?.student.id).toBe(reg.student.id);

    // 3. Song request -> approve -> DJ queue -> reorder -> play
    const song = await repo.createSongRequest(event!.id, reg.student.id, {
      songTitle: "Apna Bana Le",
      artist: "Arijit Singh",
      dedication: "Fun Fair night!",
    });
    expect(song.coupons_required_snapshot).toBe(1);

    const approvedSong = await repo.approveSongRequest(song.id, admin.userId);
    expect(approvedSong.approval_status).toBe("approved");
    expect(approvedSong.playback_status).toBe("in_queue");
    expect(approvedSong.queue_position).toBe(1);

    // Finish seeded currently playing song first, then play new song
    const djStateBefore = await repo.getDjQueue(event!.id);
    if (djStateBefore.currentlyPlaying) {
      await repo.markSongPlayed(djStateBefore.currentlyPlaying.id, dj.userId);
    }

    const playing = await repo.markSongCurrentlyPlaying(song.id, dj.userId);
    expect(playing.playback_status).toBe("currently_playing");
    const played = await repo.markSongPlayed(song.id, dj.userId);
    expect(played.playback_status).toBe("played");

    // 4. Selfie authorization -> ticket relay -> publish
    const auth = await repo.requestSelfieAuthorization(event!.id, reg.student.id);
    expect(auth.status).toBe("requested");
    expect(auth.coupons_required_snapshot).toBe(2);

    await repo.approveSelfieAuthorization(auth.id, admin.userId);
    const ticket = await readRelayCaptureTicket(auth.id);
    expect(ticket).toBeTruthy();

    const selfie = await repo.submitSelfieCapture({
      eventId: event!.id,
      studentId: reg.student.id,
      authorizationId: auth.id,
      captureToken: ticket!,
      buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
      mimeType: "image/jpeg",
      sizeBytes: 4,
    });
    expect(selfie.status).toBe("published");

    // Second selfie for same student must fail
    await expect(
      repo.requestSelfieAuthorization(event!.id, reg.student.id)
    ).rejects.toThrow();

    // 5. Voting & duplicate vote check
    const voter = await repo.devVerifyVoterOtp!(
      "+919900001111",
      "123456",
      "Prof. Mehta"
    );
    await repo.castVote({
      eventId: event!.id,
      authUserId: voter.authUserId,
      phoneE164: voter.phoneE164,
      displayName: "Prof. Mehta",
      selfieId: selfie.id,
    });

    await expect(
      repo.castVote({
        eventId: event!.id,
        authUserId: voter.authUserId,
        phoneE164: voter.phoneE164,
        displayName: "Prof. Mehta",
        selfieId: selfie.id,
      })
    ).rejects.toThrow();

    const board = await repo.listLeaderboard(event!.id);
    expect(board[0]?.vote_count).toBe(1);

    // 6. Moderator removes selfie -> vote is voided so voter can vote again
    await repo.moderateRemoveSelfie(selfie.id, admin.userId, "Off-topic photo");
    const voterStatusAfterRemoval = await repo.getVoterStatus(
      event!.id,
      voter.authUserId
    );
    expect(voterStatusAfterRemoval.votedSelfieId).toBeNull();

    // 7. Close voting & finalize winners, then archive blocks mutations
    await expect(
      repo.finalizeEventWinners(event!.id, admin.userId)
    ).rejects.toThrow("Close voting before finalizing winners");

    await repo.updateEventSettings(event!.id, admin.userId, {
      votingManualOpen: false,
      status: "archived",
    });

    await expect(
      repo.createSongRequest(event!.id, reg.student.id, {
        songTitle: "After Archive",
      })
    ).rejects.toThrow();
  });
});
