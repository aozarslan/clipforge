import { Suspense } from "react";
import { requireAuth } from "@/lib/auth";
import DashboardShell from "@/components/layout/DashboardShell";
import type { SidebarUser } from "@/components/layout/Sidebar";

export const metadata = {
  title: {
    template: "%s — ClipForge",
    default: "Dashboard — ClipForge",
  },
};

// Minimal fallback while auth resolves on initial load
function ShellFallback() {
  return (
    <div className="flex h-screen items-center justify-center bg-zinc-950">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-zinc-800 border-t-violet-500" />
    </div>
  );
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAuth();

  const sidebarUser: SidebarUser = {
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl,
    plan: user.plan,
    creditsUsed: user.creditsUsed,
    creditsLimit: user.creditsLimit,
  };

  return (
    <DashboardShell user={sidebarUser}>
      <Suspense fallback={<ShellFallback />}>{children}</Suspense>
    </DashboardShell>
  );
}
