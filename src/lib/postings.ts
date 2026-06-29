import { generateJSON } from "@/lib/ai";

export interface DraftedPosting {
  title: string;
  description: string; // markdown
  requirements: string[];
  location: string | null;
  employment_type: string | null;
  comp_min: number | null;
  comp_max: number | null;
  comp_currency: string;
}

/**
 * Turns a free-text brief ("senior backend engineer, remote US, ~$180k") into a
 * structured, polished job posting using Claude.
 */
export async function draftJobPosting(
  brief: string,
  orgName: string,
): Promise<DraftedPosting> {
  return generateJSON<DraftedPosting>({
    system: `You are an expert technical recruiter writing a job posting for ${orgName}. Produce a compelling, concrete posting. The description must be GitHub-flavored markdown with sections (About the role, What you'll do, What we're looking for). Keep it honest and specific; do not invent unrealistic perks.`,
    prompt: `Brief: ${brief}

Return JSON with this exact shape:
{
  "title": string,
  "description": string (markdown),
  "requirements": string[] (4-7 concise bullet points),
  "location": string | null,
  "employment_type": string | null (e.g. "Full-time"),
  "comp_min": number | null (annual, integer),
  "comp_max": number | null (annual, integer),
  "comp_currency": string (e.g. "USD")
}`,
    maxTokens: 2048,
  });
}
