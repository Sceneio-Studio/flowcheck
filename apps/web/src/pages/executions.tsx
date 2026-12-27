import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Download, FileImage } from "lucide-react";
import { api } from "@/lib/api";
import { useOrg } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorMessage, Loading } from "@/components/feedback";
import { StatusBadge } from "@/components/ui/badge";
import { formatDate, shortId } from "@/lib/utils";

export function ExecutionsPage() {
  const { orgId } = useOrg();
  const query = useQuery({
    queryKey: ["executions", orgId],
    queryFn: () => api<any>(`/api/organizations/${orgId}/executions?pageSize=100`),
    enabled: Boolean(orgId),
  });
  if (query.isLoading) return <Loading label="Loading executions…" />;
  if (query.error) return <ErrorMessage error={query.error} />;
  const executions = query.data?.data ?? [];
  return (
    <div className="space-y-6 fade-in">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9a8168]">Evidence</p>
        <h1 className="mt-2 font-display text-4xl font-semibold">Executions</h1>
        <p className="mt-2 text-sm text-[#7b6e62]">
          Every row is a persisted execution with its actual status.
        </p>
      </div>
      <Card>
        <CardContent className="p-0">
          {executions.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No executions yet"
                description="Queue an HTTP check or browser journey from a website."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#e5ded3] text-xs uppercase tracking-wide text-[#8a7c6e]">
                  <tr>
                    <th className="px-5 py-4 font-medium">Execution</th>
                    <th className="px-5 py-4 font-medium">Type</th>
                    <th className="px-5 py-4 font-medium">Status</th>
                    <th className="px-5 py-4 font-medium">Started</th>
                    <th className="px-5 py-4 font-medium">Duration</th>
                    <th className="px-5 py-4" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eee7dd]">
                  {executions.map((execution: any) => (
                    <tr key={execution.id} className="hover:bg-[#faf7f1]">
                      <td className="px-5 py-4 font-mono text-xs">{shortId(execution.id)}</td>
                      <td className="px-5 py-4 capitalize">{execution.type}</td>
                      <td className="px-5 py-4">
                        <StatusBadge status={execution.status} />
                      </td>
                      <td className="px-5 py-4 text-xs text-[#7b6e62]">{formatDate(execution.createdAt)}</td>
                      <td className="px-5 py-4 text-xs text-[#7b6e62]">
                        {execution.durationMs == null ? "—" : `${execution.durationMs} ms`}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <Button asChild size="sm" variant="ghost">
                          <Link to={`/app/executions/${execution.id}`}>View</Link>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function ExecutionDetailPage() {
  const { executionId = "" } = useParams();
  const { orgId } = useOrg();
  const query = useQuery({
    queryKey: ["execution", orgId, executionId],
    queryFn: () => api<any>(`/api/executions/${executionId}`),
    enabled: Boolean(orgId && executionId),
    refetchInterval: (query) =>
      ["queued", "running"].includes(query.state.data?.execution?.status) ? 2000 : false,
  });
  if (query.isLoading) return <Loading label="Loading execution evidence…" />;
  if (query.error) return <ErrorMessage error={query.error} />;
  const { execution, results = [], screenshots = [], traces = [] } = query.data;
  return (
    <div className="space-y-6 fade-in">
      <Link to="/app/executions" className="inline-flex items-center gap-2 text-sm text-[#7b6e62]">
        <ArrowLeft className="h-4 w-4" />
        All executions
      </Link>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-display text-4xl font-semibold capitalize">{execution.type} execution</h1>
            <StatusBadge status={execution.status} />
          </div>
          <p className="mt-2 font-mono text-xs text-[#8a7c6e]">{execution.id}</p>
          <p className="mt-2 text-sm text-[#7b6e62]">
            {formatDate(execution.createdAt)} ·{" "}
            {execution.durationMs == null ? "duration pending" : `${execution.durationMs} ms`}
          </p>
        </div>
        <div className="flex gap-2">
          {traces[0] && (
            <Button asChild variant="outline">
              <a href={`/api/executions/${execution.id}/trace`}>
                <Download className="h-4 w-4" />
                Trace
              </a>
            </Button>
          )}
        </div>
      </div>
      {execution.errorMessage && (
        <div className="rounded-xl border border-[#e4b9b0] bg-[#fff0ed] p-4 text-sm text-[#8b3d32]">
          {execution.errorMessage}
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Check results</CardTitle>
          </CardHeader>
          <CardContent>
            {results.length === 0 ? (
              <EmptyState
                title="No result rows yet"
                description="The worker has not persisted a result for this execution."
              />
            ) : (
              <div className="space-y-3">
                {results.map((result: any) => (
                  <div key={result.id} className="rounded-xl border border-[#eee7dd] p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium">{result.checkName}</p>
                      <StatusBadge status={result.status} />
                    </div>
                    <p className="mt-2 text-sm leading-6 text-[#706458]">{result.message}</p>
                    {result.durationMs != null && (
                      <p className="mt-2 text-xs text-[#8a7c6e]">{result.durationMs} ms</p>
                    )}
                    <details className="mt-3">
                      <summary className="cursor-pointer text-xs font-medium text-[#806f5e]">
                        Measured details
                      </summary>
                      <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-[#f7f4ee] p-3 text-xs">
                        {JSON.stringify(result.details, null, 2)}
                      </pre>
                    </details>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Failure evidence</CardTitle>
          </CardHeader>
          <CardContent>
            {screenshots.length === 0 ? (
              <p className="text-sm text-[#8a7c6e]">No screenshots were captured for this execution.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {screenshots.map((shot: any) => (
                  <a
                    key={shot.id}
                    href={`/api/executions/${execution.id}/screenshots/${shot.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="group overflow-hidden rounded-xl border border-[#e5ded3]"
                  >
                    <div className="flex aspect-video items-center justify-center bg-[#eee8de]">
                      <FileImage className="h-8 w-8 text-[#9a8168] group-hover:scale-110 transition-transform" />
                    </div>
                    <div className="p-3">
                      <p className="text-xs font-medium">{shot.stepName ?? "Screenshot"}</p>
                      <p className="mt-1 text-xs text-[#8a7c6e]">Open captured PNG</p>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Raw execution record</CardTitle>
        </CardHeader>
        <CardContent>
          <pre className="max-h-96 overflow-auto rounded-xl bg-[#302a25] p-4 text-xs leading-5 text-[#eee8de]">
            {JSON.stringify({ execution, results, screenshots, traces }, null, 2)}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}
