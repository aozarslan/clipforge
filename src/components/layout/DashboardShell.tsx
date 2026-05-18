"use client";

import { useState } from "react";
import Sidebar, { type SidebarUser } from "./Sidebar";
import TopBar from "./TopBar";
import CommandPalette from "./CommandPalette";

interface Props {
  user: SidebarUser;
  children: React.ReactNode;
}

export default function DashboardShell({ user, children }: Props) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="flex h-screen overflow-hidden bg-zinc-950">
      <Sidebar
        user={user}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <div className="flex flex-1 flex-col overflow-hidden">
        <TopBar onMenuClick={() => setSidebarOpen(true)} />
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>

      {/* Global Cmd+K command palette — mounted once at shell level */}
      <CommandPalette />
    </div>
  );
}
