import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, CardBody, Badge, ScoreBadge } from "@/components/ui";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Row = {
  id: string;
  status: string;
  score: number | null;
  created_at: string;
  candidates: { name: string; email: string } | null;
  job_postings: { title: string } | null;
};

export default async function ApplicationsPage() {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();
  const { data } = await supabase
    .from("applications")
    .select("id,status,score,created_at,candidates(name,email),job_postings(title)")
    .eq("org_id", session.org.id)
    .order("score", { ascending: false, nullsFirst: false });

  const rows = (data ?? []) as unknown as Row[];

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Applicants</h1>
      <p className="mt-1 text-slate-600">Ranked by screening score. Highest first.</p>

      <Card className="mt-6">
        <CardBody className="p-0">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 text-left text-slate-500">
              <tr>
                <th className="px-5 py-3">Candidate</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Score</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Applied</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-6 text-center text-slate-500">
                    No applicants yet.
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-5 py-3">
                    <Link href={`/dashboard/applications/${r.id}`} className="font-medium text-brand-700 hover:underline">
                      {r.candidates?.name ?? "—"}
                    </Link>
                    <div className="text-xs text-slate-400">{r.candidates?.email}</div>
                  </td>
                  <td className="px-5 py-3 text-slate-700">{r.job_postings?.title ?? "—"}</td>
                  <td className="px-5 py-3"><ScoreBadge score={r.score} /></td>
                  <td className="px-5 py-3"><Badge>{r.status}</Badge></td>
                  <td className="px-5 py-3 text-slate-500">{formatDate(r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>
    </div>
  );
}
