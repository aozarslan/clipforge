/**
 * Content Calendar — month grid for scheduling clip publishes.
 *
 * Loads every clip the user owns (limited to recent 200) with relevant fields,
 * passes to the client component which renders a draggable month grid.
 *
 * Why server-side prefetch? Because a calendar inherently needs context across
 * many clips/projects — round-trip-per-cell would be wasteful. 200 cap keeps
 * payload under ~50KB.
 */

import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import CalendarClient, { type CalendarClip } from "./CalendarClient";

export const metadata = {
  title: "İçerik Takvimi — ClipForge",
  description:
    "Kliplerini yayın günlerine sürükle bırak. AI önerileriyle birlikte en iyi gönderim saatlerini planla.",
};

export const dynamic = "force-dynamic";

const MAX_CLIPS = 200;

export default async function CalendarPage() {
  const user = await requireAuth();

  const clips = await prisma.clip.findMany({
    where: {
      project: { userId: user.id },
      status: "READY",
    },
    orderBy: [
      { scheduledFor: "asc" },
      { createdAt: "desc" },
    ],
    take: MAX_CLIPS,
    select: {
      id: true,
      title: true,
      thumbnailKey: true,
      viralScore: true,
      duration: true,
      scheduledFor: true,
      scheduledPlatform: true,
      publishedAt: true,
      createdAt: true,
      project: {
        select: { id: true, title: true },
      },
    },
  });

  // Serialize Dates to ISO so they cross the boundary.
  const serialized: CalendarClip[] = clips.map((c) => ({
    id: c.id,
    title: c.title,
    thumbnailKey: c.thumbnailKey,
    viralScore: c.viralScore,
    duration: c.duration,
    scheduledFor: c.scheduledFor?.toISOString() ?? null,
    scheduledPlatform: c.scheduledPlatform,
    publishedAt: c.publishedAt?.toISOString() ?? null,
    createdAt: c.createdAt.toISOString(),
    projectId: c.project.id,
    projectTitle: c.project.title,
  }));

  return <CalendarClient initialClips={serialized} />;
}
