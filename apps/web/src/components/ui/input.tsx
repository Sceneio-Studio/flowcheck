import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "flex h-10 w-full rounded-lg border border-[#d8cec0] bg-[#fffdf9] px-3 py-2 text-sm text-[#302a25] outline-none placeholder:text-[#9a8e82] focus:border-[#8b7968] focus:ring-2 focus:ring-[#e5dacb] disabled:opacity-50",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "flex min-h-24 w-full rounded-lg border border-[#d8cec0] bg-[#fffdf9] px-3 py-2 text-sm text-[#302a25] outline-none placeholder:text-[#9a8e82] focus:border-[#8b7968] focus:ring-2 focus:ring-[#e5dacb]",
      className,
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("mb-1.5 block text-sm font-medium text-[#51473f]", className)} {...props} />;
}
