import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getPublicUrl } from "@/lib/r2";
import ProjectClient from "./ProjectClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const project = await prisma.project.findUnique({
    where: { id },
    select: { title: true },
  });
  return { title: `${project?.title ?? "Project"} — ClipForge` };
}

export default async function ProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireAuth(`/project/${id}`);

  const project = await prisma.project.findFirst({
    where: { id, userId: user.id },
    include: {
      clips: {
        orderBy: { viralScore: "desc" },
        select: {
          id: true,
          startTime: true,
          endTime: true,
          duration: true,
          title: true,
          viralScore: true,
          status: true,
          caption: true,
          hook: true,
          hashtags: true,
          thumbnailKey: true,
          fileKey: true,
          tiktokReady: true,
          reelsReady: true,
          shortsReady: true,
        },
      },
    },
  });

  if (!project) notFound();

  // Resolve public thumbnail URLs server-side (no auth needed for thumbnails)
  const clipsWithUrls = project.clips.map((clip) => ({
    ...clip,
    thumbnailUrl: clip.thumbnailKey
      ? tryPublicUrl(clip.thumbnailKey)
      : null,
  }));

  return (
    <ProjectClient
      project={{
        id: project.id,
        title: project.title,
        status: project.status,
        progress: project.progress,
        errorMessage: project.errorMessage,
        duration: project.duration,
        createdAt: project.createdAt.toISOString(),
      }}
      clips={clipsWithUrls.map((clip) => ({
        ...clip,
        caption: (clip.caption ?? null) as import("./types").ClipCaption | null,
        hook: (clip.hook ?? null) as import("./types").ClipHook | null,
        hashtags: clip.hashtags as string[],
      }))}
    />
  );
}

function tryPublicUrl(key: string): string | null {
  try {
    return getPublicUrl(key);
  } catch {
    return null;
  }
}
