import type { JobBoardAdapter } from "./types";
import { postingUrl } from "./types";

/**
 * The platform's own public careers page. "Publishing" simply means the
 * posting is live and reachable at /jobs/[slug] — which it is as soon as the
 * posting status is `published`. Always works, no credentials.
 */
export const hostedAdapter: JobBoardAdapter = {
  provider: "hosted",
  label: "Hosted Careers Page",
  description:
    "Publishes to your own public careers page at /jobs. Always available.",
  requiresConfig: false,
  configFields: [],
  async publish(ctx) {
    const url = postingUrl(ctx);
    return {
      status: "published",
      externalId: ctx.posting.slug,
      url,
      detail: "Live on hosted careers page",
    };
  },
};
