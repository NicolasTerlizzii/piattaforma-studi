import { Star } from "@/components/ui/star";

/** Layout splash: stelle in alto (mobile) o a sinistra (desktop), modulo sotto/a destra */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="relative mx-auto flex min-h-dvh max-w-6xl flex-col overflow-hidden lg:flex-row lg:items-center lg:gap-16 lg:px-10">
      <section className="relative h-[42vh] min-h-64 shrink-0 overflow-hidden lg:h-[80vh] lg:flex-1 lg:overflow-visible" aria-hidden>
        <Star className="absolute -left-10 top-4 size-72 text-neon-pink lg:left-0 lg:top-10 lg:size-[30rem]" points={8} inner={0.1} />
        <Star className="absolute left-24 top-0 size-72 text-white/90 lg:left-56 lg:size-[26rem]" points={12} inner={0.04} filled={false} />
        <Star className="absolute -right-16 top-24 size-56 text-white/60 lg:right-0 lg:top-1/2 lg:size-80" points={10} inner={0.05} filled={false} />
      </section>
      <section className="relative z-10 w-full px-6 pb-10 lg:max-w-md lg:px-0 lg:pb-0">{children}</section>
    </main>
  );
}
