"use client";

/**
 * Team workspace UI.
 *
 * Three states:
 *   1) Not AGENCY → upsell card pointing to /pricing
 *   2) AGENCY, no team → create-team form
 *   3) AGENCY with team → roster + pending invites + add-invite form
 *
 * The "add invite" creates a tokenized link the owner copies to the invitee.
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/providers/ToastProvider";

export interface TeamData {
  plan: string;
  isAgency: boolean;
  team: {
    id: string;
    name: string;
    creditsLimit: number;
    creditsUsed: number;
    createdAt: string;
  } | null;
  role: "owner" | "editor" | "viewer" | null;
  members: Array<{
    id: string;
    userId: string;
    role: string;
    joinedAt: string;
    email: string;
    name: string | null;
    avatarUrl: string | null;
  }>;
  invites: Array<{
    id: string;
    email: string;
    role: string;
    token: string;
    expiresAt: string;
    createdAt: string;
  }>;
}

export default function TeamClient({ initial }: { initial: TeamData }) {
  const toast = useToast();
  const router = useRouter();
  const [data, setData] = useState<TeamData>(initial);
  const [teamName, setTeamName] = useState("");
  const [creating, setCreating] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"editor" | "viewer">("editor");
  const [inviting, setInviting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function createTeam() {
    if (creating || !teamName.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: teamName.trim() }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Oluşturulamadı");
      toast.success("Takım oluşturuldu");
      router.refresh();
      setData((d) => ({
        ...d,
        team: {
          id: json.data.team.id,
          name: json.data.team.name,
          creditsLimit: json.data.team.creditsLimit,
          creditsUsed: json.data.team.creditsUsed,
          createdAt: json.data.team.createdAt,
        },
        role: "owner",
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Hata");
    } finally {
      setCreating(false);
    }
  }

  async function sendInvite() {
    if (inviting || !inviteEmail.trim()) return;
    setInviting(true);
    setError(null);
    try {
      const res = await fetch("/api/team/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: inviteEmail.trim(),
          role: inviteRole,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Davet başarısız");
      toast.success("Davet oluşturuldu");
      setInviteEmail("");
      setData((d) => ({
        ...d,
        invites: [
          {
            id: json.data.invite.id,
            email: json.data.invite.email,
            role: json.data.invite.role,
            token: json.data.invite.token,
            expiresAt: json.data.invite.expiresAt,
            createdAt: new Date().toISOString(),
          },
          ...d.invites,
        ],
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Hata");
    } finally {
      setInviting(false);
    }
  }

  function copyInviteLink(token: string) {
    const url = `${window.location.origin}/team/accept/${token}`;
    navigator.clipboard.writeText(url);
    toast.success("Davet linki kopyalandı");
  }

  const remaining = data.team
    ? Math.max(0, data.team.creditsLimit - data.team.creditsUsed)
    : 0;
  const creditPct = data.team
    ? (remaining / Math.max(1, data.team.creditsLimit)) * 100
    : 0;

  return (
    <div className="relative min-h-[calc(100vh-3.5rem)] bg-zinc-950 text-zinc-100">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 -right-32 h-80 w-80 rounded-full bg-cyan-500/8 blur-3xl" />
        <div className="absolute -bottom-32 -left-32 h-80 w-80 rounded-full bg-violet-500/8 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-5xl space-y-4 p-3 sm:space-y-6 sm:p-6">
        <motion.header
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-2"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-cyan-300">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-cyan-500" />
            </span>
            Takım Workspace
          </div>
          <h1 className="bg-gradient-to-r from-white via-cyan-100 to-violet-200 bg-clip-text text-2xl font-black tracking-tight text-transparent sm:text-3xl md:text-4xl">
            Editörlerinle ortak çalış
          </h1>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
            Takım üyeleri ortak kredi havuzundan çekiyor. Editör projeyi
            oluşturuyor, sen onaylıyorsun. Tek yerden viral fabrikası.
          </p>
        </motion.header>

        {/* Plan gate */}
        {!data.isAgency && (
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, delay: 0.1 }}
            className="overflow-hidden rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-zinc-900 to-pink-500/10 p-4 sm:p-6"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                  AGENCY plan gerekli
                </p>
                <h2 className="mt-1 text-lg font-bold text-white sm:text-xl">
                  Takım workspace, AGENCY plan&apos;ında
                </h2>
                <p className="mt-1 max-w-md text-xs text-zinc-400">
                  Çoklu kullanıcı, ortak kredi havuzu, onay akışları ve
                  detaylı analitik AGENCY plan&apos;a dahil. Bireysel
                  planlardan AGENCY&apos;e geçince mevcut projelerin
                  korunuyor.
                </p>
              </div>
              <Link
                href="/pricing"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-pink-500 px-4 py-2.5 text-sm font-bold text-white shadow shadow-amber-500/20 transition active:scale-95 hover:from-amber-400 hover:to-pink-400 sm:w-auto"
              >
                AGENCY&apos;e geç →
              </Link>
            </div>
          </motion.div>
        )}

        {data.isAgency && !data.team && (
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 sm:p-6"
          >
            <h2 className="text-sm font-bold text-white">İlk takımını oluştur</h2>
            <p className="mt-1 text-xs text-zinc-500">
              Bu workspace tüm projelerinize ortak kontrol ve kredi havuzu
              sağlar.
            </p>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <input
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="Takım adı (örn: Acme Stüdyo)"
                className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
                maxLength={80}
              />
              <button
                type="button"
                onClick={createTeam}
                disabled={creating || !teamName.trim()}
                className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-bold text-white transition active:scale-95 hover:bg-violet-500 disabled:opacity-50"
              >
                {creating ? "Oluşturuluyor…" : "Oluştur"}
              </button>
            </div>
          </motion.section>
        )}

        {data.team && (
          <>
            {/* Team overview */}
            <motion.section
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.05 }}
              className="rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-900/80 to-zinc-950 p-4 sm:p-6"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-violet-400">
                    {data.role === "owner"
                      ? "👑 Sahip"
                      : data.role === "editor"
                      ? "✍️ Editör"
                      : "👀 İzleyici"}
                  </p>
                  <h2 className="mt-0.5 text-lg font-bold text-white sm:text-xl">
                    {data.team.name}
                  </h2>
                </div>
                <div className="w-full sm:min-w-[180px] sm:w-auto">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                    Ortak kredi
                  </p>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="text-2xl font-black tabular-nums text-white">
                      {remaining}
                    </span>
                    <span className="text-xs text-zinc-500">
                      / {data.team.creditsLimit}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-zinc-800">
                    <motion.div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 to-pink-500"
                      initial={{ width: 0 }}
                      animate={{ width: `${creditPct}%` }}
                      transition={{ duration: 0.5 }}
                    />
                  </div>
                </div>
              </div>
            </motion.section>

            <div className="grid gap-3 sm:gap-4 lg:grid-cols-[1fr_320px]">
              {/* Members */}
              <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 sm:p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white">
                    Üyeler ({data.members.length})
                  </h2>
                </div>
                <ul className="divide-y divide-zinc-800/60">
                  {data.members.map((m) => (
                    <li key={m.id} className="flex items-center gap-3 py-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-violet-600/20">
                        {m.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={m.avatarUrl}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="text-sm font-bold text-violet-300">
                            {(m.name ?? m.email)[0]?.toUpperCase() ?? "?"}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-zinc-100">
                          {m.name ?? m.email}
                        </p>
                        <p className="truncate text-[11px] text-zinc-500">{m.email}</p>
                      </div>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest",
                          m.role === "owner"
                            ? "bg-amber-500/15 text-amber-300"
                            : m.role === "editor"
                            ? "bg-violet-500/15 text-violet-300"
                            : "bg-zinc-700/40 text-zinc-300"
                        )}
                      >
                        {m.role}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Invites */}
              <aside className="space-y-3 self-start rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 sm:p-5">
                {data.role === "owner" && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-300">
                      Yeni davet
                    </h3>
                    <div className="mt-2 space-y-2">
                      <input
                        type="email"
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder="editor@email.com"
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
                      />
                      <div className="flex gap-1">
                        {(["editor", "viewer"] as const).map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setInviteRole(r)}
                            className={cn(
                              "flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition",
                              inviteRole === r
                                ? "border-violet-500/60 bg-violet-500/15 text-violet-200"
                                : "border-zinc-800 text-zinc-400 hover:border-zinc-700"
                            )}
                          >
                            {r === "editor" ? "Editör" : "İzleyici"}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={sendInvite}
                        disabled={inviting || !inviteEmail.trim()}
                        className="w-full rounded-lg bg-violet-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-violet-500 disabled:opacity-50"
                      >
                        {inviting ? "Gönderiliyor…" : "Daveti oluştur"}
                      </button>
                    </div>
                  </div>
                )}

                {data.invites.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-300">
                      Bekleyen davetler ({data.invites.length})
                    </h3>
                    <ul className="mt-2 space-y-1.5">
                      {data.invites.map((inv) => (
                        <li
                          key={inv.id}
                          className="rounded-xl border border-zinc-800 bg-zinc-950 p-2.5"
                        >
                          <p className="truncate text-xs font-semibold text-zinc-200">
                            {inv.email}
                          </p>
                          <div className="mt-1 flex items-center justify-between gap-2">
                            <span className="text-[10px] text-zinc-500">
                              {inv.role} · {new Date(inv.expiresAt).toLocaleDateString("tr-TR")} sona erer
                            </span>
                            <button
                              type="button"
                              onClick={() => copyInviteLink(inv.token)}
                              className="rounded-md bg-violet-600/20 px-2 py-0.5 text-[10px] font-bold text-violet-300 hover:bg-violet-600/30"
                            >
                              Linki kopyala
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </aside>
            </div>
          </>
        )}

        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300"
            >
              ⚠️ {error}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
