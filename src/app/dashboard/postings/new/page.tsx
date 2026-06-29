import Link from "next/link";
import { Card, CardBody, Button, Input, Textarea, Label } from "@/components/ui";
import { createDraftPosting } from "../actions";

export default function NewPostingPage() {
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-slate-900">New job posting</h1>
      <p className="mt-1 text-slate-600">
        Start a draft manually, or{" "}
        <Link href="/dashboard/agent" className="text-brand-600 hover:underline">
          let the hiring agent draft it for you
        </Link>
        .
      </p>

      <Card className="mt-6">
        <CardBody>
          <form action={createDraftPosting} className="space-y-3">
            <div>
              <Label htmlFor="title">Title</Label>
              <Input id="title" name="title" required placeholder="Senior Backend Engineer" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="location">Location</Label>
                <Input id="location" name="location" placeholder="Remote (US)" />
              </div>
              <div>
                <Label htmlFor="employment_type">Employment type</Label>
                <Input id="employment_type" name="employment_type" placeholder="Full-time" />
              </div>
            </div>
            <div>
              <Label htmlFor="description">Description (markdown)</Label>
              <Textarea id="description" name="description" rows={8} />
            </div>
            <Button type="submit">Create draft</Button>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
