"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { parseOnboarding } from "@/lib/core/settings";

export type OnboardingState = { error?: string } | undefined;

export async function completeOnboarding(_: OnboardingState, formData: FormData): Promise<OnboardingState> {
  const parsed = parseOnboarding(formData);
  if (!parsed.ok) return { error: parsed.error };
  const v = parsed.value;
  const { supabase, userId } = await requireUser();

  const { error: availabilityError } = await supabase
    .from("availability")
    .upsert(v.availability.map((minutes, weekday) => ({ user_id: userId, weekday, minutes })));
  if (availabilityError) return { error: "Non sono riuscito a salvare la disponibilità. Riprova." };

  const { error: profileError } = await supabase
    .from("profiles")
    .update({
      display_name: v.displayName,
      total_cfu: v.totalCfu,
      default_speed: v.defaultSpeed,
      default_coefficient: v.defaultCoefficient,
      review_days: v.reviewDays,
      pomodoro_work: v.pomodoroWork,
      pomodoro_short_break: v.pomodoroShortBreak,
      pomodoro_long_break: v.pomodoroLongBreak,
      pomodoro_long_every: v.pomodoroLongEvery,
      onboarded: true,
    })
    .eq("id", userId);
  if (profileError) return { error: "Non sono riuscito a salvare le impostazioni. Riprova." };

  redirect("/");
}
