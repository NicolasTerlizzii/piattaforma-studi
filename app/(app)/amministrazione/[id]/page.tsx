import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { ConfirmButton } from "../../esami/_components/confirm-button";
import { deleteDeadline, updateDeadline } from "../actions";
import { DeadlineForm } from "../deadline-form";

export const metadata: Metadata = { title: "Modifica scadenza" };

export default async function EditDeadlinePage({ params }: PageProps<"/amministrazione/[id]">) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const { data: d } = await supabase.from("deadlines").select("*").eq("id", id).maybeSingle();
  if (!d) notFound();

  return (
    <>
      <PageHeader title="Modifica scadenza" backHref="/amministrazione" />
      <Card tone="outline" className="max-w-xl">
        <DeadlineForm
          action={updateDeadline.bind(null, id)}
          initial={{ ...d, amount: d.amount === null ? null : Number(d.amount) }}
          submitLabel="Salva"
        />
      </Card>
      <form action={deleteDeadline.bind(null, id)} className="mt-6">
        <ConfirmButton message={`Eliminare "${d.title}"? Verrà cancellata anche la ricevuta allegata.`}>Elimina scadenza</ConfirmButton>
      </form>
    </>
  );
}
