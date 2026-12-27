import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { api } from "@/lib/api";
import { EmptyState, ErrorMessage, Loading } from "@/components/feedback";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { formatDate, shortId } from "@/lib/utils";

interface PublicResult {
  checkName: string;
  status: string;
  message: string | null;
  durationMs: number | null;
}

interface PublicReport {
  execution: {
    id: string;
    type: string;
    status: string;
    errorMessage: string | null;
    startedAt: string | null;
    finishedAt: string | null;
    durationMs: number | null;
    createdAt: string;
  };
  results: PublicResult[];
  website: { name: string; url: string } | null;
}

/** A read-only report intended to be opened without an authenticated session. */
export function PublicReportPage() {
  const { token = "" } = useParams();
  const query = useQuery({
    queryKey: ["public-report", token],
    queryFn: () => api<PublicReport>(`/api/public/reports/${encodeURIComponent(token)}`),
    enabled: Boolean(token),
    retry: false,
  });

  if (query.isLoading) {
    return (
      <div className="min-h-screen bg-[#f7f4ee]">
        <Loading label="Loading shared report…" />
      </div>
    );
  }
  if (query.error) {
    return (
      <div className="min-h-screen bg-[#f7f4ee] px-6 py-16">
        <div className="mx-auto max-w-2xl space-y-5">
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-[#7b6e62]">
            <ArrowLeft className="h-4 w-4" /> FlowCheck home
          </Link>
          <ErrorMessage error={query.error} />
        </div>
      </div>
    );
  }

  if (!query.data) {
    return (
      <div className="min-h-screen bg-[#f7f4ee] px-6 py-16">
        <EmptyState title="Report unavailable" description="The shared report response was empty." />
      </div>
    );
  }

  const { execution, results, website } = query.data;
  return (
    <div className="min-h-screen bg-[#f7f4ee] text-[#302a25]">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
        <Link to="/" className="font-display text-2xl font-bold">
          FlowCheck<span className="text-[#a18e78]">.</span>
        </Link>
        <span className="text-xs uppercase tracking-[0.18em] text-[#8a7c6e]">Shared report</span>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-6 pb-16">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9a8168]">
              Website quality evidence
            </p>
            <h1 className="mt-2 font-display text-4xl font-semibold">
              {website?.name ?? "Website execution"}
            </h1>
            {website?.url && (
              <a
                href={website.url}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-2 break-all text-sm text-[#7b6e62] underline"
              >
                {website.url} <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            )}
          </div>
          <StatusBadge status={execution.status} />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="capitalize">{execution.type} execution</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-[#706458]">
            <p className="font-mono text-xs">Execution {shortId(execution.id)}</p>
            <p>Started {formatDate(execution.startedAt ?? execution.createdAt)}</p>
            <p>Duration {execution.durationMs == null ? "pending" : `${execution.durationMs} ms`}</p>
            {execution.errorMessage && (
              <div className="rounded-xl border border-[#e4b9b0] bg-[#fff0ed] p-4 text-[#8b3d32]">
                {execution.errorMessage}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Check results</CardTitle>
          </CardHeader>
          <CardContent>
            {results.length === 0 ? (
              <EmptyState
                title="No result rows yet"
                description="The worker has not persisted result details for this execution."
              />
            ) : (
              <div className="space-y-3">
                {results.map((result, index) => (
                  <div
                    key={`${result.checkName}-${index}`}
                    className="rounded-xl border border-[#eee7dd] p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium capitalize">{result.checkName}</p>
                      <StatusBadge status={result.status} />
                    </div>
                    <p className="mt-2 text-sm leading-6 text-[#706458]">
                      {result.message ?? "No result message was recorded."}
                    </p>
                    {result.durationMs != null && (
                      <p className="mt-2 text-xs text-[#8a7c6e]">{result.durationMs} ms</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        <p className="text-xs leading-5 text-[#8a7c6e]">
          This is a read-only snapshot. Detailed configuration and internal artifact data are not included in
          shared reports.
        </p>
      </main>
    </div>
  );
}
