import { createContext, useContext, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { api } from "@/lib/api";
import { Loading } from "@/components/feedback";

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
}
export interface Organization {
  id: string;
  name: string;
  slug: string;
  role: string;
  createdAt?: string;
}
interface AuthValue {
  user: SessionUser | null;
  organizations: Organization[];
  loading: boolean;
  refresh: () => void;
}
const AuthContext = createContext<AuthValue>({
  user: null,
  organizations: [],
  loading: true,
  refresh: () => undefined,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const query = useQuery({
    queryKey: ["auth-me"],
    queryFn: () => api<{ user: SessionUser; organizations: Organization[] }>("/api/auth/me"),
    retry: false,
    staleTime: 30_000,
  });
  return (
    <AuthContext.Provider
      value={{
        user: query.data?.user ?? null,
        organizations: query.data?.organizations ?? [],
        loading: query.isLoading,
        refresh: () => void query.refetch(),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

export function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading)
    return (
      <div className="min-h-screen bg-[#f7f4ee]">
        <Loading label="Checking your session…" />
      </div>
    );
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  return <Outlet />;
}
