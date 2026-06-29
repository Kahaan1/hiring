import { describe, it, expect } from "vitest";
import type { JobPosting, Organization } from "@/lib/db/types";
import type { PublishContext } from "./types";
import { compLine } from "./types";
import { hostedAdapter } from "./hosted";
import { rssAdapter } from "./rss";
import { slackAdapter, discordAdapter } from "./slack";
import { emailAdapter } from "./email";
import { linkedinAdapter, indeedAdapter, greenhouseAdapter } from "./stubs";

const org: Organization = {
  id: "org-1",
  name: "Acme",
  slug: "acme",
  screening_threshold: 70,
  created_at: new Date().toISOString(),
};

const posting: JobPosting = {
  id: "p-1",
  org_id: "org-1",
  title: "Senior Backend Engineer",
  slug: "senior-backend-engineer-abc12",
  description: "desc",
  requirements: ["Go"],
  location: "Remote",
  employment_type: "Full-time",
  comp_min: 160000,
  comp_max: 210000,
  comp_currency: "USD",
  status: "published",
  created_by: null,
  published_at: null,
  created_at: new Date().toISOString(),
};

const ctx: PublishContext = { posting, org, appUrl: "https://jobs.example.com/" };

describe("compLine", () => {
  it("formats a range", () => {
    expect(compLine(posting)).toContain("160,000");
    expect(compLine(posting)).toContain("210,000");
  });
  it("handles missing comp", () => {
    expect(compLine({ ...posting, comp_min: null, comp_max: null })).toBe("Competitive");
  });
});

describe("keyless adapters", () => {
  it("hosted always publishes with the public URL", async () => {
    const r = await hostedAdapter.publish(ctx, {});
    expect(r.status).toBe("published");
    expect(r.url).toBe("https://jobs.example.com/jobs/senior-backend-engineer-abc12");
  });

  it("rss publishes pointing at the feed", async () => {
    const r = await rssAdapter.publish(ctx, {});
    expect(r.status).toBe("published");
    expect(r.url).toBe("https://jobs.example.com/api/feed.xml");
  });
});

describe("config-gated adapters skip cleanly when unconfigured", () => {
  it("slack skips without a webhook", async () => {
    expect((await slackAdapter.publish(ctx, {})).status).toBe("skipped");
  });
  it("discord skips without a webhook", async () => {
    expect((await discordAdapter.publish(ctx, {})).status).toBe("skipped");
  });
  it("email skips without recipients", async () => {
    expect((await emailAdapter.publish(ctx, {})).status).toBe("skipped");
  });
});

describe("partner stubs never fake success", () => {
  it("linkedin/indeed/greenhouse skip without credentials", async () => {
    for (const a of [linkedinAdapter, indeedAdapter, greenhouseAdapter]) {
      const r = await a.publish(ctx, {});
      expect(r.status).toBe("skipped");
      expect(r.detail.toLowerCase()).toContain("not configured");
    }
  });
});
