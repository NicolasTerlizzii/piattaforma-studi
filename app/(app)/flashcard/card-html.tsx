import { cn } from "@/lib/cn";

/** Mostra testo già convertito in HTML sicuro da renderCardText (escape + KaTeX) */
export function CardHtml({ html, className }: { html: string; className?: string }) {
  return <div className={cn("card-html break-words", className)} dangerouslySetInnerHTML={{ __html: html }} />;
}
