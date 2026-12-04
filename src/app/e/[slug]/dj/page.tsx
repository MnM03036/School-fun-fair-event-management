import { notFound } from "next/navigation";
import { getFestRepository } from "@/lib/data";
import { getEnv } from "@/lib/env";
import { DjDashboardClient } from "@/components/staff/DjDashboardClient";

export const dynamic = "force-dynamic";

export default async function EventDjPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = await getFestRepository().getEventBySlug(slug);
  if (!event) notFound();

  return (
    <DjDashboardClient
      eventId={event.id}
      eventSlug={event.slug}
      isMockMode={getEnv().isMockMode}
    />
  );
}
