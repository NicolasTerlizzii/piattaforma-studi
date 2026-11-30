import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

export function PageHeader({
  title,
  backHref,
  action,
  subtitle,
}: {
  title: string;
  backHref?: string;
  action?: ReactNode;
  subtitle?: ReactNode;
}) {
  return (
    <header className="mb-6 flex items-start gap-3">
      {backHref && (
        <Link
          href={backHref}
          aria-label="Indietro"
          className="-ml-2 mt-0.5 grid size-10 shrink-0 place-items-center rounded-full hover:bg-surface-2"
        >
          <ArrowLeft className="size-6" />
        </Link>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight lg:text-4xl">{title}</h1>
        {subtitle && <div className="mt-1 text-sm text-muted">{subtitle}</div>}
      </div>
      {action}
    </header>
  );
}
