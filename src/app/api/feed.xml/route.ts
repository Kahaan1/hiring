import { createSupabaseServerClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

/** Public RSS feed of all published roles (the RssFeedAdapter's output). */
export async function GET() {
  // Anon role: published postings are world-readable via RLS.
  const supabase = createSupabaseServerClient();
  const { data: postings } = await supabase
    .from("job_postings")
    .select("*")
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(100);

  const base = env.appUrl().replace(/\/$/, "");
  const items = (postings ?? [])
    .map((p) => {
      const link = `${base}/jobs/${p.slug}`;
      const desc = [p.location, p.employment_type].filter(Boolean).join(" • ");
      return `    <item>
      <title>${escapeXml(p.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <description>${escapeXml(desc)}</description>
      <pubDate>${new Date(p.published_at ?? p.created_at).toUTCString()}</pubDate>
    </item>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Open Roles</title>
    <link>${base}/jobs</link>
    <description>Open positions</description>
${items}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
