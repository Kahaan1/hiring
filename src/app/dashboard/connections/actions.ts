"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAdapter } from "@/lib/boards/registry";
import { encryptSecret, hasEncryptionKey } from "@/lib/crypto";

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

const browserSchema = z.object({
  label: z.string().min(1).max(120),
  post_url: z.string().url(),
  login_url: z.string().url().optional().or(z.literal("")),
  username: z.string().max(200).optional(),
  password: z.string().max(500).optional(),
  enabled: z.boolean(),
});

/**
 * Creates/updates a BROWSER job-board connection: the agent posts to `post_url`
 * by driving a real browser. The password is encrypted (AES-256-GCM) into
 * `board_credentials`; it is never stored in plaintext or returned to the client.
 */
export async function saveBrowserConnection(
  connectionId: string | null,
  formData: FormData,
) {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();

  const parsed = browserSchema.safeParse({
    label: String(formData.get("label") ?? "").trim(),
    post_url: String(formData.get("post_url") ?? "").trim(),
    login_url: String(formData.get("login_url") ?? "").trim(),
    username: String(formData.get("username") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
    enabled: formData.get("enabled") === "on",
  });
  if (!parsed.success) {
    throw new Error(`Invalid input: ${parsed.error.issues.map((i) => i.message).join(", ")}`);
  }
  const v = parsed.data;

  const row = {
    org_id: session.org.id,
    provider: "browser",
    kind: "browser" as const,
    label: v.label,
    post_url: v.post_url,
    login_url: v.login_url || null,
    username: v.username || null,
    enabled: v.enabled,
    config: {},
  };

  let id = connectionId;
  if (id) {
    await supabase.from("job_board_connections").update(row).eq("id", id).eq("org_id", session.org.id);
  } else {
    const { data, error } = await supabase
      .from("job_board_connections")
      .insert(row)
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    id = data.id;
  }

  // Encrypt + store the password only when provided (leave existing on blank).
  if (v.password && v.password.length > 0) {
    if (!hasEncryptionKey()) {
      throw new Error("CREDENTIALS_ENC_KEY is not set — cannot store the board password securely.");
    }
    const enc = encryptSecret(v.password);
    await supabase.from("board_credentials").upsert(
      {
        org_id: session.org.id,
        connection_id: id!,
        secret_ciphertext: enc.ciphertext,
        nonce: enc.nonce,
        auth_tag: enc.authTag,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "connection_id" },
    );
  }

  revalidatePath("/dashboard/connections");
}

export async function deleteBrowserConnection(connectionId: string) {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();
  await supabase
    .from("job_board_connections")
    .delete()
    .eq("id", connectionId)
    .eq("org_id", session.org.id)
    .eq("kind", "browser");
  revalidatePath("/dashboard/connections");
}
