import Anthropic from "@anthropic-ai/sdk";
import { env } from "@/lib/env";

let client: Anthropic | null = null;

export function getAnthropic(): Anthropic {
  if (!client) {
    client = new Anthropic({ apiKey: env.anthropicKey() });
  }
  return client;
}

/**
 * Calls Claude and parses a single JSON object from the response. Used for
 * structured tasks (drafting JDs, generating/scoring screening questions).
 * Throws if no parseable JSON is returned.
 */
export async function generateJSON<T = unknown>(opts: {
  system: string;
  prompt: string;
  maxTokens?: number;
}): Promise<T> {
  const anthropic = getAnthropic();
  const res = await anthropic.messages.create({
    model: env.anthropicModel(),
    max_tokens: opts.maxTokens ?? 2048,
    system: `${opts.system}\n\nRespond with ONLY a single valid JSON value. No prose, no markdown fences.`,
    messages: [{ role: "user", content: opts.prompt }],
  });
  const text = res.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  return parseJson<T>(text);
}

export function parseJson<T>(text: string): T {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // Tolerate accidental code fences or surrounding prose.
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (fenced) return JSON.parse(fenced[1].trim()) as T;
    const start = trimmed.search(/[[{]/);
    const end = Math.max(trimmed.lastIndexOf("}"), trimmed.lastIndexOf("]"));
    if (start !== -1 && end !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as T;
    }
    throw new Error(`Could not parse JSON from model output: ${trimmed.slice(0, 200)}`);
  }
}
