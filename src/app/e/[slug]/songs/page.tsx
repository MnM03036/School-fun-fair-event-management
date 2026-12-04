import { notFound } from "next/navigation";
import { getFestRepository } from "@/lib/data";
import { EventShell } from "@/components/fest/EventShell";
import { SongsClient } from "@/components/fest/SongsClient";

export const dynamic = "force-dynamic";

export default async function EventSongsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = await getFestRepository().getPublicEventState(slug);
  if (!event) notFound();

  return (
    <EventShell initialEvent={event}>
      <SongsClient event={event} />
    </EventShell>
  );
}
