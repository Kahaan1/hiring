import { defineConfig } from "@trigger.dev/sdk/v3";

/**
 * Trigger.dev project config. The project ref is set per environment via
 * TRIGGER_PROJECT_REF (from your Trigger.dev dashboard). Playwright + the
 * Browserbase SDK are external — they run in the task, not bundled.
 */
export default defineConfig({
  project: process.env.TRIGGER_PROJECT_REF ?? "proj_placeholder",
  dirs: ["./src/trigger"],
  maxDuration: 900, // allow up to 15 min, incl. waiting on a human for CAPTCHA/2FA
  build: {
    external: ["playwright-core", "@browserbasehq/sdk"],
  },
});
