export const dynamic = "force-dynamic";

/** Confirmation page — its URL is the "published" posting URL the agent reports. */
export default function PostedPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { title?: string };
}) {
  return (
    <main style={{ maxWidth: 640, margin: "40px auto", fontFamily: "system-ui", padding: 16 }}>
      <h1>✅ Job posted</h1>
      <p>
        <strong>{searchParams.title ?? "Your job"}</strong> is now live on DemoBoard.
      </p>
      <p style={{ color: "#555" }}>Posting ID: {params.id}</p>
    </main>
  );
}
