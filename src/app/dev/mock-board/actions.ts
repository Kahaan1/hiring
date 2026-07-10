"use server";

import { redirect } from "next/navigation";

/**
 * A stand-in "job board" used to validate the browser-posting agent end to end
 * without hitting a real site. It accepts a posting form and redirects to a
 * confirmation page whose URL doubles as the "published" posting URL.
 */
export async function submitMockJob(formData: FormData) {
  const title = String(formData.get("title") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim();

  // Simulate a step only a human could clear (e.g. an emailed 2FA code).
  if (formData.get("require_code") === "1" && code !== "424242") {
    redirect(`/dev/mock-board?error=code`);
  }
  if (!title) {
    redirect(`/dev/mock-board?error=title`);
  }
  const id = Math.random().toString(36).slice(2, 10);
  redirect(`/dev/mock-board/posted/${id}?title=${encodeURIComponent(title)}`);
}
