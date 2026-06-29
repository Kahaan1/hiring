import { Resend } from "resend";
import { env } from "@/lib/env";

export interface EmailMessage {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
}

export interface SendResult {
  delivered: boolean;
  id?: string;
  detail: string;
}

/**
 * Sends an email via Resend when RESEND_API_KEY is set; otherwise logs to the
 * server console so local development and the build work without a key.
 */
export async function sendEmail(message: EmailMessage): Promise<SendResult> {
  const key = env.resendKey();
  const recipients = Array.isArray(message.to) ? message.to : [message.to];

  if (!key) {
    console.info(
      `[email:dev] would send "${message.subject}" to ${recipients.join(", ")}`,
    );
    return { delivered: false, detail: "logged to console (no RESEND_API_KEY)" };
  }

  try {
    const resend = new Resend(key);
    const { data, error } = await resend.emails.send({
      from: env.emailFrom(),
      to: recipients,
      subject: message.subject,
      html: message.html,
      text: message.text ?? stripHtml(message.html),
    });
    if (error) {
      return { delivered: false, detail: `resend error: ${error.message}` };
    }
    return { delivered: true, id: data?.id, detail: "sent via Resend" };
  } catch (err) {
    return {
      delivered: false,
      detail: `resend exception: ${(err as Error).message}`,
    };
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
