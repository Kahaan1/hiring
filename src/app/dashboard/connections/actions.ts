"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAdapter } from "@/lib/boards/registry";

/**
 * Creates or updates a job-board connection for the org from the settings form.
 * Config fields are derived from the adapter definition.
 */
export async function saveConnection(provider: string, formData: FormData) {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();
  const adapter = getAdapter(provider);
  if (!adapter) throw new Error("Unknown provider");

  const config: Record<string, unknown> = {};
  for (const field of adapter.configFields) {
    const value = String(formData.get(field.key) ?? "").trim();
    if (value) config[field.key] = value;
  }
  const enabled = formData.get("enabled") === "on";
  const label = String(formData.get("label") ?? "").trim() || adapter.label;

  const { data: existing } = await supabase
    .from("job_board_connections")
    .select("id")
    .eq("org_id", session.org.id)
    .eq("provider", provider)
    .maybeSingle();

  if (existing) {
    await supabase
      .from("job_board_connections")
      .update({ label, config, enabled })
      .eq("id", existing.id);
  } else {
    await supabase.from("job_board_connections").insert({
      org_id: session.org.id,
      provider,
      label,
      config,
      enabled,
    });
  }
  revalidatePath("/dashboard/connections");
}
