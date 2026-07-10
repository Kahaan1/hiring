import type { Page } from "playwright-core";
import { env } from "@/lib/env";

/**
 * A live browser session the posting agent drives. `liveViewUrl` (when present)
 * is an embeddable URL the user can watch/take over — used for CAPTCHA/2FA
 * human-in-the-loop.
 */
export interface BrowserSessionHandle {
  page: Page;
  liveViewUrl: string | null;
  sessionId: string;
  close(): Promise<void>;
}

export interface BrowserProvider {
  open(): Promise<BrowserSessionHandle>;
}

/**
 * Browserbase: managed stealth Chromium with proxies + anti-bot + a live view.
 * We create a session, connect Playwright over CDP, and fetch the debug live URL.
 */
class BrowserbaseProvider implements BrowserProvider {
  async open(): Promise<BrowserSessionHandle> {
    const { default: Browserbase } = await import("@browserbasehq/sdk");
    const { chromium } = await import("playwright-core");

    const bb = new Browserbase({ apiKey: env.browserbaseApiKey() });
    const session = await bb.sessions.create({
      projectId: env.browserbaseProjectId(),
      // Stealth + captcha solving where the plan allows it.
      browserSettings: { solveCaptchas: true },
      keepAlive: true,
    });

    const browser = await chromium.connectOverCDP(session.connectUrl);
    const context = browser.contexts()[0] ?? (await browser.newContext());
    const page = context.pages()[0] ?? (await context.newPage());

    let liveViewUrl: string | null = null;
    try {
      const debug = await bb.sessions.debug(session.id);
      liveViewUrl = debug.debuggerFullscreenUrl ?? debug.debuggerUrl ?? null;
    } catch {
      liveViewUrl = null;
    }

    return {
      page,
      liveViewUrl,
      sessionId: session.id,
      close: async () => {
        await browser.close().catch(() => {});
      },
    };
  }
}

/**
 * Local Chromium — for development and the mock-board integration test. No live
 * view (there is nothing remote to watch), but the same Playwright Page API.
 */
class LocalProvider implements BrowserProvider {
  async open(): Promise<BrowserSessionHandle> {
    const { chromium } = await import("playwright-core");
    const executablePath = env.playwrightChromiumPath() || undefined;
    const browser = await chromium.launch({ headless: true, executablePath });
    const context = await browser.newContext();
    const page = await context.newPage();
    return {
      page,
      liveViewUrl: null,
      sessionId: `local-${Date.now()}`,
      close: async () => {
        await browser.close().catch(() => {});
      },
    };
  }
}

export function getBrowserProvider(): BrowserProvider {
  return env.browserProvider() === "local"
    ? new LocalProvider()
    : new BrowserbaseProvider();
}
