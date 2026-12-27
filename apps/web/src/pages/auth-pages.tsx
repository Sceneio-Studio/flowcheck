import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  type LoginInput,
  type RegisterInput,
  type ResetPasswordInput,
} from "@flowcheck/shared";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { api, jsonBody, rememberCsrf } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { ErrorMessage } from "@/components/feedback";

function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f7f4ee] px-4 py-10">
      <div className="w-full max-w-md fade-in">
        <Link
          to="/"
          className="mb-8 inline-flex items-center gap-2 text-sm text-[#706458] hover:text-[#302a25]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to FlowCheck
        </Link>
        <Card className="p-7 sm:p-8">
          <Link to="/" className="font-display text-2xl font-bold">
            FlowCheck<span className="text-[#a18e78]">.</span>
          </Link>
          <h1 className="mt-8 font-display text-3xl font-semibold">{title}</h1>
          <p className="mt-2 text-sm leading-6 text-[#7b6e62]">{subtitle}</p>
          <div className="mt-7">{children}</div>
        </Card>
      </div>
    </div>
  );
}

export function LoginPage() {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const submit = async (values: LoginInput) => {
    setError("");
    try {
      const result = await api<{ csrfToken: string }>("/api/auth/login", {
        method: "POST",
        body: jsonBody(values),
      });
      rememberCsrf(result.csrfToken);
      await queryClient.invalidateQueries({ queryKey: ["auth-me"] });
      navigate((location.state as { from?: string } | null)?.from ?? "/app");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign in failed");
    }
  };
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to monitor your websites and browser journeys.">
      <form onSubmit={handleSubmit(submit)} className="space-y-4">
        {error && <ErrorMessage error={error} />}
        <div>
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" {...register("email")} />
          {errors.email && <p className="mt-1 text-xs text-[#8b3d32]">{errors.email.message}</p>}
        </div>
        <div>
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" autoComplete="current-password" {...register("password")} />
          {errors.password && <p className="mt-1 text-xs text-[#8b3d32]">{errors.password.message}</p>}
        </div>
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Signing in…" : "Sign in"}
          <ArrowRight className="h-4 w-4" />
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-[#7b6e62]">
        New to FlowCheck?{" "}
        <Link className="font-medium text-[#302a25] underline" to="/register">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}

export function RegisterPage() {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema) });
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const submit = async (values: RegisterInput) => {
    setError("");
    try {
      const result = await api<{ csrfToken: string }>("/api/auth/register", {
        method: "POST",
        body: jsonBody(values),
      });
      rememberCsrf(result.csrfToken);
      await queryClient.invalidateQueries({ queryKey: ["auth-me"] });
      navigate("/app");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Registration failed");
    }
  };
  return (
    <AuthShell
      title="Create your workspace"
      subtitle="A real account with secure, database-backed sessions. No demo credentials."
    >
      <form onSubmit={handleSubmit(submit)} className="space-y-4">
        {error && <ErrorMessage error={error} />}
        <div>
          <Label htmlFor="name">Name (optional)</Label>
          <Input id="name" autoComplete="name" {...register("name")} />
        </div>
        <div>
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" {...register("email")} />
          {errors.email && <p className="mt-1 text-xs text-[#8b3d32]">{errors.email.message}</p>}
        </div>
        <div>
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" autoComplete="new-password" {...register("password")} />
          <p className="mt-1 text-xs text-[#8a7c6e]">At least 10 characters.</p>
          {errors.password && <p className="mt-1 text-xs text-[#8b3d32]">{errors.password.message}</p>}
        </div>
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Creating account…" : "Create account"}
          <ArrowRight className="h-4 w-4" />
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-[#7b6e62]">
        Already have an account?{" "}
        <Link className="font-medium text-[#302a25] underline" to="/login">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { token } });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const submit = async (values: ResetPasswordInput) => {
    setError("");
    setMessage("");
    try {
      await api("/api/auth/reset-password", { method: "POST", body: jsonBody(values) });
      setMessage("Password updated. You can now sign in.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Reset failed");
    }
  };
  return (
    <AuthShell title="Reset your password" subtitle="Choose a new password. Existing sessions are revoked.">
      <form onSubmit={handleSubmit(submit)} className="space-y-4">
        {error && <ErrorMessage error={error} />}
        {message && <p className="rounded-lg bg-[#edf5ed] p-3 text-sm text-[#35633d]">{message}</p>}
        <input type="hidden" {...register("token")} />
        <div>
          <Label htmlFor="new-password">New password</Label>
          <Input id="new-password" type="password" autoComplete="new-password" {...register("password")} />
          {errors.password && <p className="mt-1 text-xs text-[#8b3d32]">{errors.password.message}</p>}
        </div>
        <Button type="submit" className="w-full" disabled={isSubmitting || !token}>
          {isSubmitting ? "Updating…" : "Update password"}
        </Button>
      </form>
      {!token && (
        <p className="mt-4 text-xs text-[#8b3d32]">
          This link is missing its reset token. Request a new password reset from your account.
        </p>
      )}
    </AuthShell>
  );
}
