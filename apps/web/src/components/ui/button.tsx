import type { ButtonHTMLAttributes } from "react";

/** Base minima no espirito shadcn/ui (SPEC-07); componentizar na Fase 6. */
export function Button({
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={`rounded bg-slate-800 px-3 py-2 text-sm font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}
