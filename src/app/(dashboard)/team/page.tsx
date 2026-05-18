/**
 * Team Workspace page.
 *
 * Shows the user's team (if any), members, pending invites. AGENCY-only —
 * users on lower plans see an upsell.
 */

import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import TeamClient, { type TeamData } from "./TeamClient";

export const metadata = {
  title: "Takım — ClipForge",
  description:
    "Editörlerini davet et, ortak kredi havuzundan birlikte içerik üret.",
};

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const user = await requireAuth();

  // Plan check
  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { plan: true },
  });

  const isAgency = dbUser?.plan === "AGENCY";

  // Find team where user is owner OR member
  const ownedTeam = await prisma.team.findFirst({
    where: { ownerId: user.id },
    select: {
      id: true,
      name: true,
      creditsLimit: true,
      creditsUsed: true,
      createdAt: true,
    },
  });

  const membership = ownedTeam
    ? null
    : await prisma.teamMembership.findFirst({
        where: { userId: user.id },
        select: {
          role: true,
          team: {
            select: {
              id: true,
              name: true,
              creditsLimit: true,
              creditsUsed: true,
              createdAt: true,
            },
          },
        },
      });

  const team = ownedTeam ?? membership?.team ?? null;
  const role = (ownedTeam
    ? "owner"
    : membership?.role ?? null) as TeamData["role"];

  let members: TeamData["members"] = [];
  let invites: TeamData["invites"] = [];

  if (team) {
    const [m, inv] = await Promise.all([
      prisma.teamMembership.findMany({
        where: { teamId: team.id },
        orderBy: { joinedAt: "asc" },
        select: { id: true, userId: true, role: true, joinedAt: true },
      }),
      prisma.teamInvite.findMany({
        where: { teamId: team.id, acceptedAt: null },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          email: true,
          role: true,
          token: true,
          expiresAt: true,
          createdAt: true,
        },
      }),
    ]);

    const userIds = m.map((x) => x.userId);
    const users = userIds.length
      ? await prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, email: true, name: true, avatarUrl: true },
        })
      : [];
    const map = new Map(users.map((u) => [u.id, u]));

    members = m.map((x) => ({
      id: x.id,
      userId: x.userId,
      role: x.role,
      joinedAt: x.joinedAt.toISOString(),
      email: map.get(x.userId)?.email ?? "",
      name: map.get(x.userId)?.name ?? null,
      avatarUrl: map.get(x.userId)?.avatarUrl ?? null,
    }));
    invites = inv.map((x) => ({
      id: x.id,
      email: x.email,
      role: x.role,
      token: x.token,
      expiresAt: x.expiresAt.toISOString(),
      createdAt: x.createdAt.toISOString(),
    }));
  }

  const initial: TeamData = {
    plan: dbUser?.plan ?? "FREE",
    isAgency,
    team: team
      ? {
          id: team.id,
          name: team.name,
          creditsLimit: team.creditsLimit,
          creditsUsed: team.creditsUsed,
          createdAt: team.createdAt.toISOString(),
        }
      : null,
    role,
    members,
    invites,
  };

  return <TeamClient initial={initial} />;
}
