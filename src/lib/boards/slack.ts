import type { JobBoardAdapter } from "./types";
import { compLine, postingUrl } from "./types";

/**
 * Posts the job to a Slack channel via an Incoming Webhook URL. Free, no
 * partner program — the user pastes a webhook URL from Slack.
 */
export const slackAdapter: JobBoardAdapter = {
  provider: "slack",
  label: "Slack",
  description: "Announces the job in a Slack channel via an incoming webhook.",
  requiresConfig: true,
  configFields: [{ key: "webhook_url", label: "Slack Incoming Webhook URL" }],
  async publish(ctx, config) {
    const webhook = String(config.webhook_url ?? "").trim();
    if (!webhook) {
      return { status: "skipped", detail: "No Slack webhook URL configured" };
    }
    const url = postingUrl(ctx);
    const text = [
      `*${ctx.posting.title}* — ${ctx.org.name}`,
      ctx.posting.location ? `📍 ${ctx.posting.location}` : null,
      `💰 ${compLine(ctx.posting)}`,
      `Apply: ${url}`,
    ]
      .filter(Boolean)
      .join("\n");

    try {
      const res = await fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) {
        return {
          status: "failed",
          detail: `Slack responded ${res.status}`,
        };
      }
      return { status: "published", url, detail: "Posted to Slack" };
    } catch (err) {
      return { status: "failed", detail: (err as Error).message };
    }
  },
};

/** Discord works the same way via a channel webhook (expects { content }). */
export const discordAdapter: JobBoardAdapter = {
  provider: "discord",
  label: "Discord",
  description: "Announces the job in a Discord channel via a channel webhook.",
  requiresConfig: true,
  configFields: [{ key: "webhook_url", label: "Discord Webhook URL" }],
  async publish(ctx, config) {
    const webhook = String(config.webhook_url ?? "").trim();
    if (!webhook) {
      return { status: "skipped", detail: "No Discord webhook URL configured" };
    }
    const url = postingUrl(ctx);
    const content = `**${ctx.posting.title}** — ${ctx.org.name}\n${compLine(
      ctx.posting,
    )} • ${ctx.posting.location ?? "Remote"}\nApply: ${url}`;
    try {
      const res = await fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      if (!res.ok && res.status !== 204) {
        return { status: "failed", detail: `Discord responded ${res.status}` };
      }
      return { status: "published", url, detail: "Posted to Discord" };
    } catch (err) {
      return { status: "failed", detail: (err as Error).message };
    }
  },
};
