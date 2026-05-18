/**
 * Public client-approval page — no auth, just the tokenized URL.
 *
 * Shows the clip preview, the request note from the agency, and Approve /
 * Reject buttons with an optional reviewer note. Once a decision is recorded
 * the page becomes read-only.
 */

import { notFound } from "next/navigation";
import ApproveClient from "./ApproveClient";

interface Props {
  params: Promise<{ token: string }>;
}

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Klip onayı — ClipForge",
  description: "Klibi gözden geçir, onayla veya gerekçeyle reddet.",
};

export default async function ApprovePage({ params }: Props) {
  const { token } = await params;

  // Server fetches the data once for SEO/initial paint, then client takes over
  const res = await fetch(
    `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/api/approve/${token}`,
    { cache: "no-store" }
  ).catch(() => null);

  if (!res || !res.ok) {
    notFound();
  }

  const json = await res.json();
  if (!json.success) {
    notFound();
  }

  return <ApproveClient initial={json.data} token={token} />;
}
