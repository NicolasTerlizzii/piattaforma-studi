"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { invalidatePlans } from "@/lib/plans";

/** Applica il coefficiente reale suggerito all'esame */
export async function applyCoefficient(examId: string, value: number) {
  if (!Number.isFinite(value) || value < 0.5 || value > 5) return;
  const { supabase } = await requireUser();
  await supabase.from("exams").update({ coefficient: Math.round(value * 100) / 100 }).eq("id", examId);
  await invalidatePlans();
  revalidatePath("/statistiche");
  revalidatePath("/pianificatore");
  revalidatePath(`/esami/${examId}`);
}
