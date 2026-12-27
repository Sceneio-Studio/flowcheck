import { createContext, useContext, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Activity,
  BarChart3,
  Bell,
  ChevronDown,
  Globe2,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Settings,
  ShieldCheck,
  TestTube2,
  X,
} from "lucide-react";
import { api, jsonBody } from "@/lib/api";
import { useAuth, type Organization } from "@/components/auth";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { ErrorMessage } from "@/components/feedback";

interface OrgValue {
  org: Organization | null;
  orgId: string;
  organizations: Organization[];
  setOrgId: (id: string) => void;
}
const OrgContext = createContext<OrgValue>({
  org: null,
  orgId: "",
  organizations: [],
  setOrgId: () => undefined,
});
export const useOrg = () => useContext(OrgContext);

export function AppLayout() {
  const { user, organizations, refresh } = useAuth();
  const [orgId, setOrgIdState] = useState(() => localStorage.getItem("flowcheck_org") ?? "");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const selected = organizations.find((org) => org.id === orgId) ?? organizations[0] ?? null;

  useEffect(() => {
    if (selected && selected.id !== orgId) {
      setOrgIdState(selected.id);
      localStorage.setItem("flowcheck_org", selected.id);
    }
  }, [selected, orgId]);

  const createOrg = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      const result = await api<{ organization: Organization }>("/api/organizations", {
        method: "POST",
        body: jsonBody({ name, slug }),
      });
      setOrgIdState(result.organization.id);
      localStorage.setItem("flowcheck_org", result.organization.id);
      setCreating(false);
      setName("");
      setSlug("");
      await queryClient.invalidateQueries({ queryKey: ["auth-me"] });
      refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create organization");
    }
  };

  const logout = async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    localStorage.removeItem("flowcheck_csrf");
    await queryClient.clear();
    navigate("/login");
  };
  const nav = [
    { to: "/app", label: "Overview", icon: LayoutDashboard, end: true },
    { to: "/app/websites", label: "Websites", icon: Globe2 },
    { to: "/app/journeys", label: "Browser journeys", icon: TestTube2 },
    { to: "/app/executions", label: "Executions", icon: Activity },
    { to: "/app/schedules", label: "Schedules", icon: BarChart3 },
    { to: "/app/notifications", label: "Notifications", icon: Bell },
    { to: "/app/reports", label: "Reports", icon: ShieldCheck },
    { to: "/app/settings", label: "Organization", icon: Settings },
  ];

  return (
    <OrgContext.Provider
      value={{
        org: selected,
        orgId: selected?.id ?? "",
        organizations,
        setOrgId: (id) => {
          setOrgIdState(id);
          localStorage.setItem("flowcheck_org", id);
        },
      }}
    >
      <div className="min-h-screen bg-[#f7f4ee] text-[#302a25]">
        <aside
          className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[#e5ded3] bg-[#fffdf9] transition-transform lg:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
        >
          <div className="flex h-20 items-center justify-between px-6">
            <Link to="/app" className="font-display text-2xl font-bold">
              FlowCheck<span className="text-[#a18e78]">.</span>
            </Link>
            <button className="lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Close navigation">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="px-4 pb-5">
            <div className="relative">
              <select
                aria-label="Organization"
                className="w-full appearance-none rounded-xl border border-[#ded4c7] bg-[#f7f4ee] px-3 py-2.5 pr-8 text-sm font-medium outline-none"
                value={selected?.id ?? ""}
                onChange={(event) => {
                  setOrgIdState(event.target.value);
                  localStorage.setItem("flowcheck_org", event.target.value);
                }}
              >
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-3 h-4 w-4 text-[#7b6e62]" />
            </div>
          </div>
          <nav className="flex-1 space-y-1 px-3">
            {nav.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${isActive ? "bg-[#eee8de] font-medium text-[#302a25]" : "text-[#706458] hover:bg-[#f5f0e8]"}`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="border-t border-[#e5ded3] p-4">
            <div className="mb-3 truncate px-2 text-xs text-[#8a7c6e]">{user?.email}</div>
            <Button variant="ghost" className="w-full justify-start" onClick={logout}>
              <LogOut className="h-4 w-4" />
              Sign out
            </Button>
          </div>
        </aside>
        {mobileOpen && (
          <button
            aria-label="Close navigation overlay"
            className="fixed inset-0 z-30 bg-black/20 lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}
        <div className="lg:pl-64">
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#e5ded3] bg-[#f7f4ee]/95 px-4 backdrop-blur sm:px-8">
            <button className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden text-sm text-[#8a7c6e] sm:block">{selected?.name ?? "Your workspace"}</div>
            <Button asChild size="sm">
              <Link to="/app/websites">
                <Plus className="h-4 w-4" />
                Add website
              </Link>
            </Button>
          </header>
          <main className="mx-auto max-w-7xl p-4 sm:p-8">
            {selected ? (
              <Outlet />
            ) : (
              <CreateOrganization
                creating={creating}
                setCreating={setCreating}
                name={name}
                setName={setName}
                slug={slug}
                setSlug={setSlug}
                error={error}
                onSubmit={createOrg}
              />
            )}
          </main>
        </div>
      </div>
    </OrgContext.Provider>
  );
}

function CreateOrganization({
  creating,
  setCreating,
  name,
  setName,
  slug,
  setSlug,
  error,
  onSubmit,
}: {
  creating: boolean;
  setCreating: (v: boolean) => void;
  name: string;
  setName: (v: string) => void;
  slug: string;
  setSlug: (v: string) => void;
  error: string;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <div className="mx-auto max-w-lg py-16 fade-in">
      <Card className="p-8">
        <div className="mb-6">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#eee8de]">
            <Plus className="h-5 w-5" />
          </div>
          <h1 className="font-display text-3xl font-semibold">Create your first organization</h1>
          <p className="mt-2 text-sm leading-6 text-[#7b6e62]">
            Organizations keep websites, executions, and team access separate.
          </p>
        </div>
        {!creating ? (
          <Button onClick={() => setCreating(true)}>Create organization</Button>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            {error && <ErrorMessage error={error} />}
            <div>
              <Label htmlFor="org-name">Organization name</Label>
              <Input
                id="org-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Acme Studio"
              />
            </div>
            <div>
              <Label htmlFor="org-slug">URL slug</Label>
              <Input
                id="org-slug"
                required
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="acme-studio"
              />
              <p className="mt-1 text-xs text-[#8a7c6e]">Lowercase letters, numbers, and dashes.</p>
            </div>
            <div className="flex gap-2">
              <Button type="submit">Create organization</Button>
              <Button type="button" variant="ghost" onClick={() => setCreating(false)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
