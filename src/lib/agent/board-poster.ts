import type Anthropic from "@anthropic-ai/sdk";
import type { Page } from "playwright-core";
import { getAnthropic } from "@/lib/ai";
import { env } from "@/lib/env";
import type { JobBoardConnection, JobPosting } from "@/lib/db/types";

export interface BoardPosterInput {
  page: Page;
  posting: JobPosting;
  connection: JobBoardConnection;
  credentials?: { username?: string; password?: string };
  applyUrl: string;
  /** Extra guidance when resuming after a human completed a manual step. */
  resumeNote?: string;
  maxSteps?: number;
  onEvent?: (e: { type: string; message: string }) => Promise<void> | void;
}

export type BoardPosterResult =
  | { status: "succeeded"; externalUrl: string | null; note: string }
  | { status: "needs_human"; reason: string }
  | { status: "failed"; error: string };

const SECRET_PASSWORD = "<SECRET_PASSWORD>";

const tools: Anthropic.Tool[] = [
  {
    name: "observe",
    description:
      "Snapshot the current page: returns the URL and a numbered list of interactive elements (each with a [ref]), plus a screenshot. Call this first and after any navigation or click that changes the page.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "navigate",
    description: "Navigate to a URL.",
    input_schema: {
      type: "object",
      properties: { url: { type: "string" } },
      required: ["url"],
    },
  },
  {
    name: "click",
    description: "Click the element with the given ref (from the latest observe).",
    input_schema: {
      type: "object",
      properties: { ref: { type: "number" } },
      required: ["ref"],
    },
  },
  {
    name: "type",
    description:
      "Type text into the input/textarea with the given ref. Use the literal token <SECRET_PASSWORD> to enter the account password without seeing it. Set submit=true to press Enter after.",
    input_schema: {
      type: "object",
      properties: {
        ref: { type: "number" },
        text: { type: "string" },
        submit: { type: "boolean" },
      },
      required: ["ref", "text"],
    },
  },
  {
    name: "select",
    description: "Choose a value in the <select> element with the given ref.",
    input_schema: {
      type: "object",
      properties: { ref: { type: "number" }, value: { type: "string" } },
      required: ["ref", "value"],
    },
  },
  {
    name: "finish",
    description:
      "Call when the job has been successfully posted. Provide the public URL of the new posting if visible.",
    input_schema: {
      type: "object",
      properties: {
        external_url: { type: "string" },
        note: { type: "string" },
      },
      required: ["note"],
    },
  },
  {
    name: "request_human",
    description:
      "Call when you cannot proceed without a human: CAPTCHA, 2FA, unexpected paywall, login failure, or genuine ambiguity. Explain what the human needs to do.",
    input_schema: {
      type: "object",
      properties: { reason: { type: "string" } },
      required: ["reason"],
    },
  },
];

/** Tags interactive elements with data-agent-ref and returns a compact list. */
async function snapshot(page: Page): Promise<{ url: string; text: string; screenshot: string | null }> {
  const elements = await page.evaluate(() => {
    const sel = "a,button,input,select,textarea,[role=button],[role=link],[contenteditable=true]";
    const nodes = Array.from(document.querySelectorAll(sel)).filter((el) => {
      const r = (el as HTMLElement).getBoundingClientRect();
      const style = window.getComputedStyle(el as HTMLElement);
      return r.width > 0 && r.height > 0 && style.visibility !== "hidden" && style.display !== "none";
    });
    const out: { ref: number; tag: string; type: string; name: string; value: string }[] = [];
    nodes.slice(0, 150).forEach((el, i) => {
      el.setAttribute("data-agent-ref", String(i));
      const e = el as HTMLInputElement;
      const label =
        e.getAttribute("aria-label") ||
        e.getAttribute("placeholder") ||
        (e.labels && e.labels[0]?.textContent) ||
        e.textContent ||
        e.getAttribute("name") ||
        e.getAttribute("id") ||
        "";
      out.push({
        ref: i,
        tag: el.tagName.toLowerCase(),
        type: (e.getAttribute("type") || "").toLowerCase(),
        name: label.replace(/\s+/g, " ").trim().slice(0, 80),
        value: (e.value || "").slice(0, 40),
      });
    });
    return out;
  });

  const text = elements
    .map((e) => `[${e.ref}] <${e.tag}${e.type ? ` type=${e.type}` : ""}> ${e.name}${e.value ? ` (=${e.value})` : ""}`)
    .join("\n");

  let screenshot: string | null = null;
  try {
    const buf = await page.screenshot({ type: "jpeg", quality: 55 });
    screenshot = buf.toString("base64");
  } catch {
    screenshot = null;
  }

  return { url: page.url(), text: text || "(no interactive elements found)", screenshot };
}

function observeResult(
  useId: string,
  snap: { url: string; text: string; screenshot: string | null },
): Anthropic.ToolResultBlockParam {
  const content: Anthropic.ToolResultBlockParam["content"] = [
    { type: "text", text: `URL: ${snap.url}\nInteractive elements:\n${snap.text}` },
  ];
  if (snap.screenshot) {
    content.push({
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: snap.screenshot },
    });
  }
  return { type: "tool_result", tool_use_id: useId, content };
}

/**
 * Drives the browser to post `posting` to the board described by `connection`.
 * Returns when the job is posted (succeeded), a human is required (needs_human),
 * or it gives up (failed). Stateless across human pauses: on resume it simply
 * re-observes the live page and continues.
 */
export async function runBoardPoster(input: BoardPosterInput): Promise<BoardPosterResult> {
  const { page, posting, connection, credentials, applyUrl } = input;
  const anthropic = getAnthropic();
  const maxSteps = input.maxSteps ?? 30;
  const emit = async (type: string, message: string) => {
    await input.onEvent?.({ type, message });
  };

  const system = `You are a meticulous job-posting agent operating a real web browser to publish a job on an external job board.

Board: ${connection.label} (${connection.post_url ?? "start from the current page"})
${connection.login_url ? `Login page: ${connection.login_url}` : ""}
${credentials?.username ? `Account username/email: ${credentials.username}` : "No credentials provided."}
${credentials?.password ? `When a password field is needed, type the token ${SECRET_PASSWORD} — it is substituted with the real password automatically. Never ask for or guess the password.` : ""}

Job to post:
- Title: ${posting.title}
- Location: ${posting.location ?? "Remote"} | Type: ${posting.employment_type ?? "Full-time"}
- Compensation: ${posting.comp_min ?? "?"}–${posting.comp_max ?? "?"} ${posting.comp_currency}
- Requirements: ${(posting.requirements ?? []).join("; ")}
- Application link candidates should use: ${applyUrl}
- Description (use verbatim or lightly adapted to the board's fields):
${posting.description}

Rules:
- Work step by step. Call observe to see the page before acting. Act by element [ref].
- Fill every required field accurately from the job above. Prefer pasting the description into the main body/description field.
- If login is required and credentials exist, log in first.
- If you encounter a CAPTCHA, 2FA, a paywall, a login failure, or real ambiguity you cannot resolve, call request_human with a clear explanation — do NOT guess.
- When the posting is submitted and confirmed, call finish with the new posting URL if shown.
${input.resumeNote ? `\nResuming after a human step: ${input.resumeNote}` : ""}`;

  const messages: Anthropic.MessageParam[] = [
    {
      role: "user",
      content: `Begin. Start by navigating to ${connection.post_url ?? applyUrl} (or the login page first if needed), then observe.`,
    },
  ];

  for (let step = 0; step < maxSteps; step++) {
    let response: Anthropic.Message;
    try {
      response = await anthropic.messages.create({
        model: env.anthropicModel(),
        max_tokens: 1024,
        system,
        tools,
        messages,
      });
    } catch (err) {
      return { status: "failed", error: `LLM error: ${(err as Error).message}` };
    }

    messages.push({ role: "assistant", content: response.content });
    const toolUses = response.content.filter(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
    );
    const text = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join(" ")
      .trim();
    if (text) await emit("thinking", text.slice(0, 300));

    if (toolUses.length === 0) {
      // No action requested; nudge once, else stop.
      messages.push({ role: "user", content: "Continue. Call observe or the next action." });
      continue;
    }

    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const use of toolUses) {
      const args = (use.input ?? {}) as Record<string, unknown>;
      try {
        switch (use.name) {
          case "observe": {
            const snap = await snapshot(page);
            results.push(observeResult(use.id, snap));
            break;
          }
          case "navigate": {
            await emit("navigate", String(args.url));
            await page.goto(String(args.url), { waitUntil: "domcontentloaded", timeout: 45000 });
            results.push(observeResult(use.id, await snapshot(page)));
            break;
          }
          case "click": {
            await emit("click", `ref ${args.ref}`);
            await page.click(`[data-agent-ref="${Number(args.ref)}"]`, { timeout: 15000 });
            await page.waitForTimeout(800);
            results.push(observeResult(use.id, await snapshot(page)));
            break;
          }
          case "type": {
            const raw = String(args.text ?? "");
            const value = raw.includes(SECRET_PASSWORD)
              ? raw.replace(SECRET_PASSWORD, credentials?.password ?? "")
              : raw;
            await emit("type", `ref ${args.ref}: ${raw.includes(SECRET_PASSWORD) ? "«password»" : raw.slice(0, 40)}`);
            const locator = page.locator(`[data-agent-ref="${Number(args.ref)}"]`);
            await locator.fill(value, { timeout: 15000 });
            if (args.submit) await locator.press("Enter");
            await page.waitForTimeout(600);
            results.push(observeResult(use.id, await snapshot(page)));
            break;
          }
          case "select": {
            await emit("select", `ref ${args.ref} = ${args.value}`);
            await page.selectOption(`[data-agent-ref="${Number(args.ref)}"]`, String(args.value), { timeout: 15000 });
            results.push(observeResult(use.id, await snapshot(page)));
            break;
          }
          case "finish": {
            const externalUrl = (args.external_url as string) || page.url();
            await emit("finish", `posted: ${externalUrl}`);
            return { status: "succeeded", externalUrl, note: String(args.note ?? "Posted") };
          }
          case "request_human": {
            await emit("needs_human", String(args.reason));
            return { status: "needs_human", reason: String(args.reason) };
          }
          default:
            results.push({
              type: "tool_result",
              tool_use_id: use.id,
              content: `Unknown tool ${use.name}`,
              is_error: true,
            });
        }
      } catch (err) {
        results.push({
          type: "tool_result",
          tool_use_id: use.id,
          content: `Action failed: ${(err as Error).message}. Call observe and try a different element.`,
          is_error: true,
        });
      }
    }
    messages.push({ role: "user", content: results });
  }

  return { status: "failed", error: `Exceeded ${maxSteps} steps without completing the posting.` };
}
