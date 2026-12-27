import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Share2 } from "lucide-react";
import { api, jsonBody } from "@/lib/api";
import { useOrg } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/input";
import { EmptyState, ErrorMessage, Loading, SuccessMessage } from "@/components/feedback";
import { StatusBadge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";

export function ReportsPage() {
  const { orgId } = useOrg();
  const [websiteId, setWebsiteId] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const websitesQuery = useQuery({
    queryKey: ["websites", orgId],
    queryFn: () => api<any>(`/api/organizations/${orgId}/websites?pageSize=100`),
    enabled: Boolean(orgId),
  });
  const websites = websitesQuery.data?.data ?? [];
  useEffect(() => {
    if (!websiteId && websites[0]) setWebsiteId(websites[0].id);
  }, [websites, websiteId]);
  const reportQuery = useQuery({
    queryKey: ["report", orgId, websiteId],
    queryFn: () => api<any>(`/api/organizations/${orgId}/reports/website/${websiteId}/summary`),
    enabled: Boolean(orgId && websiteId),
  });
  const share = async (executionId: string) => {
    setError("");
    setMessage("");
    try {
      const result = await api<any>(`/api/executions/${executionId}/share`, {
        method: "POST",
        body: jsonBody({ expiresInDays: 7 }),
      });
      const url = `${window.location.origin}${result.url}`;
      setShareUrl(url);
      setMessage("Share link created. The raw token is shown once; only its hash is stored.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create share link");
    }
  };
  return (
    <div className="space-y-6 fade-in">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9a8168]">Business reporting</p>
        <h1 className="mt-2 font-display text-4xl font-semibold">Reports</h1>
        <p className="mt-2 text-sm text-[#7b6e62]">Plain-language condition from real execution records.</p>
      </div>
      <div>
        <Label htmlFor="report-website">Website</Label>
        <select
          id="report-website"
          className="h-10 w-full max-w-md rounded-lg border border-[#d8cec0] bg-[#fffdf9] px-3 text-sm"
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
      {error && <ErrorMessage error={error} />}
      {message && <SuccessMessage>{message}</SuccessMessage>}
      {shareUrl && (
        <div className="rounded-xl border border-[#b9d2bd] bg-[#edf5ed] p-4 text-sm text-[#35633d]">
          <p className="font-medium">Controlled share link (valid for 7 days)</p>
          <a className="mt-2 block break-all underline" href={shareUrl} target="_blank" rel="noreferrer">
            {shareUrl}
          </a>
        </div>
      )}
      {reportQuery.isLoading ? (
        <Loading label="Building report from stored results…" />
      ) : reportQuery.error ? (
        <ErrorMessage error={reportQuery.error} />
      ) : reportQuery.data ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
          <Card>
            <CardHeader>
              <CardTitle>{reportQuery.data.website.name}</CardTitle>
              <p className="text-sm text-[#7b6e62]">{reportQuery.data.website.url}</p>
            </CardHeader>
            <CardContent>
              <div className="rounded-2xl bg-[#302a25] p-5 text-[#fffdf9]">
                <p className="text-xs uppercase tracking-[0.18em] text-[#d8cec0]">Current condition</p>
                <p className="mt-3 font-display text-2xl">{reportQuery.data.condition}</p>
                <p className="mt-3 text-sm text-[#d8cec0]">
                  Pass rate across recent executions:{" "}
                  {reportQuery.data.passRate == null ? "not enough data" : `${reportQuery.data.passRate}%`}
                </p>
              </div>
              {reportQuery.data.failedChecks.length > 0 && (
                <div className="mt-5 space-y-3">
                  {reportQuery.data.failedChecks.map((check: any, index: number) => (
                    <div key={index} className="rounded-xl border border-[#e4b9b0] bg-[#fff0ed] p-4">
                      <p className="text-sm font-medium capitalize text-[#8b3d32]">{check.type}</p>
                      <p className="mt-2 text-sm leading-6 text-[#706458]">{check.explanation}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Execution history</CardTitle>
            </CardHeader>
            <CardContent>
              {reportQuery.data.history.length === 0 ? (
                <EmptyState title="No history yet" description="Run a check to populate this report." />
              ) : (
                <div className="space-y-2">
                  {reportQuery.data.history.map((execution: any) => (
                    <Link
                      key={execution.id}
                      to={`/app/executions/${execution.id}`}
                      className="flex items-center justify-between rounded-lg border border-[#eee7dd] p-3 hover:bg-[#faf7f1]"
                    >
                      <div>
                        <p className="text-sm capitalize">{execution.type}</p>
                        <p className="text-xs text-[#8a7c6e]">{formatDate(execution.createdAt)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={execution.status} />
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(event) => {
                            event.preventDefault();
                            void share(execution.id);
                          }}
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          Share
                        </Button>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
