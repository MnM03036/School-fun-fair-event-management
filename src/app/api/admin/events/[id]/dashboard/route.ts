import { NextResponse } from "next/server";
import { getFestRepository } from "@/lib/data";
import { handleApiError, requireAdminRole } from "@/lib/auth/guards";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: eventId } = await params;
    const admin = await requireAdminRole(eventId, [
      "super_admin",
      "verification_admin",
      "dj_operator",
      "moderator",
    ]);

    const url = new URL(req.url);
    const studentStatus = url.searchParams.get("studentStatus") ?? "all";
    const studentQuery = url.searchParams.get("q") ?? "";
    const songStatus = url.searchParams.get("songStatus") ?? "all";

    const repo = getFestRepository();
    const [
      event,
      stats,
      students,
      songRequests,
      selfieAuthorizations,
      selfies,
      winners,
      auditLogs,
      roles,
    ] = await Promise.all([
      repo.getEventById(eventId),
      repo.getAdminOverviewStats(eventId),
      repo.listStudentsForAdmin(eventId, studentStatus, studentQuery),
      repo.listSongRequestsForAdmin(eventId, songStatus),
      repo.listSelfieAuthorizationsForAdmin(eventId),
      repo.listSelfiesForModeration(eventId),
      repo.getWinners(eventId),
      repo.listAuditLogs(eventId, 80),
      admin.roles.includes("super_admin")
        ? repo.listEventRoles(eventId)
        : Promise.resolve([]),
    ]);

    return NextResponse.json({
      admin,
      event,
      stats,
      students,
      songRequests,
      selfieAuthorizations,
      selfies,
      winners,
      auditLogs,
      roles,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
