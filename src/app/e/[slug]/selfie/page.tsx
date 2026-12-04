import { notFound } from "next/navigation";
import { getFestRepository } from "@/lib/data";
import { EventShell } from "@/components/fest/EventShell";
import { SelfieClient } from "@/components/fest/SelfieClient";

export const dynamic = "force-dynamic";

export default async function EventSelfiePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = await getFestRepository().getPublicEventState(slug);
  if (!event) notFound();

  return (
    <EventShell initialEvent={event}>
      <SelfieClient event={event} />
    </EventShell>
  );
}
