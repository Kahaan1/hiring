/**
 * Centralised, lazily-validated environment access.
 *
 * We intentionally avoid throwing at module load so that `next build` and unit
 * tests work without a full environment. Call the getters at request time; they
 * throw a clear error only when a feature that truly needs the value is used.
 */

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable ${name}. See .env.example.`,
    );
  }
  return value;
}

export const env = {
  appUrl: () => process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",

  supabaseUrl: () => required("NEXT_PUBLIC_SUPABASE_URL"),
  supabaseAnonKey: () => required("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  supabaseServiceKey: () => required("SUPABASE_SERVICE_ROLE_KEY"),

  anthropicKey: () => required("ANTHROPIC_API_KEY"),
  anthropicModel: () => process.env.ANTHROPIC_MODEL ?? "claude-opus-4-8",

  resendKey: () => process.env.RESEND_API_KEY ?? "",
  emailFrom: () =>
    process.env.EMAIL_FROM ?? "Hiring Assistant <hiring@example.com>",

  webBrowseMode: () =>
    (process.env.WEB_BROWSE_MODE ?? "fetch") as "fetch" | "playwright",
  playwrightChromiumPath: () =>
    process.env.PLAYWRIGHT_CHROMIUM_PATH ??
    process.env.PLAYWRIGHT_BROWSERS_PATH ??
    "",

  // ---- Browser posting agent ----
  browserProvider: () =>
    (process.env.BROWSER_PROVIDER ?? "browserbase") as "browserbase" | "local",
  browserbaseApiKey: () => required("BROWSERBASE_API_KEY"),
  browserbaseProjectId: () => required("BROWSERBASE_PROJECT_ID"),

  // ---- Trigger.dev ----
  triggerSecretKey: () => process.env.TRIGGER_SECRET_KEY ?? "",
};

/** True when Trigger.dev is configured (gates the browser-posting path). */
export function hasTrigger(): boolean {
  return Boolean(process.env.TRIGGER_SECRET_KEY);
}

/** True when an Anthropic key is configured (used to gate agent features). */
export function hasAnthropicKey(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}
