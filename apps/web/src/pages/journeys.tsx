import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Play, Plus, Save, Trash2 } from "lucide-react";
import { api, jsonBody } from "@/lib/api";
import { useOrg } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { EmptyState, ErrorMessage, Loading, SuccessMessage } from "@/components/feedback";
import { formatDate } from "@/lib/utils";

export function JourneysPage() {
  const { orgId } = useOrg();
  const [websiteId, setWebsiteId] = useState("");
  const [name, setName] = useState("");
  const [definition, setDefinition] = useState(
    JSON.stringify(
      {
        version: 1,
        steps: [
          { action: "goto", url: "https://example.com" },
          {
            action: "assertText",
            locator: { strategy: "role", role: "heading", name: "Welcome" },
            contains: "Welcome",
          },
        ],
      },
      null,
      2,
    ),
  );
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const queryClient = useQueryClient();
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
  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      const parsed = JSON.parse(definition);
      await api(`/api/organizations/${orgId}/websites/${websiteId}/journeys`, {
        method: "POST",
        body: jsonBody({ name, definition: parsed }),
      });
      setMessage("Journey saved as a versioned definition.");
      setName("");
      await queryClient.invalidateQueries({ queryKey: ["journeys", orgId, websiteId] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save journey");
    }
  };
  return (
    <div className="space-y-6 fade-in">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9a8168]">
          Developer + visual testing
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold">Browser journeys</h1>
        <p className="mt-2 text-sm text-[#7b6e62]">Saved definitions run in isolated Playwright workers.</p>
      </div>
      <Card className="p-6">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Label htmlFor="journey-website">Website</Label>
            <select
              id="journey-website"
              className="h-10 w-full rounded-lg border border-[#d8cec0] bg-[#fffdf9] px-3 text-sm"
              value={websiteId}
              onChange={(e) => setWebsiteId(e.target.value)}
            >
              {websites.map((website: any) => (
                <option key={website.id} value={website.id}>
                  {website.name} · {website.url}
                </option>
              ))}
            </select>
          </div>
          <Button asChild variant="outline">
            <Link to={websiteId ? `/app/recorder/${websiteId}` : "/app/websites"}>
              <Plus className="h-4 w-4" />
              Open visual recorder
            </Link>
          </Button>
        </div>
        {error && <ErrorMessage error={error} />}
        {message && <SuccessMessage>{message}</SuccessMessage>}
        <form onSubmit={create} className="grid gap-4 lg:grid-cols-[.8fr_1.2fr]">
          <div>
            <Label htmlFor="journey-name">Journey name</Label>
            <Input
              id="journey-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Checkout smoke test"
            />
            <p className="mt-3 text-xs leading-5 text-[#8a7c6e]">
              Edit the JSON definition to add assertions, input, selection, navigation, or screenshots. The
              API validates every step.
            </p>
            <Button type="submit" className="mt-5" disabled={!websiteId}>
              Save journey
            </Button>
          </div>
          <div>
            <Label htmlFor="journey-definition">Versioned definition</Label>
            <Textarea
              id="journey-definition"
              className="min-h-72 font-mono text-xs"
              value={definition}
              onChange={(e) => setDefinition(e.target.value)}
            />
          </div>
        </form>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Saved journeys</CardTitle>
        </CardHeader>
        <CardContent>
          {journeysQuery.isLoading ? (
            <Loading />
          ) : (journeysQuery.data?.journeys ?? []).length === 0 ? (
            <EmptyState
              title="No saved journeys"
              description="Create a definition above or record one visually."
            />
          ) : (
            <div className="divide-y divide-[#eee7dd]">
              {(journeysQuery.data?.journeys ?? []).map((journey: any) => (
                <div
                  key={journey.id}
                  className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div className="flex-1">
                    <p className="text-sm font-medium">{journey.name}</p>
                    <p className="mt-1 text-xs text-[#8a7c6e]">
                      Version {journey.version} · {(journey.definition as any)?.steps?.length ?? 0} steps ·{" "}
                      {formatDate(journey.updatedAt)}
                    </p>
                  </div>
                  <Button asChild size="sm" variant="secondary">
                    <Link to={`/app/recorder/${websiteId}?journey=${journey.id}`}>Inspect / replay</Link>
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

interface RecorderState {
  sessionId: string;
  url: string;
  title: string;
  screenshotBase64: string;
  viewport: { width: number; height: number };
  steps: any[];
}

export function RecorderPage() {
  const { websiteId = "" } = useParams();
  const { orgId } = useOrg();
  const [searchParams] = useSearchParams();
  const requestedJourneyId = searchParams.get("journey");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [state, setState] = useState<RecorderState | null>(null);
  const [name, setName] = useState("Recorded journey");
  const [mode, setMode] = useState<"click" | "fill">("click");
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const websiteQuery = useQuery({
    queryKey: ["website", orgId, websiteId],
    queryFn: () => api<any>(`/api/organizations/${orgId}/websites/${websiteId}`),
    enabled: Boolean(orgId && websiteId),
  });
  const start = async () => {
    setError("");
    setBusy(true);
    try {
      const result = await api<{ state: RecorderState }>(
        `/api/organizations/${orgId}/websites/${websiteId}/recorder/sessions`,
        { method: "POST", body: jsonBody({ url: websiteQuery.data?.website?.url }) },
      );
      setState(result.state);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start recorder");
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (websiteQuery.data?.website && !state && !busy) void start();
  }, [websiteQuery.data]);
  const action = async (path: string, method: string, body?: unknown) => {
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const result = await api<{ state: RecorderState }>(path, {
        method,
        body: body ? jsonBody(body) : undefined,
      });
      if (result.state) setState(result.state);
      return result.state;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Recorder action failed");
      return null;
    } finally {
      setBusy(false);
    }
  };
  const click = async (event: React.MouseEvent<HTMLDivElement>) => {
    if (!state || busy) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.round(((event.clientX - rect.left) / rect.width) * state.viewport.width);
    const y = Math.round(((event.clientY - rect.top) / rect.height) * state.viewport.height);
    await action(`/api/recorder/sessions/${state.sessionId}/click`, "POST", {
      orgId,
      websiteId,
      x,
      y,
      mode,
      value,
    });
  };
  const save = async () => {
    if (!state) return;
    const result = await action(`/api/recorder/sessions/${state.sessionId}/save`, "POST", {
      orgId,
      websiteId,
      name,
    });
    if (result) {
      setMessage("Journey saved. Replay it from the website page.");
      await queryClient.invalidateQueries({ queryKey: ["journeys", orgId, websiteId] });
    }
  };
  const replay = async () => {
    if (!websiteId) return;
    setError("");
    try {
      let journey: any;
      if (requestedJourneyId) {
        const selected = await api<any>(
          `/api/organizations/${orgId}/websites/${websiteId}/journeys/${requestedJourneyId}`,
        );
        journey = selected.journey;
      } else {
        const journeys = await api<any>(`/api/organizations/${orgId}/websites/${websiteId}/journeys`);
        journey = journeys.journeys?.[0];
      }
      if (!journey) {
        setError(
          requestedJourneyId
            ? "The selected journey could not be found."
            : "Save a journey before replaying it.",
        );
        return;
      }
      const result = await api<any>(
        `/api/organizations/${orgId}/websites/${websiteId}/journeys/${journey.id}/run`,
        { method: "POST", body: jsonBody({}) },
      );
      navigate(`/app/executions/${result.execution.id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not replay journey");
    }
  };
  if (websiteQuery.isLoading) return <Loading label="Loading recorder…" />;
  return (
    <div className="space-y-6 fade-in">
      <Link
        to={`/app/websites/${websiteId}`}
        className="inline-flex items-center gap-2 text-sm text-[#7b6e62]"
      >
        <ArrowLeft className="h-4 w-4" />
        Website details
      </Link>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9a8168]">
            Real Chromium session
          </p>
          <h1 className="mt-2 font-display text-4xl font-semibold">Visual recorder</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#7b6e62]">
            Click the live page screenshot to record accessible actions. Fill mode records text entry. Nothing
            is sent to production contact forms unless you explicitly configure a test environment.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={start} disabled={busy}>
            Restart session
          </Button>
          <Button onClick={save} disabled={!state || busy}>
            <Save className="h-4 w-4" />
            Save journey
          </Button>
        </div>
      </div>
      {error && <ErrorMessage error={error} />}
      {message && <SuccessMessage>{message}</SuccessMessage>}
      <div className="grid gap-6 xl:grid-cols-[1.3fr_.7fr]">
        <Card className="overflow-hidden">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>{state?.title || websiteQuery.data?.website?.name || "Recorder"}</CardTitle>
              <p className="mt-1 truncate text-xs text-[#8a7c6e]">{state?.url}</p>
            </div>
            <div className="flex rounded-lg border border-[#d8cec0] p-1">
              <button
                className={`rounded-md px-3 py-1 text-xs ${mode === "click" ? "bg-[#302a25] text-white" : ""}`}
                onClick={() => setMode("click")}
              >
                Click
              </button>
              <button
                className={`rounded-md px-3 py-1 text-xs ${mode === "fill" ? "bg-[#302a25] text-white" : ""}`}
                onClick={() => setMode("fill")}
              >
                Fill
              </button>
            </div>
          </CardHeader>
          <CardContent>
            {state ? (
              <>
                <div className="mb-3 flex items-center gap-2">
                  <Input
                    aria-label="Text to enter"
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    placeholder={mode === "fill" ? "Text to type" : "Optional fill value"}
                    className="max-w-xs"
                  />
                  <span className="text-xs text-[#8a7c6e]">
                    {mode === "fill" ? "Fill mode" : "Click mode"}
                  </span>
                </div>
                <div
                  className="cursor-crosshair overflow-hidden rounded-xl border border-[#d8cec0] bg-[#eee8de]"
                  onClick={click}
                >
                  <img
                    src={`data:image/png;base64,${state.screenshotBase64}`}
                    alt="Live recorder screenshot. Click to record an action."
                    className="block h-auto w-full"
                  />
                </div>
                <p className="mt-3 text-xs text-[#8a7c6e]">
                  Coordinates are mapped to the real browser viewport. Recorded steps appear on the right.
                </p>
              </>
            ) : (
              <EmptyState
                title="Starting a browser session"
                description="Chromium is opening the registered website. This can take a few seconds."
              />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Recorded steps</CardTitle>
            <Button size="sm" variant="ghost" onClick={replay} disabled={!state}>
              <Play className="h-3.5 w-3.5" />
              Replay
            </Button>
          </CardHeader>
          <CardContent>
            {state?.steps.length ? (
              <div className="space-y-2">
                {state.steps.map((step, index) => (
                  <div key={index} className="rounded-lg border border-[#eee7dd] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-[#9a8168]">
                          {index + 1} · {step.action}
                        </p>
                        <pre className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap font-mono text-xs text-[#706458]">
                          {JSON.stringify(step, null, 2)}
                        </pre>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete step ${index + 1}`}
                        onClick={() =>
                          state &&
                          action(
                            `/api/recorder/sessions/${state.sessionId}/steps/${index}?orgId=${encodeURIComponent(orgId)}&websiteId=${encodeURIComponent(websiteId)}`,
                            "DELETE",
                          )
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No steps recorded"
                description="Click an element in the live screenshot to record its first action."
              />
            )}
            <div className="mt-5 border-t border-[#eee7dd] pt-5">
              <Label htmlFor="recorded-name">Journey name</Label>
              <Input id="recorded-name" value={name} onChange={(e) => setName(e.target.value)} />
              <p className="mt-2 text-xs leading-5 text-[#8a7c6e]">
                The saved definition uses version 1 and accessible locators wherever the page provides them.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
