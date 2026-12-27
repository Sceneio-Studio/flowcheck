import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ExternalLink, Play, TestTube2 } from "lucide-react";
import { api, jsonBody } from "@/lib/api";
import { useOrg } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorMessage, Loading, SuccessMessage } from "@/components/feedback";
import { StatusBadge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";
import { useState } from "react";

export function WebsiteDetailPage() {
  const { websiteId = "" } = useParams();
  const { orgId } = useOrg();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const query = useQuery({
    queryKey: ["website", orgId, websiteId],
    queryFn: () => api<any>(`/api/organizations/${orgId}/websites/${websiteId}`),
    enabled: Boolean(orgId && websiteId),
  });
  const journeysQuery = useQuery({
    queryKey: ["journeys", orgId, websiteId],
    queryFn: () => api<any>(`/api/organizations/${orgId}/websites/${websiteId}/journeys`),
    enabled: Boolean(orgId && websiteId),
  });
  const schedulesQuery = useQuery({
    queryKey: ["schedules", orgId, websiteId],
    queryFn: () => api<any>(`/api/organizations/${orgId}/websites/${websiteId}/schedules`),
    enabled: Boolean(orgId && websiteId),
  });
  if (query.isLoading) return <Loading label="Loading website…" />;
  if (query.error) return <ErrorMessage error={query.error} />;
  const website = query.data.website;
  const executions = query.data.recentExecutions ?? [];
  const journeys = journeysQuery.data?.journeys ?? [];
  const schedules = schedulesQuery.data?.schedules ?? [];
  const run = async (type: string) => {
    setError("");
    try {
      await api(`/api/organizations/${orgId}/websites/${websiteId}/checks/run`, {
        method: "POST",
        body: jsonBody({ type, config: {} }),
      });
      setMessage(`${type} check queued.`);
      await queryClient.invalidateQueries({ queryKey: ["website", orgId, websiteId] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not queue check");
    }
  };
  return (
    <div className="space-y-6 fade-in">
      <Link
        to="/app/websites"
        className="inline-flex items-center gap-2 text-sm text-[#7b6e62] hover:text-[#302a25]"
      >
        <ArrowLeft className="h-4 w-4" />
        All websites
      </Link>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-display text-4xl font-semibold">{website.name}</h1>
            <StatusBadge status={website.status} />
          </div>
          <a
            href={website.url}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex items-center gap-1 text-sm text-[#8a7c6e] hover:text-[#302a25]"
          >
            {website.url}
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <p className="mt-2 text-xs text-[#8a7c6e]">
            {website.environment} · Verification: {website.verificationStatus} · Last checked{" "}
            {formatDate(website.lastCheckedAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link to={`/app/recorder/${website.id}`}>
              <TestTube2 className="h-4 w-4" />
              Visual recorder
            </Link>
          </Button>
          {["http", "ssl", "links", "seo", "lighthouse"].map((type) => (
            <Button key={type} size="sm" variant="secondary" onClick={() => run(type)}>
              <Play className="h-3.5 w-3.5" />
              {type === "links"
                ? "Link scan"
                : type === "seo"
                  ? "SEO signals"
                  : type === "lighthouse"
                    ? "Lighthouse"
                    : type.toUpperCase()}
            </Button>
          ))}
        </div>
      </div>
      {error && <ErrorMessage error={error} />}
      {message && <SuccessMessage>{message}</SuccessMessage>}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent executions</CardTitle>
          </CardHeader>
          <CardContent>
            {executions.length === 0 ? (
              <EmptyState
                title="No executions yet"
                description="Queue a check above; results will be stored here."
              />
            ) : (
              <div className="space-y-3">
                {executions.map((execution: any) => (
                  <Link
                    key={execution.id}
                    to={`/app/executions/${execution.id}`}
                    className="flex items-center justify-between rounded-lg border border-[#eee7dd] p-3 hover:bg-[#faf7f1]"
                  >
                    <div>
                      <p className="text-sm font-medium capitalize">{execution.type}</p>
                      <p className="text-xs text-[#8a7c6e]">{formatDate(execution.createdAt)}</p>
                    </div>
                    <StatusBadge status={execution.status} />
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Browser journeys</CardTitle>
          </CardHeader>
          <CardContent>
            {journeys.length === 0 ? (
              <EmptyState
                title="No journeys yet"
                description="Record a real browser session or save a Playwright definition."
                action={
                  <Button asChild size="sm">
                    <Link to={`/app/recorder/${website.id}`}>Open recorder</Link>
                  </Button>
                }
              />
            ) : (
              <div className="space-y-3">
                {journeys.map((journey: any) => (
                  <div key={journey.id} className="rounded-lg border border-[#eee7dd] p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium">{journey.name}</p>
                      <span className="text-xs text-[#8a7c6e]">v{journey.version}</span>
                    </div>
                    <p className="mt-1 text-xs text-[#8a7c6e]">
                      {(journey.definition as any)?.steps?.length ?? 0} steps
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>Schedules</CardTitle>
          <Button asChild size="sm" variant="outline">
            <Link to="/app/schedules">Manage schedules</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {schedules.length === 0 ? (
            <p className="text-sm text-[#8a7c6e]">No recurring schedules for this website.</p>
          ) : (
            <div className="space-y-2">
              {schedules.map((schedule: any) => (
                <div
                  key={schedule.id}
                  className="flex items-center justify-between rounded-lg border border-[#eee7dd] p-3 text-sm"
                >
                  <span>
                    {schedule.name} · <code>{schedule.cron}</code>
                  </span>
                  <StatusBadge status={schedule.enabled ? "enabled" : "paused"} />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
