import { notFound } from "next/navigation";
import { getFestRepository } from "@/lib/data";
import { EventShell } from "@/components/fest/EventShell";
import { HomeHub } from "@/components/fest/HomeHub";

export const dynamic = "force-dynamic";

export default async function EventHomePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const repo = getFestRepository();
  const event = await repo.getPublicEventState(slug);
  if (!event) notFound();

  const winners = event.winners_finalized
    ? await repo.getWinners(event.id)
    : [];

  return (
    <EventShell initialEvent={event}>
      <HomeHub event={event} winners={winners} />
    </EventShell>
  );
}
