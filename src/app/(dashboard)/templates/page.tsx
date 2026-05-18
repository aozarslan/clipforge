/**
 * Project Templates page — manage reusable playbooks.
 *
 * Each template stores: language + subtitle style + duration + hashtag seed +
 * optional prompt overrides. At /new the user can pick one to apply.
 */

import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import TemplatesClient, { type Template } from "./TemplatesClient";

export const metadata = {
  title: "Şablonlar — ClipForge",
  description:
    "Tekrar tekrar aynı ayarları yapmaya son. Bir kez kaydet, her yeni projede uygula.",
};

export const dynamic = "force-dynamic";

export default async function TemplatesPage() {
  const user = await requireAuth();
  const templates = await prisma.projectTemplate.findMany({
    where: { userId: user.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      name: true,
      outputLanguage: true,
      subtitleStyle: true,
      targetDuration: true,
      hashtagSeed: true,
      promptOverrides: true,
      isDefault: true,
      createdAt: true,
    },
  });

  const initial: Template[] = templates.map((t) => ({
    id: t.id,
    name: t.name,
    outputLanguage: t.outputLanguage,
    subtitleStyle: t.subtitleStyle,
    targetDuration: t.targetDuration,
    hashtagSeed: t.hashtagSeed,
    promptOverrides: (t.promptOverrides as Record<string, unknown> | null) ?? null,
    isDefault: t.isDefault,
    createdAt: t.createdAt.toISOString(),
  }));

  return <TemplatesClient initialTemplates={initial} />;
}
