import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";

/** Apre la ricevuta con un link firmato valido 60 secondi */
export async function GET(_: Request, { params }: RouteContext<"/amministrazione/[id]/ricevuta">) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const { data } = await supabase.from("deadlines").select("attachment_path").eq("id", id).maybeSingle();
  if (!data?.attachment_path) return new NextResponse("Ricevuta non trovata", { status: 404 });
  const { data: signed } = await supabase.storage.from("allegati").createSignedUrl(data.attachment_path, 60);
  if (!signed?.signedUrl) return new NextResponse("Ricevuta non disponibile", { status: 404 });
  return NextResponse.redirect(signed.signedUrl);
}
