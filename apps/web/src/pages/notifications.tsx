import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Send } from "lucide-react";
import { api, jsonBody } from "@/lib/api";
import { useOrg } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { EmptyState, ErrorMessage, Loading, SuccessMessage } from "@/components/feedback";
import { StatusBadge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";

export function NotificationsPage() {
  const { orgId } = useOrg();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [channel, setChannel] = useState<"email" | "webhook">("email");
  const [destination, setDestination] = useState("");
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const channelsQuery = useQuery({
    queryKey: ["notifications", orgId],
    queryFn: () => api<any>(`/api/organizations/${orgId}/notifications`),
    enabled: Boolean(orgId),
  });
  const deliveriesQuery = useQuery({
    queryKey: ["deliveries", orgId],
    queryFn: () => api<any>(`/api/organizations/${orgId}/notification-deliveries`),
    enabled: Boolean(orgId),
  });
  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setMessage("");
    const config =
      channel === "email" ? { to: destination } : { url: destination, ...(secret ? { secret } : {}) };
    try {
      await api(`/api/organizations/${orgId}/notifications`, {
        method: "POST",
        body: jsonBody({ name, channel, config, events: ["failure", "recovery"], enabled: true }),
      });
      setMessage("Notification channel saved. Secrets are encrypted and never returned.");
      setName("");
      setDestination("");
      setSecret("");
      await queryClient.invalidateQueries({ queryKey: ["notifications", orgId] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save channel");
    }
  };
  const test = async (id: string) => {
    setError("");
    try {
      await api(`/api/organizations/${orgId}/notifications/${id}/test`, {
        method: "POST",
        body: jsonBody({}),
      });
      setMessage("Test delivery queued.");
      await queryClient.invalidateQueries({ queryKey: ["deliveries", orgId] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not queue test");
    }
  };
  return (
    <div className="space-y-6 fade-in">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9a8168]">Alerts</p>
        <h1 className="mt-2 font-display text-4xl font-semibold">Notifications</h1>
        <p className="mt-2 text-sm text-[#7b6e62]">
          Failure and recovery delivery history, without exposing secrets.
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <CardHeader className="px-0 pt-0">
            <CardTitle>Add a channel</CardTitle>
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
            <form onSubmit={create} className="space-y-4">
              <div>
                <Label htmlFor="notification-name">Name</Label>
                <Input
                  id="notification-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Team alerts"
                />
              </div>
              <div>
                <Label htmlFor="notification-channel">Channel</Label>
                <select
                  id="notification-channel"
                  className="h-10 w-full rounded-lg border border-[#d8cec0] bg-[#fffdf9] px-3 text-sm"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as "email" | "webhook")}
                >
                  <option value="email">Email via SMTP</option>
                  <option value="webhook">Signed webhook</option>
                </select>
              </div>
              <div>
                <Label htmlFor="notification-destination">
                  {channel === "email" ? "Recipient email" : "Webhook URL"}
                </Label>
                <Input
                  id="notification-destination"
                  required
                  type={channel === "email" ? "email" : "url"}
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder={
                    channel === "email" ? "team@example.com" : "https://hooks.example.com/flowcheck"
                  }
                />
              </div>
              {channel === "webhook" && (
                <div>
                  <Label htmlFor="notification-secret">Signing secret (optional)</Label>
                  <Input
                    id="notification-secret"
                    type="password"
                    value={secret}
                    onChange={(e) => setSecret(e.target.value)}
                    autoComplete="new-password"
                  />
                </div>
              )}
              <Button type="submit">
                <Bell className="h-4 w-4" />
                Save channel
              </Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Configured channels</CardTitle>
          </CardHeader>
          <CardContent>
            {channelsQuery.isLoading ? (
              <Loading />
            ) : (channelsQuery.data?.notifications ?? []).length === 0 ? (
              <EmptyState
                title="No channels configured"
                description="Add email or webhook delivery to receive actual check events."
              />
            ) : (
              <div className="space-y-3">
                {(channelsQuery.data?.notifications ?? []).map((notification: any) => (
                  <div key={notification.id} className="rounded-xl border border-[#eee7dd] p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium">{notification.name}</p>
                      <StatusBadge status={notification.enabled ? "enabled" : "paused"} />
                    </div>
                    <p className="mt-1 text-xs capitalize text-[#8a7c6e]">
                      {notification.channel} · {notification.events.join(", ")}
                    </p>
                    <Button
                      className="mt-3"
                      size="sm"
                      variant="outline"
                      onClick={() => test(notification.id)}
                    >
                      <Send className="h-3.5 w-3.5" />
                      Send test
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Delivery history</CardTitle>
        </CardHeader>
        <CardContent>
          {deliveriesQuery.isLoading ? (
            <Loading />
          ) : (deliveriesQuery.data?.deliveries ?? []).length === 0 ? (
            <p className="text-sm text-[#8a7c6e]">No deliveries yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#e5ded3] text-xs text-[#8a7c6e]">
                  <tr>
                    <th className="py-3 pr-4">Channel</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 pr-4">Response</th>
                    <th className="py-3">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eee7dd]">
                  {(deliveriesQuery.data?.deliveries ?? []).map((delivery: any) => (
                    <tr key={delivery.id}>
                      <td className="py-3 pr-4">
                        <p className="font-medium">{delivery.notificationName}</p>
                        <p className="text-xs capitalize text-[#8a7c6e]">{delivery.channel}</p>
                      </td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={delivery.status} />
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        {delivery.responseCode ?? "—"}
                        {delivery.errorMessage && (
                          <p className="mt-1 max-w-xs text-[#8b3d32]">{delivery.errorMessage}</p>
                        )}
                      </td>
                      <td className="py-3 text-xs text-[#7b6e62]">{formatDate(delivery.createdAt)}</td>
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
