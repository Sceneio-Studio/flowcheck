import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock3, Plus } from "lucide-react";
import { api, jsonBody } from "@/lib/api";
import { useOrg } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { EmptyState, ErrorMessage, Loading, SuccessMessage } from "@/components/feedback";
import { StatusBadge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";

export function SchedulesPage() {
  const { orgId } = useOrg();
  const queryClient = useQueryClient();
  const [websiteId, setWebsiteId] = useState("");
  const [name, setName] = useState("");
  const [cron, setCron] = useState("*/15 * * * *");
  const [timezone, setTimezone] = useState("UTC");
  const [type, setType] = useState("http");
  const [journeyId, setJourneyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const websitesQuery = useQuery({
    queryKey: ["websites", orgId],
    queryFn: () => api<any>(`/api/organizations/${orgId}/websites?pageSize=100`),
    enabled: Boolean(orgId),
  });
  const websites = websitesQuery.data?.data ?? [];
  useEffect(() => {
    if (!websiteId && websites[0]) setWebsiteId(websites[0].id);
  }, [websites, websiteId]);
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
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["schedules", orgId, websiteId] });
  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      await api(`/api/organizations/${orgId}/websites/${websiteId}/schedules`, {
        method: "POST",
        body: jsonBody({
          name,
          cron,
          timezone,
          type,
          journeyId: type === "journey" ? journeyId : null,
          config: {},
          retryPolicy: { maxAttempts: 2, backoffMs: 5000 },
          enabled: true,
        }),
      });
      setMessage("Schedule saved and registered with the queue.");
      setName("");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create schedule");
    }
  };
  const toggle = async (schedule: any) => {
    setError("");
    try {
      await api(`/api/organizations/${orgId}/schedules/${schedule.id}`, {
        method: "PATCH",
        body: jsonBody({ enabled: !schedule.enabled }),
      });
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update schedule");
    }
  };
  return (
    <div className="space-y-6 fade-in">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9a8168]">Automation</p>
        <h1 className="mt-2 font-display text-4xl font-semibold">Schedules</h1>
        <p className="mt-2 text-sm text-[#7b6e62]">
          Recurring jobs are persisted and registered with BullMQ in production.
        </p>
      </div>
      <Card className="p-6">
        <CardHeader className="px-0 pt-0">
          <CardTitle>New schedule</CardTitle>
        </CardHeader>
        <CardContent className="px-0">
          {error && (
            <div className="mb-4">
              <ErrorMessage error={error} />
            </div>
          )}
          {message && (
            <div className="mb-4">
              <SuccessMessage>{message}</SuccessMessage>
            </div>
          )}
          <form onSubmit={create} className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label htmlFor="schedule-website">Website</Label>
              <select
                id="schedule-website"
                className="h-10 w-full rounded-lg border border-[#d8cec0] bg-[#fffdf9] px-3 text-sm"
                value={websiteId}
                onChange={(e) => setWebsiteId(e.target.value)}
              >
                {websites.map((website: any) => (
                  <option key={website.id} value={website.id}>
                    {website.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="schedule-name">Name</Label>
              <Input
                id="schedule-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Every 15 minutes"
              />
            </div>
            <div>
              <Label htmlFor="schedule-cron">Cron expression</Label>
              <Input id="schedule-cron" required value={cron} onChange={(e) => setCron(e.target.value)} />
              <p className="mt-1 text-xs text-[#8a7c6e]">5 or 6 fields</p>
            </div>
            <div>
              <Label htmlFor="schedule-timezone">Timezone</Label>
              <Input
                id="schedule-timezone"
                required
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="schedule-type">Check type</Label>
              <select
                id="schedule-type"
                className="h-10 w-full rounded-lg border border-[#d8cec0] bg-[#fffdf9] px-3 text-sm"
                value={type}
                onChange={(e) => setType(e.target.value)}
              >
                {["http", "ssl", "links", "seo", "lighthouse", "journey"].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>
            {type === "journey" && (
              <div>
                <Label htmlFor="schedule-journey">Journey</Label>
                <select
                  id="schedule-journey"
                  required
                  className="h-10 w-full rounded-lg border border-[#d8cec0] bg-[#fffdf9] px-3 text-sm"
                  value={journeyId}
                  onChange={(e) => setJourneyId(e.target.value)}
                >
                  <option value="">Select a journey</option>
                  {(journeysQuery.data?.journeys ?? []).map((journey: any) => (
                    <option key={journey.id} value={journey.id}>
                      {journey.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex items-end">
              <Button type="submit" disabled={!websiteId}>
                <Plus className="h-4 w-4" />
                Create schedule
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Saved schedules</CardTitle>
        </CardHeader>
        <CardContent>
          {schedulesQuery.isLoading ? (
            <Loading />
          ) : (schedulesQuery.data?.schedules ?? []).length === 0 ? (
            <EmptyState title="No schedules for this website" description="Create a recurring check above." />
          ) : (
            <div className="space-y-3">
              {(schedulesQuery.data?.schedules ?? []).map((schedule: any) => (
                <div
                  key={schedule.id}
                  className="flex flex-col gap-3 rounded-xl border border-[#eee7dd] p-4 sm:flex-row sm:items-center"
                >
                  <Clock3 className="h-5 w-5 text-[#9a8168]" />
                  <div className="flex-1">
                    <p className="text-sm font-medium">{schedule.name}</p>
                    <p className="mt-1 text-xs text-[#8a7c6e]">
                      <code>{schedule.cron}</code> · {schedule.timezone} · {schedule.type} · last run{" "}
                      {formatDate(schedule.lastRunAt)}
                    </p>
                  </div>
                  <StatusBadge status={schedule.enabled ? "enabled" : "paused"} />
                  <Button size="sm" variant="outline" onClick={() => toggle(schedule)}>
                    {schedule.enabled ? "Pause" : "Resume"}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
