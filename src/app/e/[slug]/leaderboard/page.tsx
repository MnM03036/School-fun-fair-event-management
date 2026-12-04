import { notFound } from "next/navigation";
import { getFestRepository } from "@/lib/data";
import { EventShell } from "@/components/fest/EventShell";
import { LeaderboardClient } from "@/components/fest/LeaderboardClient";

export const dynamic = "force-dynamic";

export default async function EventLeaderboardPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const repo = getFestRepository();
  const event = await repo.getPublicEventState(slug);
  if (!event) notFound();

  const [leaderboard, winners] = await Promise.all([
    repo.listLeaderboard(event.id),
    repo.getWinners(event.id),
  ]);

  return (
    <EventShell initialEvent={event}>
      <LeaderboardClient
        event={event}
        initialLeaderboard={leaderboard}
        initialWinners={winners}
      />
    </EventShell>
  );
}
