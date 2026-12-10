import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost";
  busy?: boolean;
};

export function Button({ variant = "primary", busy, className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors",
        "disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary" && "bg-gold text-ink hover:bg-[#ffc95e]",
        variant === "secondary" && "border border-line bg-panel-2 text-text hover:border-muted",
        variant === "ghost" && "text-muted hover:text-text",
        className,
      )}
    >
      {busy && <Spinner />}
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cx("size-4 animate-spin", className)} aria-hidden>
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function ExtLink({ className, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      {...rest}
      target="_blank"
      rel="noreferrer noopener"
      className={cx("underline decoration-line underline-offset-4 transition-colors hover:decoration-gold", className)}
    >
      {children}
    </a>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cx("skeleton inline-block h-4 w-16 align-middle", className)} />;
}

export function Panel({ className, children, id }: { className?: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className={cx("rounded-2xl border border-line bg-panel", className)}>
      {children}
    </section>
  );
}

/** Inline status line under a button: info, success or error. */
export function Notice({ tone, children }: { tone: "info" | "ok" | "error"; children: ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cx(
        "mt-3 rounded-lg px-3 py-2 text-sm",
        tone === "info" && "bg-panel-2 text-muted",
        tone === "ok" && "bg-ok/10 text-ok",
        tone === "error" && "bg-danger/10 text-danger",
      )}
    >
      {children}
    </p>
  );
}
