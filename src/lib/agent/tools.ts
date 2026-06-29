import type Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ApplicationStatus, Database } from "@/lib/db/types";
import { slugify } from "@/lib/utils";
import { draftJobPosting } from "@/lib/postings";
import { generateScreeningQuestions, scoreApplication } from "@/lib/screening";
import { publishPosting } from "@/lib/boards/publish";
import { referCandidate } from "@/lib/referrals";
import { webSearch, browseUrl } from "@/lib/browser/web";

export interface AgentContext {
  supabase: SupabaseClient<Database>;
  orgId: string;
  orgName: string;
  userId: string;
}

export const agentTools: Anthropic.Tool[] = [
  {
    name: "web_search",
    description:
      "Search the web for information (salary benchmarks, market data, competitor job descriptions). Returns top results with titles, URLs and snippets.",
    input_schema: {
      type: "object",
      properties: { query: { type: "string" } },
      required: ["query"],
    },
  },
  {
    name: "browse_url",
    description: "Fetch a web page and return its readable text content.",
    input_schema: {
      type: "object",
      properties: { url: { type: "string" } },
      required: ["url"],
    },
  },
  {
    name: "draft_job_posting",
    description:
      "Draft a structured job posting from a free-text brief and save it as a DRAFT. Returns the new posting id. Does NOT publish it.",
    input_schema: {
      type: "object",
      properties: {
        brief: {
          type: "string",
          description: "Free-text description of the role, level, location, comp, etc.",
        },
      },
      required: ["brief"],
    },
  },
  {
    name: "list_postings",
    description: "List the organization's job postings with their status.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "generate_screening_questions",
    description:
      "Generate (and store) preliminary screening questions for a posting. Returns the questions.",
    input_schema: {
      type: "object",
      properties: {
        posting_id: { type: "string" },
        regenerate: { type: "boolean" },
      },
      required: ["posting_id"],
    },
  },
  {
    name: "publish_posting",
    description:
      "Publish a posting and distribute it to the org's enabled job boards (one-button publish). Returns per-channel results.",
    input_schema: {
      type: "object",
      properties: {
        posting_id: { type: "string" },
        connection_ids: {
          type: "array",
          items: { type: "string" },
          description: "Optional subset of connection ids; omit to use all enabled.",
        },
      },
      required: ["posting_id"],
    },
  },
  {
    name: "list_applications",
    description:
      "List applications, optionally filtered by posting and/or status. Includes candidate name and score.",
    input_schema: {
      type: "object",
      properties: {
        posting_id: { type: "string" },
        status: { type: "string" },
      },
    },
  },
  {
    name: "get_application",
    description:
      "Get full detail for one application: candidate, posting, screening answers and scores.",
    input_schema: {
      type: "object",
      properties: { application_id: { type: "string" } },
      required: ["application_id"],
    },
  },
  {
    name: "score_application",
    description:
      "Score a candidate's screening answers, write the result, and return an overall score, summary and recommendation.",
    input_schema: {
      type: "object",
      properties: { application_id: { type: "string" } },
      required: ["application_id"],
    },
  },
  {
    name: "refer_candidate",
    description:
      "Refer a screened candidate to a hiring manager (emails them and marks the application referred).",
    input_schema: {
      type: "object",
      properties: {
        application_id: { type: "string" },
        manager_id: { type: "string", description: "Optional; defaults to a hiring manager/owner." },
        note: { type: "string" },
      },
      required: ["application_id"],
    },
  },
];

/** Executes a tool call and returns a JSON-serializable result. */
export async function executeTool(
  ctx: AgentContext,
  name: string,
  input: Record<string, unknown>,
): Promise<unknown> {
  const { supabase, orgId } = ctx;

  switch (name) {
    case "web_search":
      return { results: await webSearch(String(input.query)) };

    case "browse_url":
      return await browseUrl(String(input.url));

    case "draft_job_posting": {
      const drafted = await draftJobPosting(String(input.brief), ctx.orgName);
      const { data, error } = await supabase
        .from("job_postings")
        .insert({
          org_id: orgId,
          title: drafted.title,
          slug: slugify(drafted.title),
          description: drafted.description,
          requirements: drafted.requirements,
          location: drafted.location,
          employment_type: drafted.employment_type,
          comp_min: drafted.comp_min,
          comp_max: drafted.comp_max,
          comp_currency: drafted.comp_currency || "USD",
          status: "draft",
          created_by: ctx.userId,
        })
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return { posting_id: data.id, title: data.title, status: data.status };
    }

    case "list_postings": {
      const { data } = await supabase
        .from("job_postings")
        .select("id,title,status,location,created_at")
        .eq("org_id", orgId)
        .order("created_at", { ascending: false });
      return { postings: data ?? [] };
    }

    case "generate_screening_questions": {
      const questions = await generateScreeningQuestions(supabase, {
        postingId: String(input.posting_id),
        orgId,
        regenerate: Boolean(input.regenerate),
      });
      return { questions: questions.map((q) => ({ id: q.id, prompt: q.prompt, weight: q.weight })) };
    }

    case "publish_posting": {
      const outcome = await publishPosting(supabase, {
        postingId: String(input.posting_id),
        orgId,
        connectionIds: (input.connection_ids as string[]) ?? undefined,
      });
      return {
        posting_id: outcome.posting.id,
        status: outcome.posting.status,
        channels: outcome.results,
      };
    }

    case "list_applications": {
      let q = supabase
        .from("applications")
        .select("id,status,score,posting_id,candidate_id,created_at,candidates(name,email)")
        .eq("org_id", orgId)
        .order("score", { ascending: false, nullsFirst: false });
      if (input.posting_id) q = q.eq("posting_id", String(input.posting_id));
      if (input.status) q = q.eq("status", String(input.status) as ApplicationStatus);
      const { data } = await q;
      return { applications: data ?? [] };
    }

    case "get_application": {
      const id = String(input.application_id);
      const { data: app } = await supabase
        .from("applications")
        .select("*,candidates(*),job_postings(title)")
        .eq("id", id)
        .eq("org_id", orgId)
        .single();
      const { data: responses } = await supabase
        .from("screening_responses")
        .select("*,screening_questions(prompt,weight)")
        .eq("application_id", id);
      return { application: app, responses: responses ?? [] };
    }

    case "score_application":
      return await scoreApplication(supabase, {
        applicationId: String(input.application_id),
        orgId,
      });

    case "refer_candidate": {
      const result = await referCandidate(supabase, {
        applicationId: String(input.application_id),
        orgId,
        managerId: input.manager_id ? String(input.manager_id) : undefined,
        note: input.note ? String(input.note) : undefined,
      });
      return {
        referral_id: result.referral.id,
        emailed: result.emailed,
        manager_email: result.managerEmail,
      };
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}
