import { submitMockJob } from "./actions";

export const dynamic = "force-dynamic";

/**
 * Mock job board "post a job" page. Plain server-rendered form so the browser
 * agent (and Playwright tests) can drive it. Add ?require_code=1 to simulate a
 * human-only 2FA step (the agent will call request_human).
 */
export default function MockBoardPage({
  searchParams,
}: {
  searchParams: { error?: string; require_code?: string };
}) {
  const requireCode = searchParams.require_code === "1";
  return (
    <main style={{ maxWidth: 640, margin: "40px auto", fontFamily: "system-ui", padding: 16 }}>
      <h1>DemoBoard — Post a job</h1>
      <p style={{ color: "#555" }}>A sandbox board for testing the posting agent.</p>
      {searchParams.error === "title" && <p style={{ color: "crimson" }}>Title is required.</p>}
      {searchParams.error === "code" && <p style={{ color: "crimson" }}>Incorrect verification code.</p>}

      <form action={submitMockJob} style={{ display: "grid", gap: 12, marginTop: 16 }}>
        {requireCode && <input type="hidden" name="require_code" value="1" />}
        <label>
          Job title
          <input name="title" aria-label="Job title" style={inp} />
        </label>
        <label>
          Location
          <input name="location" aria-label="Location" style={inp} />
        </label>
        <label>
          Employment type
          <input name="employment_type" aria-label="Employment type" style={inp} />
        </label>
        <label>
          Description
          <textarea name="description" aria-label="Job description" rows={6} style={inp} />
        </label>
        <label>
          Application URL
          <input name="apply_url" aria-label="Application URL" style={inp} />
        </label>
        {requireCode && (
          <label>
            Verification code (sent to your phone)
            <input name="code" aria-label="Verification code" style={inp} />
          </label>
        )}
        <button type="submit" style={btn}>Publish job</button>
      </form>
    </main>
  );
}

const inp: React.CSSProperties = { display: "block", width: "100%", padding: 8, marginTop: 4, border: "1px solid #ccc", borderRadius: 6 };
const btn: React.CSSProperties = { padding: "10px 16px", background: "#1d4ed8", color: "white", border: 0, borderRadius: 6, cursor: "pointer" };
