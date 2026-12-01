import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { BottomNav } from "@/components/nav/bottom-nav";
import { Sidebar } from "@/components/nav/sidebar";
import { Assistant } from "@/components/assistant/assistant";
import { aiConfigured } from "@/lib/anthropic";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const profile = await getProfile();
  if (!profile.onboarded) redirect("/benvenuto");

  return (
    <div className="flex min-h-dvh">
      <Sidebar />
      <main className="pb-safe-nav min-w-0 flex-1 px-5 pt-7 lg:px-10 lg:pt-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
      <BottomNav />
      <Assistant configured={aiConfigured()} />
    </div>
  );
}
