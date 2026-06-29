import type { JobBoardAdapter } from "./types";
import { hostedAdapter } from "./hosted";
import { rssAdapter } from "./rss";
import { emailAdapter } from "./email";
import { slackAdapter, discordAdapter } from "./slack";
import { linkedinAdapter, indeedAdapter, greenhouseAdapter } from "./stubs";

const adapters: JobBoardAdapter[] = [
  hostedAdapter,
  rssAdapter,
  slackAdapter,
  discordAdapter,
  emailAdapter,
  linkedinAdapter,
  indeedAdapter,
  greenhouseAdapter,
];

export const adapterRegistry: Record<string, JobBoardAdapter> = Object.fromEntries(
  adapters.map((a) => [a.provider, a]),
);

export function getAdapter(provider: string): JobBoardAdapter | undefined {
  return adapterRegistry[provider];
}

/** All adapters, for rendering the connections settings UI. */
export function listAdapters(): JobBoardAdapter[] {
  return adapters;
}
