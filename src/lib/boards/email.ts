import type { JobBoardAdapter } from "./types";
import { compLine, postingUrl } from "./types";
import { sendEmail } from "@/lib/email/send";

/**
 * Email distribution channel — sends the posting to a talent newsletter / list
 * of recipients. Uses the shared Resend-backed sender (console fallback in dev).
 */
export const emailAdapter: JobBoardAdapter = {
  provider: "email",
  label: "Email Distribution",
  description: "Emails the posting to a list of recipients (talent newsletter).",
  requiresConfig: true,
  configFields: [
    { key: "recipients", label: "Recipient emails (comma-separated)" },
  ],
  async publish(ctx, config) {
    const recipients = normalizeRecipients(config.recipients);
    if (recipients.length === 0) {
      return { status: "skipped", detail: "No recipients configured" };
    }
    const url = postingUrl(ctx);
    const html = `
      <h2>${escapeHtml(ctx.posting.title)}</h2>
      <p><strong>${escapeHtml(ctx.org.name)}</strong> • ${escapeHtml(
        ctx.posting.location ?? "Remote",
      )} • ${escapeHtml(compLine(ctx.posting))}</p>
      <p><a href="${url}">View role and apply →</a></p>
    `;
    const result = await sendEmail({
      to: recipients,
      subject: `New role: ${ctx.posting.title} at ${ctx.org.name}`,
      html,
    });
    return {
      status: result.delivered || result.detail.includes("console")
        ? "published"
        : "failed",
      url,
      detail: `Email to ${recipients.length} recipient(s): ${result.detail}`,
    };
  },
};

function normalizeRecipients(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).map((s) => s.trim()).filter(Boolean);
  if (typeof value === "string") {
    return value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
