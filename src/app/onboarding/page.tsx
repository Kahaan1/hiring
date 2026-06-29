import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, CardBody, Button, Input, Label } from "@/components/ui";
import { createOrganization } from "./actions";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // If the user already belongs to an org, skip onboarding.
  const { data: membership } = await supabase
    .from("memberships")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (membership) redirect("/dashboard");

  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-6">
      <Card className="w-full">
        <CardBody>
          <h1 className="text-2xl font-bold text-slate-900">Create your organization</h1>
          <p className="mt-1 text-sm text-slate-600">
            This is the company you&apos;re hiring for. You can invite teammates later.
          </p>
          <form action={createOrganization} className="mt-6 space-y-3">
            <div>
              <Label htmlFor="name">Organization name</Label>
              <Input id="name" name="name" required placeholder="Acme Robotics" />
            </div>
            <Button type="submit" className="w-full">
              Create organization
            </Button>
          </form>
        </CardBody>
      </Card>
    </main>
  );
}
