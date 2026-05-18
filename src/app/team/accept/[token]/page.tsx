/**
 * Public team-invite acceptance page.
 *
 * Flow:
 *   1) Invitee opens /team/accept/[token]
 *   2) If not signed in → redirect to /login?next=...
 *   3) If signed in but wrong email → show "wrong account" message
 *   4) Otherwise show accept button + team summary
 */

import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import AcceptClient from "./AcceptClient";

interface Props {
  params: Promise<{ token: string }>;
}

export const dynamic = "force-dynamic";

export default async function AcceptPage({ params }: Props) {
  const { token } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    redirect(`/login?next=${encodeURIComponent(`/team/accept/${token}`)}`);
  }

  const invite = await prisma.teamInvite.findUnique({
    where: { token },
    select: {
      id: true,
      email: true,
      role: true,
      acceptedAt: true,
      expiresAt: true,
      team: { select: { id: true, name: true } },
    },
  });

  const dbUser = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { email: true },
  });

  const now = new Date();
  const status:
    | { kind: "not_found" }
    | { kind: "already_accepted" }
    | { kind: "expired" }
    | { kind: "wrong_email"; expected: string; current: string }
    | { kind: "ok"; team: { name: string }; role: string } =
    !invite
      ? { kind: "not_found" }
      : invite.acceptedAt
      ? { kind: "already_accepted" }
      : invite.expiresAt < now
      ? { kind: "expired" }
      : invite.email.toLowerCase() !== (dbUser?.email ?? "").toLowerCase()
      ? {
          kind: "wrong_email",
          expected: invite.email,
          current: dbUser?.email ?? "",
        }
      : {
          kind: "ok",
          team: { name: invite.team.name },
          role: invite.role,
        };

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 p-6">
      <div className="w-full max-w-md rounded-3xl border border-zinc-800 bg-zinc-900/60 p-8 backdrop-blur">
        {status.kind === "not_found" && (
          <Outcome
            icon="🔍"
            title="Davet bulunamadı"
            message="Bu link geçersiz ya da silinmiş."
          />
        )}
        {status.kind === "already_accepted" && (
          <Outcome
            icon="✅"
            title="Davet zaten kabul edilmiş"
            message="Bu davet daha önce kullanılmış. Takımına dashboard üzerinden erişebilirsin."
          />
        )}
        {status.kind === "expired" && (
          <Outcome
            icon="⌛"
            title="Davetin süresi dolmuş"
            message="Sahip yeni bir davet göndersin."
          />
        )}
        {status.kind === "wrong_email" && (
          <Outcome
            icon="⚠️"
            title="Yanlış hesap"
            message={`Bu davet ${status.expected} için. Sen ${status.current} ile giriş yaptın. Önce diğer hesapla giriş yap.`}
          />
        )}
        {status.kind === "ok" && (
          <AcceptClient token={token} teamName={status.team.name} role={status.role} />
        )}
        <div className="mt-6 text-center text-[11px] text-zinc-600">
          <Link href="/dashboard" className="hover:text-zinc-400">
            ← Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}

function Outcome({
  icon,
  title,
  message,
}: {
  icon: string;
  title: string;
  message: string;
}) {
  return (
    <div className="text-center">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-800 text-2xl">
        {icon}
      </div>
      <h1 className="text-lg font-bold text-white">{title}</h1>
      <p className="mt-2 text-xs text-zinc-400">{message}</p>
    </div>
  );
}
