"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils";

/** Creates an org (caller becomes owner) and seeds default board connections. */
export async function createOrganization(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Organization name is required.");

  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: org, error } = await supabase.rpc("create_org_with_owner", {
    p_name: name,
    p_slug: slugify(name),
  } as never);
  if (error) throw new Error(error.message);

  const newOrg = org as unknown as { id: string };

  // Default connections: hosted careers page + public feed are on by default.
  await supabase.from("job_board_connections").insert([
    { org_id: newOrg.id, provider: "hosted", label: "Hosted Careers Page", enabled: true },
    { org_id: newOrg.id, provider: "rss", label: "Public Jobs Feed", enabled: true },
  ]);

  redirect("/dashboard");
}
