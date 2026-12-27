import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Activity, ArrowRight, CheckCircle2, Globe2, Plus, TestTube2 } from "lucide-react";
import { api } from "@/lib/api";
import { useOrg } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorMessage, Loading } from "@/components/feedback";
import { StatusBadge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";

export function DashboardPage() {
  const { orgId, org } = useOrg();
  const websitesQuery = useQuery({
    queryKey: ["websites", orgId],
    queryFn: () => api<any>(`/api/organizations/${orgId}/websites?pageSize=100`),
    enabled: Boolean(orgId),
  });
  const executionsQuery = useQuery({
    queryKey: ["executions", orgId],
    queryFn: () => api<any>(`/api/organizations/${orgId}/executions?pageSize=20`),
    enabled: Boolean(orgId),
  });
  if (websitesQuery.isLoading || executionsQuery.isLoading)
    return <Loading label="Loading your workspace…" />;
  if (websitesQuery.error || executionsQuery.error)
    return <ErrorMessage error={websitesQuery.error ?? executionsQuery.error} />;
  const websites = websitesQuery.data?.data ?? [];
  const executions = executionsQuery.data?.data ?? [];
  const passed = executions.filter((e: any) => e.status === "passed").length;
  const failed = executions.filter((e: any) => e.status === "failed" || e.status === "error").length;
  const healthy = websites.filter((w: any) => w.status === "healthy").length;
  return (
    <div className="space-y-8 fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9a8168]">
            Workspace overview
          </p>
          <h1 className="mt-2 font-display text-4xl font-semibold">Good to see you, {org?.name}.</h1>
          <p className="mt-2 text-sm text-[#7b6e62]">Live status from your stored checks and executions.</p>
        </div>
        <Button asChild>
          <Link to="/app/websites">
            <Plus className="h-4 w-4" />
            Add website
          </Link>
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Websites", value: websites.length, icon: Globe2, detail: `${healthy} healthy` },
          {
            label: "Recent executions",
            value: executions.length,
            icon: Activity,
            detail: `${passed} passed · ${failed} failed`,
          },
          {
            label: "Browser journeys",
            value: "—",
            icon: TestTube2,
            detail: "Open a website to manage journeys",
          },
        ].map(({ label, value, icon: Icon, detail }) => (
          <Card key={label}>
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm text-[#7b6e62]">{label}</span>
                <Icon className="h-5 w-5 text-[#9a8168]" />
              </div>
              <div className="mt-3 font-display text-4xl font-semibold">{value}</div>
              <p className="mt-1 text-xs text-[#8a7c6e]">{detail}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Websites</CardTitle>
              <p className="mt-1 text-sm text-[#7b6e62]">Your registered targets</p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link to="/app/websites">
                View all
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {websites.length === 0 ? (
              <EmptyState
                title="No websites yet"
                description="Register your first website to run real HTTP and browser checks."
                action={
                  <Button asChild size="sm">
                    <Link to="/app/websites">Add a website</Link>
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-[#eee7dd]">
                {websites.slice(0, 5).map((website: any) => (
                  <Link
                    key={website.id}
                    to={`/app/websites/${website.id}`}
                    className="flex items-center gap-4 py-4 first:pt-0 last:pb-0"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#eee8de]">
                      <Globe2 className="h-4 w-4 text-[#806f5e]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{website.name}</p>
                      <p className="truncate text-xs text-[#8a7c6e]">{website.url}</p>
                    </div>
                    <StatusBadge status={website.status} />
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
            <p className="text-sm text-[#7b6e62]">Actual execution history</p>
          </CardHeader>
          <CardContent>
            {executions.length === 0 ? (
              <div className="py-6 text-center text-sm text-[#8a7c6e]">Run a check to see activity here.</div>
            ) : (
              <div className="space-y-4">
                {executions.slice(0, 6).map((execution: any) => (
                  <Link
                    to={`/app/executions/${execution.id}`}
                    key={execution.id}
                    className="flex items-center gap-3"
                  >
                    <CheckCircle2
                      className={`h-4 w-4 ${execution.status === "passed" ? "text-[#35633d]" : "text-[#9a8168]"}`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm capitalize">{execution.type} check</p>
                      <p className="text-xs text-[#8a7c6e]">{formatDate(execution.createdAt)}</p>
                    </div>
                    <StatusBadge status={execution.status} />
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
