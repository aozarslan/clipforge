/**
 * Email — Resend wrapper for transactional emails.
 *
 * Templates live as TS functions (not HTML files) so they're typesafe and
 * trivial to test. Each template returns { subject, html, text }.
 *
 * Env:
 *   RESEND_API_KEY        — Resend dashboard API key
 *   EMAIL_FROM            — sender (e.g. "ClipForge <hi@clipforge.com.tr>")
 *   EMAIL_REPLY_TO        — optional reply-to
 *
 * Without RESEND_API_KEY: degrades to a console log so dev flows still complete.
 */

import { Resend } from "resend";
import { log } from "./logger";

interface EmailEnvelope {
  to: string;
  subject: string;
  html: string;
  text: string;
}

let _resend: Resend | null = null;
function client(): Resend | null {
  if (!process.env.RESEND_API_KEY) return null;
  return (_resend ??= new Resend(process.env.RESEND_API_KEY));
}

const DEFAULT_FROM =
  process.env.EMAIL_FROM ?? "ClipForge <onboarding@resend.dev>";

export async function sendEmail(env: EmailEnvelope): Promise<{
  delivered: boolean;
  provider: "resend" | "stub";
  id?: string;
  error?: string;
}> {
  const c = client();
  if (!c) {
    log.warn("email.stub_mode", { to: env.to, subject: env.subject });
    // Stub: log to console so dev sees what would've been sent
    console.log("\n--- EMAIL STUB ---");
    console.log("To:", env.to);
    console.log("Subject:", env.subject);
    console.log("Text:\n", env.text.slice(0, 400));
    console.log("------------------\n");
    return { delivered: false, provider: "stub" };
  }

  try {
    const result = await c.emails.send({
      from: DEFAULT_FROM,
      to: env.to,
      subject: env.subject,
      html: env.html,
      text: env.text,
      replyTo: process.env.EMAIL_REPLY_TO,
    });
    if (result.error) {
      log.error("email.resend_error", new Error(result.error.message), {
        to: env.to,
        subject: env.subject,
      });
      return {
        delivered: false,
        provider: "resend",
        error: result.error.message,
      };
    }
    log.info("email.sent", {
      provider: "resend",
      id: result.data?.id,
      to: env.to,
    });
    return {
      delivered: true,
      provider: "resend",
      id: result.data?.id,
    };
  } catch (err) {
    log.error("email.exception", err, { to: env.to });
    return {
      delivered: false,
      provider: "resend",
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

// ---------------------------------------------------------------------------
// Shared layout — every transactional email uses the same wrapper for
// brand consistency. Inline styles only (no external CSS for email).
// ---------------------------------------------------------------------------

interface LayoutInput {
  preheader: string;
  /** Main HTML body — should be a string of <p>, <div> etc. */
  body: string;
  /** Optional primary button {label, url} */
  cta?: { label: string; url: string };
}

function layout({ preheader, body, cta }: LayoutInput): string {
  return `<!DOCTYPE html>
<html lang="tr">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/></head>
<body style="margin:0;padding:0;background:#09090b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#e4e4e7;">
  <span style="display:none;color:transparent;visibility:hidden;opacity:0;height:0;width:0;overflow:hidden;">${preheader}</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#09090b;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width:560px;background:#18181b;border:1px solid #27272a;border-radius:16px;overflow:hidden;">
        <tr><td style="padding:24px 28px 16px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="width:32px;height:32px;background:linear-gradient(135deg,#8b5cf6,#ec4899);border-radius:8px;display:flex;align-items:center;justify-content:center;font-weight:900;color:white;font-size:12px;">CF</div>
            <span style="font-size:18px;font-weight:800;color:white;letter-spacing:-0.01em;">ClipForge</span>
          </div>
        </td></tr>
        <tr><td style="padding:8px 28px 24px;color:#d4d4d8;font-size:15px;line-height:1.6;">
          ${body}
          ${
            cta
              ? `<div style="margin-top:28px;"><a href="${cta.url}" style="display:inline-block;background:linear-gradient(135deg,#8b5cf6,#ec4899);color:white;font-weight:700;font-size:14px;padding:12px 22px;border-radius:10px;text-decoration:none;">${cta.label} →</a></div>`
              : ""
          }
        </td></tr>
        <tr><td style="padding:18px 28px;border-top:1px solid #27272a;color:#71717a;font-size:11px;">
          Bu email otomatik gönderildi. Almak istemiyorsan
          <a href="${process.env.NEXT_PUBLIC_APP_URL ?? "https://clipforge.app"}/settings" style="color:#a78bfa;">ayarlardan</a> kapatabilirsin.
        </td></tr>
      </table>
      <p style="margin-top:16px;color:#3f3f46;font-size:11px;">© ${new Date().getFullYear()} ClipForge · Türkiye</p>
    </td></tr>
  </table>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------

export function teamInviteEmail(input: {
  inviterName: string;
  teamName: string;
  role: string;
  acceptUrl: string;
}): { subject: string; html: string; text: string } {
  const subject = `${input.inviterName} seni "${input.teamName}" takımına davet etti`;
  const body = `
    <p style="margin:0 0 12px;font-size:18px;font-weight:700;color:white;">Bir takım davetin var</p>
    <p style="margin:0 0 12px;"><strong style="color:white;">${input.inviterName}</strong> seni ClipForge'da <strong style="color:white;">${input.teamName}</strong> takımına <strong style="color:#a78bfa;">${input.role}</strong> rolüyle davet etti.</p>
    <p style="margin:0 0 12px;color:#a1a1aa;font-size:14px;">Kabul edersen ortak kredi havuzunu kullanmaya başlarsın ve takım projelerinde işbirliği yaparsın.</p>
  `;
  const text = `${input.inviterName} seni "${input.teamName}" takımına davet etti (${input.role}). Kabul: ${input.acceptUrl}`;
  return {
    subject,
    html: layout({
      preheader: `${input.inviterName} seni takımına çağırıyor`,
      body,
      cta: { label: "Daveti kabul et", url: input.acceptUrl },
    }),
    text,
  };
}

export function approvalRequestEmail(input: {
  requesterName: string;
  clipTitle: string;
  note: string | null;
  reviewUrl: string;
  expiresAt: Date;
}): { subject: string; html: string; text: string } {
  const subject = `Onay bekliyor: "${input.clipTitle}"`;
  const expDate = input.expiresAt.toLocaleDateString("tr-TR");
  const body = `
    <p style="margin:0 0 12px;font-size:18px;font-weight:700;color:white;">Bir klip için onayın isteniyor</p>
    <p style="margin:0 0 12px;"><strong style="color:white;">${input.requesterName}</strong> şu klip için sana onay isteği gönderdi:</p>
    <div style="background:#0a0a0b;border:1px solid #27272a;border-radius:10px;padding:14px;margin:0 0 12px;">
      <p style="margin:0;font-weight:600;color:white;">${input.clipTitle}</p>
      ${
        input.note
          ? `<p style="margin:8px 0 0;color:#a1a1aa;font-size:13px;">"${input.note}"</p>`
          : ""
      }
    </div>
    <p style="margin:0 0 12px;color:#a1a1aa;font-size:13px;">Link ${expDate} tarihinde son bulur. Açıp izle, kararını ver.</p>
  `;
  const text = `${input.requesterName} "${input.clipTitle}" klibi için onay istiyor. Açmak için: ${input.reviewUrl}`;
  return {
    subject,
    html: layout({
      preheader: `${input.requesterName} senden onay bekliyor`,
      body,
      cta: { label: "Klibi gözden geçir", url: input.reviewUrl },
    }),
    text,
  };
}

export function approvalDecisionEmail(input: {
  ownerName: string;
  clipTitle: string;
  decision: "approved" | "rejected";
  reviewerNote: string | null;
  clipUrl: string;
}): { subject: string; html: string; text: string } {
  const approved = input.decision === "approved";
  const subject = approved
    ? `✓ Klip onaylandı: "${input.clipTitle}"`
    : `✕ Klip reddedildi: "${input.clipTitle}"`;
  const headline = approved
    ? "Klibin onaylandı 🎉"
    : "Klibin reddedildi";
  const color = approved ? "#10b981" : "#ef4444";
  const body = `
    <p style="margin:0 0 12px;font-size:18px;font-weight:700;color:${color};">${headline}</p>
    <p style="margin:0 0 12px;">Onay isteği gönderdiğin <strong style="color:white;">${input.clipTitle}</strong> klibine karar geldi.</p>
    ${
      input.reviewerNote
        ? `<div style="background:#0a0a0b;border:1px solid #27272a;border-radius:10px;padding:14px;margin:0 0 12px;">
            <p style="margin:0 0 4px;color:#71717a;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;">Reviewer notu</p>
            <p style="margin:0;color:white;font-size:14px;">"${input.reviewerNote}"</p>
          </div>`
        : ""
    }
  `;
  const text = `${input.clipTitle} ${approved ? "onaylandı" : "reddedildi"}. ${input.reviewerNote ?? ""}`;
  return {
    subject,
    html: layout({
      preheader: approved ? "Klibin onaylandı" : "Klibin reddedildi",
      body,
      cta: { label: "Klibi aç", url: input.clipUrl },
    }),
    text,
  };
}

export function weeklyDigestEmail(input: {
  userName: string;
  weekRange: string;
  clipsCreated: number;
  avgViralScore: number | null;
  topRecommendation: string;
  dashboardUrl: string;
}): { subject: string; html: string; text: string } {
  const subject = `Haftalık özetin: ${input.clipsCreated} klip, ${
    input.avgViralScore != null ? `viral ${input.avgViralScore}` : "yeni başlangıç"
  }`;
  const body = `
    <p style="margin:0 0 12px;font-size:18px;font-weight:700;color:white;">Merhaba ${input.userName} 👋</p>
    <p style="margin:0 0 12px;">${input.weekRange} haftası özetin:</p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 16px;">
      <tr>
        <td style="background:#0a0a0b;border:1px solid #27272a;border-radius:10px;padding:14px;text-align:center;">
          <p style="margin:0;color:#71717a;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;">Klip</p>
          <p style="margin:4px 0 0;color:white;font-size:24px;font-weight:900;">${input.clipsCreated}</p>
        </td>
        <td style="width:8px;"></td>
        <td style="background:#0a0a0b;border:1px solid #27272a;border-radius:10px;padding:14px;text-align:center;">
          <p style="margin:0;color:#71717a;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;">Ortalama viral</p>
          <p style="margin:4px 0 0;color:#a78bfa;font-size:24px;font-weight:900;">${input.avgViralScore ?? "—"}</p>
        </td>
      </tr>
    </table>
    <div style="background:#0a0a0b;border:1px solid #27272a;border-radius:10px;padding:14px;margin:0 0 12px;">
      <p style="margin:0 0 4px;color:#71717a;font-size:11px;text-transform:uppercase;letter-spacing:0.05em;">💡 AI önerisi</p>
      <p style="margin:0;color:white;font-size:14px;">${input.topRecommendation}</p>
    </div>
  `;
  const text = `Haftalık özet · ${input.clipsCreated} klip · viral ${input.avgViralScore ?? "—"} · ${input.topRecommendation}`;
  return {
    subject,
    html: layout({
      preheader: subject,
      body,
      cta: { label: "Dashboard aç", url: input.dashboardUrl },
    }),
    text,
  };
}
