import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ExternalLink, Globe2, Play, Plus, ShieldCheck } from "lucide-react";
import { api, jsonBody } from "@/lib/api";
import { useOrg } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { EmptyState, ErrorMessage, Loading, SuccessMessage } from "@/components/feedback";
import { StatusBadge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";

export function WebsitesPage() {
  const { orgId } = useOrg();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [environment, setEnvironment] = useState("production");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const query = useQuery({
    queryKey: ["websites", orgId],
    queryFn: () => api<any>(`/api/organizations/${orgId}/websites?pageSize=100`),
    enabled: Boolean(orgId),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["websites", orgId] });
  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy("create");
    try {
      await api(`/api/organizations/${orgId}/websites`, {
        method: "POST",
        body: jsonBody({ name, url, environment }),
      });
      setName("");
      setUrl("");
      setShowForm(false);
      setMessage("Website saved. It will appear after refresh from the database.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create website");
    } finally {
      setBusy("");
    }
  };
  const run = async (websiteId: string, type: string) => {
    setError("");
    setBusy(websiteId + type);
    try {
      await api(`/api/organizations/${orgId}/websites/${websiteId}/checks/run`, {
        method: "POST",
        body: jsonBody({ type, config: {} }),
      });
      setMessage(`${type} check queued. Open executions to view its actual result.`);
      await queryClient.invalidateQueries({ queryKey: ["executions", orgId] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not queue check");
    } finally {
      setBusy("");
    }
  };
  const verify = async (websiteId: string) => {
    setError("");
    setBusy(websiteId + "verify");
    try {
      const result = await api<any>(`/api/organizations/${orgId}/websites/${websiteId}/verify`, {
        method: "POST",
        body: jsonBody({}),
      });
      setMessage(`Verification started. Add this meta tag to your site: ${result.instructions.metaTag}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start verification");
    } finally {
      setBusy("");
    }
  };
  if (query.isLoading) return <Loading label="Loading websites…" />;
  return (
    <div className="space-y-6 fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9a8168]">Targets</p>
          <h1 className="mt-2 font-display text-4xl font-semibold">Websites</h1>
          <p className="mt-2 text-sm text-[#7b6e62]">Register a target, verify ownership, and run checks.</p>
        </div>
        <Button onClick={() => setShowForm(!showForm)}>
          <Plus className="h-4 w-4" />
          Add website
        </Button>
      </div>
      {error && <ErrorMessage error={error} />}
      {message && <SuccessMessage>{message}</SuccessMessage>}
      {showForm && (
        <Card className="p-6">
          <form onSubmit={create} className="grid gap-4 md:grid-cols-3">
            <div>
              <Label htmlFor="website-name">Name</Label>
              <Input
                id="website-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Acme storefront"
              />
            </div>
            <div className="md:col-span-2">
              <Label htmlFor="website-url">URL</Label>
              <Input
                id="website-url"
                required
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com"
              />
            </div>
            <div>
              <Label htmlFor="environment">Environment</Label>
              <select
                id="environment"
                className="h-10 w-full rounded-lg border border-[#d8cec0] bg-[#fffdf9] px-3 text-sm"
                value={environment}
                onChange={(e) => setEnvironment(e.target.value)}
              >
                <option value="production">Production</option>
                <option value="staging">Staging</option>
                <option value="development">Development</option>
                <option value="test">Test / sandbox</option>
              </select>
            </div>
            <div className="flex items-end gap-2 md:col-span-2">
              <Button type="submit" disabled={busy === "create"}>
                {busy === "create" ? "Saving…" : "Save website"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}
      {query.error ? (
        <ErrorMessage error={query.error} />
      ) : (query.data?.data ?? []).length === 0 ? (
        <EmptyState
          title="No websites registered"
          description="Add a website to start collecting real check results."
          action={<Button onClick={() => setShowForm(true)}>Add your first website</Button>}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {(query.data?.data ?? []).map((website: any) => (
            <Card key={website.id}>
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eee8de]">
                      <Globe2 className="h-5 w-5 text-[#806f5e]" />
                    </div>
                    <div className="min-w-0">
                      <Link
                        to={`/app/websites/${website.id}`}
                        className="block truncate font-display text-xl font-semibold hover:underline"
                      >
                        {website.name}
                      </Link>
                      <a
                        href={website.url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 flex items-center gap-1 truncate text-xs text-[#8a7c6e] hover:text-[#302a25]"
                      >
                        {website.url}
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    </div>
                  </div>
                  <StatusBadge status={website.status} />
                </div>
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy === website.id + "http"}
                    onClick={() => run(website.id, "http")}
                  >
                    <Play className="h-3.5 w-3.5" />
                    Run HTTP
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => run(website.id, "links")}>
                    Scan links
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => verify(website.id)}
                    disabled={busy === website.id + "verify"}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Verify
                  </Button>
                  <Button asChild size="sm" variant="ghost">
                    <Link to={`/app/recorder/${website.id}`}>Record journey</Link>
                  </Button>
                </div>
                <p className="mt-4 text-xs text-[#8a7c6e]">
                  Environment: {website.environment} · Updated {formatDate(website.updatedAt)}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
