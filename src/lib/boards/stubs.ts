import type { JobBoardAdapter } from "./types";

/**
 * Stub adapters for major boards that require approved partner API access
 * (which can take weeks to obtain). They are wired into the registry and UI so
 * the integration point is real: drop credentials into the connection config
 * and replace the `publish` body with the provider's API call.
 *
 * Until configured, they return `skipped` with a clear, actionable detail —
 * never a fake success.
 */
function partnerStub(opts: {
  provider: string;
  label: string;
  credentialKey: string;
  docs: string;
}): JobBoardAdapter {
  return {
    provider: opts.provider,
    label: opts.label,
    description: `${opts.label} (requires partner API credentials). ${opts.docs}`,
    requiresConfig: true,
    configFields: [
      { key: opts.credentialKey, label: `${opts.label} API token`, secret: true },
    ],
    async publish(_ctx, config) {
      const token = String(config[opts.credentialKey] ?? "").trim();
      if (!token) {
        return {
          status: "skipped",
          detail: `${opts.label} not configured — add a ${opts.credentialKey} to enable.`,
        };
      }
      // Credentials present but live integration not implemented yet.
      return {
        status: "skipped",
        detail: `${opts.label} credentials detected; live posting integration is a stub pending implementation.`,
      };
    },
  };
}

export const linkedinAdapter = partnerStub({
  provider: "linkedin",
  label: "LinkedIn Jobs",
  credentialKey: "access_token",
  docs: "Uses the LinkedIn Talent Solutions partner API.",
});

export const indeedAdapter = partnerStub({
  provider: "indeed",
  label: "Indeed",
  credentialKey: "publisher_token",
  docs: "Uses the Indeed Sponsored Jobs / XML feed partner API.",
});

export const greenhouseAdapter = partnerStub({
  provider: "greenhouse",
  label: "Greenhouse",
  credentialKey: "harvest_api_key",
  docs: "Posts via the Greenhouse Harvest API for your ATS.",
});
