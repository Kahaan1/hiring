/**
 * Hand-written database types that mirror supabase/migrations/0001_init.sql.
 * Kept in sync manually (the schema is small and stable). These give us
 * end-to-end typing on the Supabase client without a codegen step.
 *
 * NOTE: these are `type` aliases, not `interface`s, on purpose — only type
 * aliases are assignable to `Record<string, unknown>`, which Supabase's
 * `GenericSchema` constraint requires. Using `interface` here makes every query
 * resolve to `never`.
 */

export type MemberRole = "owner" | "recruiter" | "hiring_manager";
export type PostingStatus = "draft" | "published" | "closed";
export type ApplicationStatus =
  | "applied"
  | "screening"
  | "screened"
  | "referred"
  | "rejected";
export type DistributionStatus =
  | "pending"
  | "published"
  | "failed"
  | "skipped";
export type ReferralStatus = "pending" | "accepted" | "declined";
export type AgentEventRole = "user" | "assistant" | "tool" | "system";
export type AgentEventKind = "message" | "tool_call" | "tool_result";

export type Organization = {
  id: string;
  name: string;
  slug: string;
  screening_threshold: number;
  created_at: string;
};

export type Profile = {
  id: string;
  email: string;
  full_name: string | null;
  created_at: string;
};

export type Membership = {
  id: string;
  org_id: string;
  user_id: string;
  role: MemberRole;
  created_at: string;
};

export type JobPosting = {
  id: string;
  org_id: string;
  title: string;
  slug: string;
  description: string;
  requirements: string[];
  location: string | null;
  employment_type: string | null;
  comp_min: number | null;
  comp_max: number | null;
  comp_currency: string;
  status: PostingStatus;
  created_by: string | null;
  published_at: string | null;
  created_at: string;
};

export type ConnectionKind = "api" | "webhook" | "browser";

export type JobBoardConnection = {
  id: string;
  org_id: string;
  provider: string;
  label: string;
  config: Record<string, unknown>;
  enabled: boolean;
  kind: ConnectionKind;
  post_url: string | null;
  login_url: string | null;
  username: string | null;
  field_hints: Record<string, unknown>;
  created_at: string;
};

export type BoardCredential = {
  id: string;
  org_id: string;
  connection_id: string;
  secret_ciphertext: string;
  nonce: string;
  auth_tag: string;
  created_at: string;
  updated_at: string;
};

export type PostingRunStatus =
  | "queued"
  | "running"
  | "needs_human"
  | "succeeded"
  | "failed"
  | "canceled";

export type PostingRun = {
  id: string;
  org_id: string;
  posting_id: string;
  connection_id: string | null;
  status: PostingRunStatus;
  trigger_run_id: string | null;
  live_view_url: string | null;
  external_url: string | null;
  error: string | null;
  created_at: string;
  updated_at: string;
};

export type PostingRunEvent = {
  id: string;
  run_id: string;
  org_id: string;
  type: string;
  message: string | null;
  screenshot_url: string | null;
  created_at: string;
};

export type JobDistribution = {
  id: string;
  org_id: string;
  posting_id: string;
  connection_id: string | null;
  provider: string;
  external_id: string | null;
  url: string | null;
  status: DistributionStatus;
  detail: string | null;
  created_at: string;
};

export type Candidate = {
  id: string;
  org_id: string;
  name: string;
  email: string;
  phone: string | null;
  resume_url: string | null;
  source: string | null;
  created_at: string;
};

export type Application = {
  id: string;
  org_id: string;
  posting_id: string;
  candidate_id: string;
  status: ApplicationStatus;
  score: number | null;
  summary: string | null;
  created_at: string;
};

export type ScreeningQuestion = {
  id: string;
  org_id: string;
  posting_id: string;
  prompt: string;
  weight: number;
  position: number;
  created_at: string;
};

export type ScreeningResponse = {
  id: string;
  org_id: string;
  application_id: string;
  question_id: string;
  answer: string;
  score: number | null;
  rationale: string | null;
  created_at: string;
};

export type Referral = {
  id: string;
  org_id: string;
  application_id: string;
  hiring_manager_id: string | null;
  note: string | null;
  status: ReferralStatus;
  created_at: string;
};

export type AgentRun = {
  id: string;
  org_id: string;
  user_id: string | null;
  title: string | null;
  created_at: string;
};

export type AgentEvent = {
  id: string;
  run_id: string;
  org_id: string;
  role: AgentEventRole;
  kind: AgentEventKind;
  tool_name: string | null;
  content: unknown;
  created_at: string;
};

type Table<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      organizations: Table<Organization>;
      profiles: Table<Profile>;
      memberships: Table<Membership>;
      job_postings: Table<JobPosting>;
      job_board_connections: Table<JobBoardConnection>;
      job_distributions: Table<JobDistribution>;
      candidates: Table<Candidate>;
      applications: Table<Application>;
      screening_questions: Table<ScreeningQuestion>;
      screening_responses: Table<ScreeningResponse>;
      referrals: Table<Referral>;
      agent_runs: Table<AgentRun>;
      agent_events: Table<AgentEvent>;
      board_credentials: Table<BoardCredential>;
      posting_runs: Table<PostingRun>;
      posting_run_events: Table<PostingRunEvent>;
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
