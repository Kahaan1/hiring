import type Anthropic from "@anthropic-ai/sdk";
import { getAnthropic } from "@/lib/ai";
import { env } from "@/lib/env";
import { agentTools, executeTool, type AgentContext } from "./tools";

export type AgentStreamEvent =
  | { type: "text"; text: string }
  | { type: "tool_call"; tool: string; input: unknown }
  | { type: "tool_result"; tool: string; ok: boolean; result: unknown }
  | { type: "done"; finalText: string }
  | { type: "error"; message: string };

const SYSTEM_PROMPT = `You are the hiring agent for {ORG} — an autonomous assistant that helps a recruiter run hiring end to end.

Your capabilities (via tools):
- Research the web for salary benchmarks and competitor postings (web_search, browse_url).
- Draft job postings from a brief (draft_job_posting) — saved as a draft for review.
- Generate preliminary screening questions (generate_screening_questions).
- Publish a posting to all connected job boards with one action (publish_posting).
- Review applicants, score their screening answers (list_applications, get_application, score_application).
- Refer strong candidates to a hiring manager (refer_candidate).

Guidelines:
- Be concise and action-oriented. When the user asks you to do something, use the tools to actually do it rather than just describing it.
- Before publishing, make sure a draft exists; publishing distributes to live channels, so only publish when the user clearly intends to.
- When you draft a posting, tell the user the posting id and offer to publish or add screening questions.
- After scoring, state the score and your recommendation; offer to refer when a candidate clears the bar.
- Use real data from the tools. Never invent candidate or posting ids.`;

const MAX_TURNS = 8;

async function logEvent(
  ctx: AgentContext,
  runId: string,
  role: "user" | "assistant" | "tool" | "system",
  kind: "message" | "tool_call" | "tool_result",
  content: unknown,
  toolName?: string,
) {
  await ctx.supabase.from("agent_events").insert({
    run_id: runId,
    org_id: ctx.orgId,
    role,
    kind,
    tool_name: toolName ?? null,
    content: content as never,
  });
}

/**
 * Runs one user turn through the Claude tool-use loop, yielding events as it
 * goes (assistant text, tool calls, tool results) and logging everything to
 * agent_events. `history` is the prior conversation as Anthropic message params.
 */
export async function* runAgent(opts: {
  ctx: AgentContext;
  runId: string;
  history: Anthropic.MessageParam[];
  userMessage: string;
}): AsyncGenerator<AgentStreamEvent> {
  const { ctx, runId } = opts;
  const anthropic = getAnthropic();
  const system = SYSTEM_PROMPT.replace("{ORG}", ctx.orgName);

  const messages: Anthropic.MessageParam[] = [
    ...opts.history,
    { role: "user", content: opts.userMessage },
  ];
  await logEvent(ctx, runId, "user", "message", { text: opts.userMessage });

  let finalText = "";

  try {
    for (let turn = 0; turn < MAX_TURNS; turn++) {
      const response = await anthropic.messages.create({
        model: env.anthropicModel(),
        max_tokens: 2048,
        system,
        tools: agentTools,
        messages,
      });

      const toolUses = response.content.filter(
        (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
      );
      const texts = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("");

      if (texts) {
        finalText = texts;
        await logEvent(ctx, runId, "assistant", "message", { text: texts });
        yield { type: "text", text: texts };
      }

      // Record the assistant turn (including tool_use blocks) for the next call.
      messages.push({ role: "assistant", content: response.content });

      if (toolUses.length === 0) {
        yield { type: "done", finalText };
        return;
      }

      // Execute each requested tool and feed results back.
      const toolResults: Anthropic.ToolResultBlockParam[] = [];
      for (const use of toolUses) {
        const input = (use.input ?? {}) as Record<string, unknown>;
        await logEvent(ctx, runId, "assistant", "tool_call", input, use.name);
        yield { type: "tool_call", tool: use.name, input };

        try {
          const result = await executeTool(ctx, use.name, input);
          await logEvent(ctx, runId, "tool", "tool_result", result, use.name);
          yield { type: "tool_result", tool: use.name, ok: true, result };
          toolResults.push({
            type: "tool_result",
            tool_use_id: use.id,
            content: JSON.stringify(result).slice(0, 100000),
          });
        } catch (err) {
          const message = (err as Error).message;
          await logEvent(ctx, runId, "tool", "tool_result", { error: message }, use.name);
          yield { type: "tool_result", tool: use.name, ok: false, result: { error: message } };
          toolResults.push({
            type: "tool_result",
            tool_use_id: use.id,
            content: `Error: ${message}`,
            is_error: true,
          });
        }
      }

      messages.push({ role: "user", content: toolResults });
    }

    yield { type: "done", finalText };
  } catch (err) {
    yield { type: "error", message: (err as Error).message };
  }
}
