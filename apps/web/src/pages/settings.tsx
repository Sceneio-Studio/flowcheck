import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Plus, Users } from "lucide-react";
import { api, jsonBody } from "@/lib/api";
import { useOrg } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { EmptyState, ErrorMessage, Loading, SuccessMessage } from "@/components/feedback";
import { formatDate, shortId } from "@/lib/utils";

export function SettingsPage() {
  const { orgId, org } = useOrg();
  const queryClient = useQueryClient();
  const [memberEmail, setMemberEmail] = useState("");
  const [apiKeyName, setApiKeyName] = useState("");
  const [clientName, setClientName] = useState("");
  const [projectName, setProjectName] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [newKey, setNewKey] = useState("");
  const membersQuery = useQuery({
    queryKey: ["members", orgId],
    queryFn: () => api<any>(`/api/organizations/${orgId}/members`),
    enabled: Boolean(orgId),
  });
  const keysQuery = useQuery({
    queryKey: ["api-keys", orgId],
    queryFn: () => api<any>(`/api/organizations/${orgId}/api-keys`),
    enabled: Boolean(orgId),
  });
  const clientsQuery = useQuery({
    queryKey: ["clients", orgId],
    queryFn: () => api<any>(`/api/organizations/${orgId}/clients`),
    enabled: Boolean(orgId),
  });
  const projectsQuery = useQuery({
    queryKey: ["projects", orgId],
    queryFn: () => api<any>(`/api/organizations/${orgId}/projects`),
    enabled: Boolean(orgId),
  });
  const run = async (path: string, body: unknown, success: string, invalidate: string[]) => {
    setError("");
    setMessage("");
    try {
      const result = await api<any>(path, { method: "POST", body: jsonBody(body) });
      setMessage(success);
      if (result.key) setNewKey(result.key);
      for (const key of invalidate) await queryClient.invalidateQueries({ queryKey: [key, orgId] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Request failed");
    }
  };
  return (
    <div className="space-y-6 fade-in">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9a8168]">
          Workspace administration
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold">{org?.name}</h1>
        <p className="mt-2 text-sm text-[#7b6e62]">Members, API keys, and agency grouping.</p>
      </div>
      {error && <ErrorMessage error={error} />}
      {message && <SuccessMessage>{message}</SuccessMessage>}
      {newKey && (
        <div className="rounded-xl border border-[#d8c9a8] bg-[#fff8e8] p-4 text-sm text-[#806124]">
          <p className="font-medium">API key created — copy it now</p>
          <code className="mt-2 block break-all">{newKey}</code>
          <p className="mt-2 text-xs">It is not stored in recoverable form.</p>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Members
            </CardTitle>
          </CardHeader>
          <CardContent>
            {membersQuery.isLoading ? (
              <Loading />
            ) : (
              <>
                <div className="mb-5 space-y-2">
                  {(membersQuery.data?.members ?? []).map((member: any) => (
                    <div
                      key={member.id}
                      className="flex items-center justify-between rounded-lg border border-[#eee7dd] p-3 text-sm"
                    >
                      <div>
                        <p className="font-medium">{member.name ?? member.email}</p>
                        <p className="text-xs text-[#8a7c6e]">{member.email}</p>
                      </div>
                      <span className="text-xs capitalize text-[#7b6e62]">{member.role}</span>
                    </div>
                  ))}
                </div>
                <form
                  className="flex items-end gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void run(
                      `/api/organizations/${orgId}/members`,
                      { email: memberEmail, role: "member" },
                      "Member added.",
                      ["members"],
                    );
                    setMemberEmail("");
                  }}
                >
                  <div className="flex-1">
                    <Label htmlFor="member-email">Existing user email</Label>
                    <Input
                      id="member-email"
                      required
                      type="email"
                      value={memberEmail}
                      onChange={(e) => setMemberEmail(e.target.value)}
                    />
                  </div>
                  <Button type="submit">Add</Button>
                </form>
              </>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5" />
              API keys
            </CardTitle>
          </CardHeader>
          <CardContent>
            {keysQuery.isLoading ? (
              <Loading />
            ) : (
              <>
                <div className="mb-5 space-y-2">
                  {(keysQuery.data?.apiKeys ?? []).length === 0 ? (
                    <p className="text-sm text-[#8a7c6e]">No active API keys.</p>
                  ) : (
                    (keysQuery.data?.apiKeys ?? []).map((key: any) => (
                      <div key={key.id} className="rounded-lg border border-[#eee7dd] p-3 text-sm">
                        <p className="font-medium">{key.name}</p>
                        <p className="mt-1 font-mono text-xs text-[#8a7c6e]">
                          {key.prefix}… · created {formatDate(key.createdAt)}
                        </p>
                      </div>
                    ))
                  )}
                </div>
                <form
                  className="flex items-end gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void run(
                      `/api/organizations/${orgId}/api-keys`,
                      { name: apiKeyName },
                      "API key created.",
                      ["api-keys"],
                    );
                    setApiKeyName("");
                  }}
                >
                  <div className="flex-1">
                    <Label htmlFor="api-key-name">Key name</Label>
                    <Input
                      id="api-key-name"
                      required
                      value={apiKeyName}
                      onChange={(e) => setApiKeyName(e.target.value)}
                      placeholder="CI pipeline"
                    />
                  </div>
                  <Button type="submit">Create</Button>
                </form>
              </>
            )}
          </CardContent>
        </Card>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Clients</CardTitle>
          </CardHeader>
          <CardContent>
            {clientsQuery.isLoading ? (
              <Loading />
            ) : (
              <>
                <div className="mb-4 space-y-2">
                  {(clientsQuery.data?.clients ?? []).length === 0 ? (
                    <EmptyState title="No clients" description="Group websites for an agency workspace." />
                  ) : (
                    (clientsQuery.data?.clients ?? []).map((client: any) => (
                      <p key={client.id} className="rounded-lg border border-[#eee7dd] p-3 text-sm">
                        {client.name}
                      </p>
                    ))
                  )}
                </div>
                <form
                  className="flex items-end gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void run(`/api/organizations/${orgId}/clients`, { name: clientName }, "Client saved.", [
                      "clients",
                    ]);
                    setClientName("");
                  }}
                >
                  <Input
                    required
                    aria-label="Client name"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Client name"
                  />
                  <Button type="submit">
                    <Plus className="h-4 w-4" />
                    Add
                  </Button>
                </form>
              </>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Projects</CardTitle>
          </CardHeader>
          <CardContent>
            {projectsQuery.isLoading ? (
              <Loading />
            ) : (
              <>
                <div className="mb-4 space-y-2">
                  {(projectsQuery.data?.projects ?? []).length === 0 ? (
                    <EmptyState title="No projects" description="Group related websites together." />
                  ) : (
                    (projectsQuery.data?.projects ?? []).map((project: any) => (
                      <p key={project.id} className="rounded-lg border border-[#eee7dd] p-3 text-sm">
                        {project.name}
                      </p>
                    ))
                  )}
                </div>
                <form
                  className="flex items-end gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void run(
                      `/api/organizations/${orgId}/projects`,
                      { name: projectName },
                      "Project saved.",
                      ["projects"],
                    );
                    setProjectName("");
                  }}
                >
                  <Input
                    required
                    aria-label="Project name"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="Project name"
                  />
                  <Button type="submit">
                    <Plus className="h-4 w-4" />
                    Add
                  </Button>
                </form>
              </>
            )}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Organization identifiers</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-[#8a7c6e]">Organization ID</dt>
              <dd className="mt-1 font-mono text-xs">{shortId(org?.id)}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#8a7c6e]">Slug</dt>
              <dd className="mt-1">{org?.slug}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}
