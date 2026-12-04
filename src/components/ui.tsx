import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    | "primary"
    | "secondary"
    | "accent"
    | "outline"
    | "ghost"
    | "danger"
    | "success";
  size?: "sm" | "md" | "lg";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
      primary:
        "bg-[#3b1d7a] text-[#fffdf9] hover:bg-[#2d1560] shadow-[0_2px_0_0_#251052] disabled:bg-[#3b1d7a]/40 disabled:shadow-none",
      secondary:
        "bg-[#251052] text-[#fffdf9] hover:bg-[#19093b] shadow-sm disabled:bg-[#251052]/40",
      accent:
        "bg-[#ffc72c] text-[#251052] border border-[#3b1d7a] hover:bg-[#f5ba18] shadow-[0_2px_0_0_#3b1d7a] disabled:opacity-50",
      outline:
        "border border-[#3b1d7a]/25 bg-[#fffdf9] text-[#251052] hover:border-[#3b1d7a]/60 hover:bg-[#f6efe5]/60 disabled:opacity-50",
      ghost:
        "bg-transparent text-[#3b1d7a] hover:bg-[#3b1d7a]/8 disabled:opacity-50",
      danger:
        "bg-[#ee4d48] text-white hover:bg-[#d93c37] shadow-[0_2px_0_0_#9f1f1b] disabled:bg-[#ee4d48]/40",
      success:
        "bg-[#2f7d44] text-white hover:bg-[#256637] shadow-[0_2px_0_0_#194927] disabled:bg-[#2f7d44]/40",
    };

    const sizes: Record<NonNullable<ButtonProps["size"]>, string> = {
      sm: "h-9 px-3.5 text-xs rounded-full",
      md: "h-11 px-5 text-sm rounded-full",
      lg: "h-12 px-6 text-base rounded-full",
    };

    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center gap-2 font-semibold tracking-tight transition-all duration-150 active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b1d7a] disabled:cursor-not-allowed disabled:active:translate-y-0 cursor-pointer",
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-3xl border border-[#3b1d7a]/15 bg-[#fffdf9] shadow-[0_1px_2px_rgba(37,16,82,0.04)]",
        className
      )}
      {...props}
    />
  );
}

export function Badge({
  className,
  tone = "neutral",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  tone?: "neutral" | "success" | "warning" | "danger" | "indigo" | "coral" | "gold";
}) {
  const tones = {
    neutral: "bg-[#f6efe5] text-[#554472] border-[#3b1d7a]/15",
    success: "bg-[#e7f5ea] text-[#205e32] border-[#2f7d44]/25",
    warning: "bg-[#fff4d1] text-[#6d4800] border-[#d99b00]/30",
    danger: "bg-[#fde8e8] text-[#a3221e] border-[#ee4d48]/30",
    indigo: "bg-[#eee7fb] text-[#3b1d7a] border-[#3b1d7a]/20",
    coral: "bg-[#ee4d48] text-white border-[#ee4d48]",
    gold: "bg-[#ffc72c] text-[#251052] border-[#3b1d7a]/30",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold tracking-tight",
        tones[tone],
        className
      )}
      {...props}
    />
  );
}

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "h-11 w-full rounded-2xl border border-[#3b1d7a]/20 bg-[#fffdf9] px-4 text-sm text-[#251052] placeholder:text-[#86779f] transition-colors focus:border-[#3b1d7a] focus:outline-none focus:ring-2 focus:ring-[#ffc72c]/50 disabled:bg-[#f6efe5]",
      className
    )}
    {...props}
  />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "w-full rounded-2xl border border-[#3b1d7a]/20 bg-[#fffdf9] p-4 text-sm text-[#251052] placeholder:text-[#86779f] transition-colors focus:border-[#3b1d7a] focus:outline-none focus:ring-2 focus:ring-[#ffc72c]/50 disabled:bg-[#f6efe5]",
      className
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export function Label({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn(
        "mb-1.5 block text-xs font-bold tracking-wide text-[#3b1d7a]",
        className
      )}
      {...props}
    />
  );
}
