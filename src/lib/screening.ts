import type { ScreeningQuestion } from "@/lib/db/types";
import type { AppSupabaseClient } from "@/lib/supabase/admin";
import { generateJSON } from "@/lib/ai";
import { clampScore } from "@/lib/utils";

type DB = AppSupabaseClient;

/**
 * Generates preliminary screening questions for a posting and stores them.
 * Idempotent by default: returns existing questions unless `regenerate` is set.
 */
export async function generateScreeningQuestions(
  supabase: DB,
  opts: { postingId: string; orgId: string; regenerate?: boolean; count?: number },
): Promise<ScreeningQuestion[]> {
  const { data: existing } = await supabase
    .from("screening_questions")
    .select("*")
    .eq("posting_id", opts.postingId)
    .order("position", { ascending: true });

  if (existing && existing.length > 0 && !opts.regenerate) {
    return existing;
  }

  const { data: posting } = await supabase
    .from("job_postings")
    .select("*")
    .eq("id", opts.postingId)
    .single();
  if (!posting) throw new Error("Posting not found");

  const count = opts.count ?? 4;
  const generated = await generateJSON<{ questions: { prompt: string; weight: number }[] }>(
    {
      system:
        "You are a recruiter creating SHORT preliminary screening questions (not a full interview). Questions should be answerable in a few sentences and surface dealbreakers, must-have experience, logistics (work authorization, location, availability), and one role-specific depth question.",
      prompt: `Job title: ${posting.title}
Requirements: ${(posting.requirements ?? []).join("; ")}
Location: ${posting.location ?? "n/a"}

Return JSON: { "questions": [ { "prompt": string, "weight": number (1-3, higher = more important) } ] } with exactly ${count} questions.`,
      maxTokens: 1024,
    },
  );

  // Replace any existing questions when regenerating.
  if (existing && existing.length > 0) {
    await supabase.from("screening_questions").delete().eq("posting_id", opts.postingId);
  }

  const rows = generated.questions.slice(0, count).map((q, i) => ({
    org_id: opts.orgId,
    posting_id: opts.postingId,
    prompt: q.prompt,
    weight: Math.max(1, Math.min(3, Math.round(q.weight || 1))),
    position: i,
  }));

  const { data: inserted, error } = await supabase
    .from("screening_questions")
    .insert(rows)
    .select("*");
  if (error) throw new Error(`Failed to store questions: ${error.message}`);
  return (inserted ?? []).sort((a, b) => a.position - b.position);
}

export interface ScoringResult {
  applicationId: string;
  overallScore: number;
  summary: string;
  recommendation: "refer" | "review" | "reject";
  perQuestion: { questionId: string; score: number; rationale: string }[];
}

/**
 * Scores all of a candidate's screening answers with Claude, writes per-answer
 * scores + an overall weighted score and summary onto the application, and
 * advances the application status. Returns a recommendation based on the org's
 * screening threshold.
 */
export async function scoreApplication(
  supabase: DB,
  opts: { applicationId: string; orgId: string },
): Promise<ScoringResult> {
  const { data: application } = await supabase
    .from("applications")
    .select("*")
    .eq("id", opts.applicationId)
    .single();
  if (!application) throw new Error("Application not found");

  const [{ data: posting }, { data: questions }, { data: responses }, { data: org }] =
    await Promise.all([
      supabase.from("job_postings").select("*").eq("id", application.posting_id).single(),
      supabase
        .from("screening_questions")
        .select("*")
        .eq("posting_id", application.posting_id)
        .order("position", { ascending: true }),
      supabase
        .from("screening_responses")
        .select("*")
        .eq("application_id", opts.applicationId),
      supabase.from("organizations").select("*").eq("id", opts.orgId).single(),
    ]);

  if (!posting) throw new Error("Posting not found");
  const qs = questions ?? [];
  const rs = responses ?? [];
  const byQuestion = new Map(rs.map((r) => [r.question_id, r]));

  const qa = qs.map((q) => ({
    questionId: q.id,
    weight: q.weight,
    question: q.prompt,
    answer: byQuestion.get(q.id)?.answer ?? "(no answer)",
  }));

  const scored = await generateJSON<{
    summary: string;
    items: { questionId: string; score: number; rationale: string }[];
  }>({
    system:
      "You are an impartial hiring screener. Score each answer 0-100 for how well it meets the role's bar. Be fair but rigorous; penalize non-answers and missing must-haves. Provide a one-sentence rationale per answer and a 2-3 sentence overall summary for the hiring manager.",
    prompt: `Role: ${posting.title}
Requirements: ${(posting.requirements ?? []).join("; ")}

Answers:
${qa
  .map(
    (x, i) =>
      `${i + 1}. [questionId=${x.questionId}] Q: ${x.question}\n   A: ${x.answer}`,
  )
  .join("\n")}

Return JSON: { "summary": string, "items": [ { "questionId": string, "score": number, "rationale": string } ] }`,
    maxTokens: 1500,
  });

  const scoreById = new Map(scored.items.map((i) => [i.questionId, i]));

  // Persist per-answer scores.
  for (const q of qs) {
    const item = scoreById.get(q.id);
    if (!item) continue;
    await supabase
      .from("screening_responses")
      .update({ score: clampScore(item.score), rationale: item.rationale })
      .eq("application_id", opts.applicationId)
      .eq("question_id", q.id);
  }

  // Weighted overall.
  let weightSum = 0;
  let weighted = 0;
  for (const q of qs) {
    const item = scoreById.get(q.id);
    const s = clampScore(item?.score ?? 0);
    weighted += s * q.weight;
    weightSum += q.weight;
  }
  const overall = weightSum > 0 ? clampScore(weighted / weightSum) : 0;

  const threshold = org?.screening_threshold ?? 70;
  const recommendation: ScoringResult["recommendation"] =
    overall >= threshold ? "refer" : overall >= threshold - 20 ? "review" : "reject";

  await supabase
    .from("applications")
    .update({
      score: overall,
      summary: scored.summary,
      status: "screened",
    })
    .eq("id", opts.applicationId);

  return {
    applicationId: opts.applicationId,
    overallScore: overall,
    summary: scored.summary,
    recommendation,
    perQuestion: qs.map((q) => {
      const item = scoreById.get(q.id);
      return {
        questionId: q.id,
        score: clampScore(item?.score ?? 0),
        rationale: item?.rationale ?? "",
      };
    }),
  };
}
