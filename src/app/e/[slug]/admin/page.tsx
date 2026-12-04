import { notFound } from "next/navigation";
import { getFestRepository } from "@/lib/data";
import { getEnv } from "@/lib/env";
import { AdminDashboardClient } from "@/components/staff/AdminDashboardClient";

export const dynamic = "force-dynamic";

export default async function EventAdminPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = await getFestRepository().getEventBySlug(slug);
  if (!event) notFound();

  return (
    <AdminDashboardClient
      eventId={event.id}
      eventSlug={event.slug}
      isMockMode={getEnv().isMockMode}
    />
  );
}
