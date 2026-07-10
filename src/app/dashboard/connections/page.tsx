import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listAdapters } from "@/lib/boards/registry";
import { hasTrigger } from "@/lib/env";
import { hasEncryptionKey } from "@/lib/crypto";
import type { JobBoardConnection } from "@/lib/db/types";
import { Card, CardBody, Button, Input, Label, Badge } from "@/components/ui";
import { saveConnection, saveBrowserConnection, deleteBrowserConnection } from "./actions";

export const dynamic = "force-dynamic";

export default async function ConnectionsPage() {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();
  const { data: connections } = await supabase
    .from("job_board_connections")
    .select("*")
    .eq("org_id", session.org.id);

  const all = (connections ?? []) as JobBoardConnection[];
  const adapterConns = new Map(all.filter((c) => c.kind !== "browser").map((c) => [c.provider, c]));
  const browserConns = all.filter((c) => c.kind === "browser");
  const browserReady = hasTrigger() && hasEncryptionKey();

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Job boards</h1>
      <p className="mt-1 text-slate-600">
        Connect channels. When you publish a posting, it goes to every enabled
        channel at once. The hosted careers page and public feed need no setup.
      </p>

      {/* Browser boards — the agent posts to real sites */}
      <div className="mt-8">
        <h2 className="text-lg font-semibold text-slate-900">Browser-agent boards</h2>
        <p className="mt-1 text-sm text-slate-600">
          Add any board with a &quot;post a job&quot; page. On publish, the browser agent
          logs in (if needed), fills the form, and submits — pausing for you if it hits a
          CAPTCHA or 2FA.
        </p>
        {!browserReady && (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            To enable browser posting, set <code>TRIGGER_SECRET_KEY</code>,
            <code> BROWSERBASE_API_KEY</code>/<code>BROWSERBASE_PROJECT_ID</code>, and
            <code> CREDENTIALS_ENC_KEY</code>. You can still save boards now.
          </div>
        )}

        <div className="mt-4 space-y-4">
          {browserConns.map((c) => (
            <Card key={c.id}>
              <CardBody>
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-slate-900">{c.label}</h3>
                  <div className="flex items-center gap-2">
                    <Badge>{c.enabled ? "enabled" : "skipped"}</Badge>
                    <form action={deleteBrowserConnection.bind(null, c.id)}>
                      <Button type="submit" variant="ghost" size="sm">Remove</Button>
                    </form>
                  </div>
                </div>
                <BrowserForm connection={c} />
              </CardBody>
            </Card>
          ))}

          <Card>
            <CardBody>
              <h3 className="font-semibold text-slate-900">Add a browser board</h3>
              <BrowserForm connection={null} />
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Built-in adapter channels */}
      <h2 className="mt-10 text-lg font-semibold text-slate-900">Built-in channels</h2>
      <div className="mt-4 space-y-4">
        {listAdapters().map((adapter) => {
          const conn = adapterConns.get(adapter.provider);
          const config = (conn?.config ?? {}) as Record<string, unknown>;
          return (
            <Card key={adapter.provider}>
              <CardBody>
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-slate-900">{adapter.label}</h3>
                      {conn ? (
                        <Badge>{conn.enabled ? "enabled" : "skipped"}</Badge>
                      ) : adapter.requiresConfig ? (
                        <span className="text-xs text-slate-400">not connected</span>
                      ) : (
                        <span className="text-xs text-green-600">ready</span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{adapter.description}</p>
                  </div>
                </div>

                <form
                  action={saveConnection.bind(null, adapter.provider)}
                  className="mt-4 space-y-3 border-t border-slate-100 pt-4"
                >
                  <div>
                    <Label htmlFor={`${adapter.provider}-label`}>Label</Label>
                    <Input id={`${adapter.provider}-label`} name="label" defaultValue={conn?.label ?? adapter.label} />
                  </div>
                  {adapter.configFields.map((f) => (
                    <div key={f.key}>
                      <Label htmlFor={`${adapter.provider}-${f.key}`}>{f.label}</Label>
                      <Input
                        id={`${adapter.provider}-${f.key}`}
                        name={f.key}
                        type={f.secret ? "password" : "text"}
                        defaultValue={String(config[f.key] ?? "")}
                        placeholder={f.secret ? "••••••" : ""}
                      />
                    </div>
                  ))}
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" name="enabled" defaultChecked={conn?.enabled ?? !adapter.requiresConfig} />
                    Enabled
                  </label>
                  <Button type="submit" variant="secondary" size="sm">{conn ? "Update" : "Connect"}</Button>
                </form>
              </CardBody>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function BrowserForm({ connection }: { connection: JobBoardConnection | null }) {
  return (
    <form
      action={saveBrowserConnection.bind(null, connection?.id ?? null)}
      className="mt-3 space-y-3 border-t border-slate-100 pt-4"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Label</Label>
          <Input name="label" defaultValue={connection?.label ?? ""} placeholder="Acme Board" required />
        </div>
        <div>
          <Label>Post-a-job URL</Label>
          <Input name="post_url" defaultValue={connection?.post_url ?? ""} placeholder="https://board.example.com/post" required />
        </div>
        <div>
          <Label>Login URL (optional)</Label>
          <Input name="login_url" defaultValue={connection?.login_url ?? ""} placeholder="https://board.example.com/login" />
        </div>
        <div>
          <Label>Username / email (optional)</Label>
          <Input name="username" defaultValue={connection?.username ?? ""} />
        </div>
      </div>
      <div>
        <Label>Password (encrypted; leave blank to keep existing)</Label>
        <Input name="password" type="password" placeholder="••••••" />
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" name="enabled" defaultChecked={connection?.enabled ?? true} />
        Enabled
      </label>
      <Button type="submit" variant="secondary" size="sm">{connection ? "Update board" : "Add board"}</Button>
    </form>
  );
}
