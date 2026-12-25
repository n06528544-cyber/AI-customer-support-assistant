import { config } from "@/lib/config";

export interface EmailResult {
  ok: boolean;
  reason?: string;
  id?: string;
}

/**
 * Send transactional email via Resend (invites, escalation alerts). If no API
 * key is configured the call becomes a no-op so the app still runs in dev.
 */
export async function sendEmail(
  to: string,
  subject: string,
  html: string,
): Promise<EmailResult> {
  if (!config.resend.apiKey) {
    return { ok: false, reason: "RESEND_API_KEY not configured" };
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.resend.apiKey}`,
    },
    body: JSON.stringify({
      from: config.resend.fromEmail,
      to,
      subject,
      html,
    }),
  });
  if (!res.ok) {
    return { ok: false, reason: await res.text() };
  }
  const data = await res.json();
  return { ok: true, id: data?.id };
}

export async function sendEscalationAlert(
  businessName: string,
  to: string,
  conversationId: string,
  summary: string,
): Promise<EmailResult> {
  const link = `${config.siteUrl}/dashboard/inbox?c=${conversationId}`;
  return sendEmail(
    to,
    `New escalation from ${businessName}`,
    `<p>A visitor needs a human on <strong>${businessName}</strong>.</p>
     <p>${summary}</p>
     <p><a href="${link}">Open the inbox</a></p>`,
  );
}
