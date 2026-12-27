import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Badge({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-[#ded4c7] bg-[#f3eee6] px-2.5 py-0.5 text-xs font-medium text-[#655749]",
        className,
      )}
      {...props}
    />
  );
}

export function StatusBadge({ status }: { status?: string | null }) {
  const value = status ?? "unknown";
  const color = ["passed", "healthy", "verified", "sent"].includes(value)
    ? "border-[#b9d2bd] bg-[#edf5ed] text-[#35633d]"
    : ["failed", "down", "error"].includes(value)
      ? "border-[#e4b9b0] bg-[#fff0ed] text-[#8b3d32]"
      : ["running", "queued"].includes(value)
        ? "border-[#d8c9a8] bg-[#fff8e8] text-[#806124]"
        : "border-[#ded4c7] bg-[#f3eee6] text-[#655749]";
  return <Badge className={color}>{value}</Badge>;
}
