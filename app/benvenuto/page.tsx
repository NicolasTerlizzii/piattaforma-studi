import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { Star } from "@/components/ui/star";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Benvenuto" };

export default async function WelcomePage() {
  const profile = await getProfile();
  if (profile.onboarded) redirect("/");
  return (
    <main className="mx-auto max-w-xl px-5 pb-12 pt-8">
      <div className="mb-6 flex items-center gap-3">
        <Star className="size-10 text-neon-pink" />
        <span className="text-sm font-semibold text-muted">Configurazione iniziale</span>
      </div>
      <OnboardingForm initialName={profile.display_name ?? ""} />
    </main>
  );
}
