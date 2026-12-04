import { notFound } from "next/navigation";
import { getFestRepository } from "@/lib/data";
import { EventShell } from "@/components/fest/EventShell";
import { GalleryClient } from "@/components/fest/GalleryClient";

export const dynamic = "force-dynamic";

export default async function EventGalleryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ vote?: string }>;
}) {
  const { slug } = await params;
  const { vote } = await searchParams;
  const repo = getFestRepository();
  const event = await repo.getPublicEventState(slug);
  if (!event) notFound();

  const { items, total } = await repo.listGallery(event.id, 1, 12);

  return (
    <EventShell initialEvent={event}>
      <GalleryClient
        event={event}
        initialItems={items}
        initialTotal={total}
        openVoteModalInitially={vote === "1"}
      />
    </EventShell>
  );
}
