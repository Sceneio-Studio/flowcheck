import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-[#7b6e62]">
      <Loader2 className="h-4 w-4 animate-spin" />
      {label}
    </div>
  );
}
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-[#d8cec0] px-6 py-10 text-center">
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-[#7b6e62]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
export function ErrorMessage({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : "Something went wrong";
  return (
    <div className="rounded-lg border border-[#e4b9b0] bg-[#fff0ed] p-4 text-sm text-[#8b3d32]">
      <div className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{message}</span>
        {onRetry && (
          <Button variant="ghost" size="sm" className="ml-auto" onClick={onRetry}>
            Retry
          </Button>
        )}
      </div>
    </div>
  );
}
export function SuccessMessage({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-[#b9d2bd] bg-[#edf5ed] p-3 text-sm text-[#35633d]">
      <CheckCircle2 className="h-4 w-4" />
      {children}
    </div>
  );
}
