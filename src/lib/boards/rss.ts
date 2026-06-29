import type { JobBoardAdapter } from "./types";

/**
 * RSS/JSON feed channel. The feed at /api/feed.xml is generated dynamically
 * from all published postings, so "publishing" just confirms inclusion. Lets
 * external aggregators (and many free boards) ingest your jobs automatically.
 */
export const rssAdapter: JobBoardAdapter = {
  provider: "rss",
  label: "Public Jobs Feed",
  description:
    "Exposes published jobs as an RSS feed at /api/feed.xml for aggregators.",
  requiresConfig: false,
  configFields: [],
  async publish(ctx) {
    const url = `${ctx.appUrl.replace(/\/$/, "")}/api/feed.xml`;
    return {
      status: "published",
      externalId: ctx.posting.id,
      url,
      detail: "Included in public jobs feed",
    };
  },
};
