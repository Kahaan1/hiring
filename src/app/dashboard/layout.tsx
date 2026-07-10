import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { Button } from "@/components/ui";
import { signOut } from "./actions";

const nav = [
  { href: "/dashboard", label: "Overview" },
  { href: "/dashboard/agent", label: "Hiring Agent" },
  { href: "/dashboard/postings", label: "Job Postings" },
  { href: "/dashboard/applications", label: "Applicants" },
  { href: "/dashboard/connections", label: "Job Boards" },
  { href: "/dashboard/runs", label: "Posting Runs" },
];

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white p-4 md:block">
        <div className="px-2 py-2">
          <p className="text-sm font-semibold text-slate-900">{session.org.name}</p>
          <p className="text-xs text-slate-500">{session.user.email}</p>
        </div>
        <nav className="mt-4 space-y-1">
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="block rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <form action={signOut} className="mt-6 px-1">
          <Button variant="ghost" size="sm" type="submit">
            Sign out
          </Button>
        </form>
      </aside>
      <main className="flex-1 bg-slate-50">
        <div className="mx-auto max-w-5xl px-6 py-8">{children}</div>
      </main>
    </div>
  );
}
