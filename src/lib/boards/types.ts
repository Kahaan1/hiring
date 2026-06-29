import type { JobPosting, Organization } from "@/lib/db/types";

export interface PublishContext {
  posting: JobPosting;
  org: Organization;
  /** Absolute base URL of the app, e.g. https://acme.example.com */
  appUrl: string;
}

export type PublishStatus = "published" | "failed" | "skipped";

export interface PublishResult {
  status: PublishStatus;
  externalId?: string | null;
  url?: string | null;
  detail: string;
}

/**
 * A JobBoardAdapter knows how to distribute a posting to one channel/board.
 *
 * Adapters are intentionally small and stateless: `publish` receives the
 * posting plus the connection's stored `config` (credentials/webhook URLs) and
 * returns a structured result that the caller records in `job_distributions`.
 */
export interface JobBoardAdapter {
  /** Stable provider key, matches job_board_connections.provider. */
  provider: string;
  /** Human-friendly default label. */
  label: string;
  /** Short description shown in the connections UI. */
  description: string;
  /** True when the adapter needs credentials/config before it can publish. */
  requiresConfig: boolean;
  /** Config fields the UI should collect (key + label + secret flag). */
  configFields: Array<{ key: string; label: string; secret?: boolean }>;
  publish(
    ctx: PublishContext,
    config: Record<string, unknown>,
  ): Promise<PublishResult>;
}

export function postingUrl(ctx: PublishContext): string {
  return `${ctx.appUrl.replace(/\/$/, "")}/jobs/${ctx.posting.slug}`;
}

export function compLine(posting: JobPosting): string {
  if (posting.comp_min && posting.comp_max) {
    return `${posting.comp_currency} ${posting.comp_min.toLocaleString()}–${posting.comp_max.toLocaleString()}`;
  }
  if (posting.comp_min) return `${posting.comp_currency} ${posting.comp_min.toLocaleString()}+`;
  return "Competitive";
}
