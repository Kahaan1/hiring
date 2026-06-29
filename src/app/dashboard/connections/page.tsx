import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listAdapters } from "@/lib/boards/registry";
import { Card, CardBody, Button, Input, Label, Badge } from "@/components/ui";
import { saveConnection } from "./actions";

export const dynamic = "force-dynamic";

export default async function ConnectionsPage() {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();
  const { data: connections } = await supabase
    .from("job_board_connections")
    .select("*")
    .eq("org_id", session.org.id);

  const byProvider = new Map((connections ?? []).map((c) => [c.provider, c]));

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Job boards</h1>
      <p className="mt-1 text-slate-600">
        Connect channels. When you publish a posting, it goes to every enabled
        channel at once. The hosted careers page and public feed need no setup.
      </p>

      <div className="mt-6 space-y-4">
        {listAdapters().map((adapter) => {
          const conn = byProvider.get(adapter.provider);
          const config = (conn?.config ?? {}) as Record<string, unknown>;
          return (
            <Card key={adapter.provider}>
              <CardBody>
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-semibold text-slate-900">{adapter.label}</h2>
                      {conn ? (
                        <Badge>{conn.enabled ? "published" : "skipped"}</Badge>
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
                    <Input
                      id={`${adapter.provider}-label`}
                      name="label"
                      defaultValue={conn?.label ?? adapter.label}
                    />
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
                  <Button type="submit" variant="secondary" size="sm">
                    {conn ? "Update" : "Connect"}
                  </Button>
                </form>
              </CardBody>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
